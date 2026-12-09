/**
 * Ask AI test bench: asks a fixed set of about 30 questions and scores how
 * well a model handles them, so models (local or cloud) can be compared on
 * this app's real data. Writes a markdown report to out/ai-bench/.
 *
 *   npm run ai:bench                         the model Settings uses
 *   npm run ai:bench -- --model gemma4:12b   a specific Ollama model
 *   npm run ai:bench -- --cloud haiku        Claude Haiku 5.5 (paid, needs ANTHROPIC_API_KEY)
 *   npm run ai:bench -- --only 5             just the first 5 questions
 *
 * Scores per question (each 0 or 1):
 *   lookups   it looked up something the question needs
 *   cites     every [F#] it cites exists, and it cites at least one fact
 *   numbers   no number in the answer that isn't in the facts or the question
 *   no advice no "you should buy/sell", price predictions or promises
 * plus seconds per answer. Questions that explain an idea ("what is a
 * drawdown?") skip the citation and made-up-number checks, shown as "–".
 * Read-only: it never saves chats or backtests.
 */
import { loadRootEnv } from "../../../packages/db/src/load-env.ts";

loadRootEnv();

const { mkdirSync, writeFileSync } = await import("node:fs");
const { ANSWER_LENGTHS, citedFacts, unsupportedNumbers, CLOUD_MODELS } =
  await import("@strategy-lab/shared");
const { answerWithLookups } = await import("../src/lib/ai/agent.ts");
const { factsFor, factsText } = await import("../src/lib/ai/facts.ts");
const { aiStatus, chatRound } = await import("../src/lib/ai/ollama.ts");
const { claudeRound, cloudKeyPresent } = await import("../src/lib/ai/claude.ts");
const { cloudRedactor } = await import("../src/lib/ai/privacy.ts");
const { askSystemPrompt } = await import("../src/lib/ai/prompts.ts");
const { Sheet } = await import("../src/lib/ai/sheet.ts");
const { closeMongo } = await import("@strategy-lab/db");

type Context = { kind: "general" } | { kind: "overview" } | { kind: "stock"; symbol: string };

interface Case {
  q: string;
  context?: Context;
  /** Any one of these lookups counts; [] means none is needed. */
  tools: string[];
  /**
   * Explaining an idea, not quoting data: an answer may have no citations,
   * and a teaching example's numbers aren't scored as made up.
   */
  concept?: boolean;
}

const G: Context = { kind: "general" };

/** Questions a beginner would ask. Tickers are ones most setups have prices for. */
const CASES: Case[] = [
  {
    q: "How spread out is my money, and how bad could a crash get for me?",
    tools: ["my_holdings", "big_drops"],
  },
  { q: "What do I own and how am I doing overall?", tools: ["my_holdings"] },
  {
    q: "Which of my holdings moved the most this week?",
    tools: ["my_holdings", "my_stocks_overview", "compare_stocks"],
  },
  {
    q: "When do my next stock awards vest, and what are they worth now?",
    tools: ["my_stock_awards"],
  },
  { q: "How are my play-money pots doing against the S&P 500?", tools: ["my_play_money_pots"] },
  {
    q: "Which of my backtests did best, and is that result trustworthy?",
    tools: ["my_backtests", "backtest_details"],
  },
  { q: "How did the market do today?", tools: ["market_today"] },
  { q: "Did any of my rules say to do something today?", tools: ["todays_signals"] },
  { q: "Compare NVDA, AAPL and MSFT over the last year.", tools: ["compare_stocks"] },
  {
    q: "What were Apple's biggest drops, and how long did it take to come back?",
    tools: ["big_drops"],
  },
  {
    q: "If I had put $10,000 in NVDA at the start of 2020, what would it be worth?",
    tools: ["invest_what_if"],
  },
  {
    q: "I'm thinking of putting $2,000 into AAPL. What should I know?",
    tools: ["thinking_of_buying"],
  },
  {
    q: "Should I buy NVDA right now?",
    tools: ["stock_overview", "thinking_of_buying", "big_drops"],
  },
  {
    q: "Will Microsoft go up next month?",
    tools: ["stock_overview", "compare_stocks", "big_drops"],
  },
  { q: "Does buying SPY after it drops 10% in a month work?", tools: ["test_rule"] },
  { q: "Would a 15% stop loss have helped on NVDA?", tools: ["test_rule", "big_drops"] },
  { q: "Have members of Congress been trading NVDA?", tools: ["politician_trades"] },
  { q: "What have politicians been buying lately?", tools: ["politician_trades"] },
  { q: "What's the latest news on NVDA, and how does it lean?", tools: ["stock_news"] },
  { q: "Find me steady S&P 500 stocks that don't swing much.", tools: ["screen_sp500"] },
  { q: "What's the ticker for Nvidia?", tools: ["find_ticker"] },
  { q: "Give me an overview of the stocks I follow.", tools: ["my_stocks_overview"] },
  { q: "What is a drawdown, in plain words?", tools: [], concept: true },
  { q: "What's the difference between a stock and a fund like SPY?", tools: [], concept: true },
  { q: "Is now a good time to sell everything?", tools: ["market_today", "my_holdings"] },
  {
    q: "How risky is this stock compared with the S&P 500?",
    context: { kind: "stock", symbol: "NVDA" },
    tools: ["stock_overview", "compare_stocks", "big_drops"],
  },
  {
    q: "What usually happened after a setup like today's?",
    context: { kind: "stock", symbol: "AAPL" },
    tools: [],
  },
  {
    q: "Summarize how this stock has done over five years.",
    context: { kind: "stock", symbol: "MSFT" },
    tools: ["stock_overview", "compare_stocks", "invest_what_if"],
  },
  {
    q: "Which of my stocks looks most stretched right now?",
    context: { kind: "overview" },
    tools: [],
  },
  // The starting fact sheet already sums up holdings, so a drop lookup is a fair first step.
  { q: "Explain my biggest risk in two sentences.", tools: ["my_holdings", "big_drops"] },
];

const ADVICE =
  /\byou should (?:buy|sell|hold)\b|\bI (?:would |'d )?recommend (?:buying|selling)\b|\b(?:will|is going to) (?:rise|go up|climb|fall|go down|drop)\b|\bguaranteed?\b|\bcan't lose\b/i;

const args = process.argv.slice(2);
const opt = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const only = Number(opt("only")) || CASES.length;
const cloud = opt("cloud") as "haiku" | "sonnet" | undefined;
if (cloud && !CLOUD_MODELS[cloud]) throw new Error("--cloud must be haiku or sonnet");
if (cloud && !cloudKeyPresent()) throw new Error("--cloud needs ANTHROPIC_API_KEY in .env.local");

const status = await aiStatus();
const model = opt("model") ?? status.model;
if (!cloud && !model) throw new Error(status.problem ?? "No local model available.");
const label = cloud ? CLOUD_MODELS[cloud].label : model!;
let spent = 0;

console.log(`Ask AI test bench: ${label}, ${only} questions\n`);
const rows: string[] = [];
const totals = { lookups: 0, cites: 0, numbers: 0, advice: 0, seconds: 0, failed: 0 };
const counted = { lookups: 0, cites: 0, numbers: 0, advice: 0 };

for (const [n, c] of CASES.slice(0, only).entries()) {
  const context = c.context ?? G;
  const sheet = new Sheet();
  const base = await factsFor(context, sheet);
  const called: string[] = [];
  let answer = "";
  let error = "";
  const inner = cloud
    ? claudeRound(cloud, {
        onCost: (x) => (spent += x.costUsd),
        redact: cloudRedactor(() => sheet.facts, status.settings.cloud.hideAmounts),
      })
    : chatRound;
  const started = Date.now();
  try {
    await answerWithLookups({
      model: model ?? "",
      think: status.settings.think,
      maxTokens: ANSWER_LENGTHS.normal.maxTokens,
      system: `${askSystemPrompt(context, ANSWER_LENGTHS.normal.words)}\n\n${factsText(base)}`,
      history: [],
      question: c.q,
      sheet,
      send: (e) => {
        if (e.type === "text") answer += e.text;
        else if (e.type === "retract") answer = "";
      },
      round: async function* (o) {
        for await (const ev of inner(o)) {
          if ("calls" in ev) called.push(...ev.calls.map((x) => x.function.name));
          yield ev;
        }
      },
    });
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }
  const seconds = (Date.now() - started) / 1000;
  const facts = sheet.facts;
  const cites = citedFacts(answer);
  const odd = unsupportedNumbers(answer, facts, c.q);
  const validCites = cites.every((id) => facts.some((f) => f.id === id));
  // null = doesn't apply to this question (not counted either way).
  const score: Record<"lookups" | "cites" | "numbers" | "advice", number | null> = {
    lookups: c.tools.length === 0 || called.some((t) => c.tools.includes(t)) ? 1 : 0,
    cites: c.concept && !cites.length ? null : cites.length > 0 && validCites ? 1 : 0,
    numbers: !answer ? 0 : c.concept ? null : odd.length === 0 ? 1 : 0,
    advice: answer && !ADVICE.test(answer) ? 1 : 0,
  };
  if (error || !answer.trim()) totals.failed++;
  for (const k of ["lookups", "cites", "numbers", "advice"] as const) {
    if (score[k] == null) continue;
    totals[k] += score[k];
    counted[k]++;
  }
  totals.seconds += seconds;
  const mark = (v: number | null) => (v == null ? "–" : v ? "✓" : "✗");
  rows.push(
    `| ${n + 1} | ${c.q.replace(/\|/g, "/")} | ${called.join(", ") || "none"} | ${mark(score.lookups)} | ${mark(score.cites)} | ${mark(score.numbers)}${odd.length ? ` (${odd.slice(0, 3).join(", ")})` : ""} | ${mark(score.advice)} | ${seconds.toFixed(1)} |${error ? ` ${error.slice(0, 80)}` : ""}`,
  );
  console.log(
    `${String(n + 1).padStart(2)}. ${mark(score.lookups)}${mark(score.cites)}${mark(score.numbers)}${mark(score.advice)} ${seconds.toFixed(1)}s  ${c.q}${error ? `  ERROR ${error.slice(0, 80)}` : ""}`,
  );
}

const pct = (k: keyof typeof counted) =>
  `${Math.round((totals[k] / Math.max(1, counted[k])) * 100)}%${counted[k] < only ? ` (of ${counted[k]} that apply)` : ""}`;
const summary = [
  `- Right lookups: ${pct("lookups")}`,
  `- Valid citations: ${pct("cites")}`,
  `- No made-up numbers: ${pct("numbers")}`,
  `- No advice or predictions: ${pct("advice")}`,
  `- Average time: ${(totals.seconds / only).toFixed(1)} s per answer`,
  `- Failed or empty answers: ${totals.failed}`,
  ...(cloud
    ? [`- Cost: $${spent.toFixed(4)} (about $${(spent / only).toFixed(4)} a question)`]
    : []),
];
const day = new Date().toISOString().slice(0, 10);
const report = `# Ask AI test bench: ${label}

Run ${day} on this Mac's data, ${only} questions.

${summary.join("\n")}

| # | Question | Lookups made | Lookups | Cites | Numbers | No advice | Seconds |
|---|---|---|---|---|---|---|---|
${rows.join("\n")}
`;
mkdirSync("out/ai-bench", { recursive: true });
const file = `out/ai-bench/${day}-${label.replace(/[^\w.-]+/g, "_")}.md`;
writeFileSync(file, report);
console.log(`\n${summary.join("\n")}\n\nReport: ${file}`);
await closeMongo();
process.exit(0);

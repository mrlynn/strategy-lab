import {
  HORIZON_LABEL,
  NEWS_PROMPT_VERSION,
  NEWS_TOPICS,
  ROLLUP_PROMPT_VERSION,
  formLabel,
  unsupportedNumbers,
  type NewsAnalysis,
  type NewsItem,
  type NewsReaction,
  type NewsRollup,
  type RollupScore,
} from "@strategy-lab/shared";
import { z } from "zod";
import { chatJson } from "./ollama";

/**
 * Prompts and checks for the AI's reading of the news. The model only sees the
 * article (or filing) itself and numbers the app computed, so every claim can
 * be checked against what it was given.
 */

const leaning = z.enum(["positive", "negative", "mixed", "neutral"]);
const strength = z.enum(["small", "moderate", "large"]);
const horizon = z.enum(["days", "months", "years", "unclear"]);
const confidence = z.enum(["low", "medium", "high"]);

export const itemSchema = z.object({
  summary: z.string().min(1).max(700),
  whyItMatters: z.string().max(600),
  topic: z.enum(NEWS_TOPICS),
  aboutTheCompany: z.boolean(),
  impacts: z
    .array(
      // Reasons first, labels after: the model writes its argument before picking a
      // label, instead of picking the first label and explaining it afterwards.
      z.object({
        symbol: z.string(),
        reasoning: z.string().max(600),
        counterCase: z.string().max(500),
        leaning,
        strength,
        horizon,
        confidence,
      }),
    )
    .min(1)
    .max(4),
  terms: z.array(z.object({ term: z.string().max(60), meaning: z.string().max(240) })).max(3),
});
const itemJsonSchema = z.toJSONSchema(itemSchema);

const STYLE = `Who you're writing for: a smart beginner who is not a finance person. Use plain, everyday words. Explain any finance term in a few words. Be direct and concrete, no hype.`;

export const ITEM_SYSTEM = `You are the news analyst inside Strategy Lab, a private research app. You read one news article or SEC filing about a company and explain what it could mean for the company's stock.

${STYLE}

How to fill the fields:
- summary: two or three sentences on what actually happened. Facts only.
- whyItMatters: one or two sentences on why a shareholder might care (or "Routine; unlikely to matter much" when that's the honest answer).
- topic: the closest category.
- aboutTheCompany: false when the company is only mentioned in passing, in a list, or in a market roundup.
- impacts: one entry for each ticker you are asked about.
  - Write reasoning and counterCase first, then choose the labels that match them.
  - leaning: is this news more likely good or bad for the stock price? Use "neutral" only for routine paperwork with no new information; results, buybacks, dividends, deals and insider buying usually lean one way or are "mixed".
  - strength: how much it could matter: small (routine), moderate (results, guidance, a sizable deal or buyback, management changes), large (could change the company's outlook).
  - horizon: when it would show: days (a quick reaction), months (results, deals, buybacks playing out), years (the long-term story), or unclear. Don't default to days.
  - confidence: how sure you are of the leaning. Low when the article is thin, promotional, or about something uncertain.
  - reasoning: two or three plain sentences on why it leans that way: what investors usually read into this kind of news.
  - counterCase: the best argument the other way, in one or two sentences. Always give one.
- terms: up to three finance words from the article, explained simply. Empty if none.

Hard rules:
1. Use only numbers that appear in the article. Never invent figures, price targets or forecasts, and don't work out new totals yourself.
2. Never say to buy, sell or hold, and never predict a price. Describe how the news could be read.
3. Company press releases are written to sound good. Weigh what happened, not the tone.
4. Selling new shares (an offering) usually weighs on the price because each share becomes a smaller slice; say so when it applies.`;

function itemPrompt(
  item: NewsItem,
  symbols: { symbol: string; name?: string }[],
  reaction: NewsReaction | null,
): string {
  const lines = [
    `Tickers to assess: ${symbols.map((s) => (s.name ? `${s.symbol} (${s.name})` : s.symbol)).join(", ")}`,
    `Published: ${item.publishedAt.toISOString().slice(0, 16).replace("T", " ")} UTC`,
    `Source: ${item.outlet ?? item.source}`,
    item.filing ? `Filing: ${formLabel(item.filing.form)}` : "",
    item.plain ? `What the app already knows: ${item.plain}` : "",
    `Headline: ${item.headline}`,
    item.teaser && item.teaser !== item.body ? `Summary from the source: ${item.teaser}` : "",
    `Text:\n${item.body ?? item.teaser ?? "(headline only)"}`,
  ];
  if (reaction)
    lines.push(
      `For context only, how ${symbols[0]!.symbol} moved: ${pctText(reaction.oneDay)} on ${reaction.day}${
        reaction.fiveDay != null ? `, ${pctText(reaction.fiveDay)} after five trading days` : ""
      }. You may mention this, but don't treat it as proof.`,
    );
  return lines.filter(Boolean).join("\n");
}

const pctText = (v: number) => `${v >= 0 ? "+" : ""}${(v * 100).toFixed(1)}%`;

/** Reads one item for the given tickers. */
export async function analyzeItem(opts: {
  model: string;
  item: NewsItem;
  symbols: { symbol: string; name?: string }[];
  reaction: NewsReaction | null;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
}): Promise<NewsAnalysis> {
  const user = itemPrompt(opts.item, opts.symbols, opts.reaction);
  const raw = await chatJson<unknown>({
    model: opts.model,
    system: ITEM_SYSTEM,
    user,
    schema: itemJsonSchema,
    ...(opts.signal ? { signal: opts.signal } : {}),
    ...(opts.fetchImpl ? { fetchImpl: opts.fetchImpl } : {}),
  });
  const parsed = itemSchema.parse(raw);
  const wanted = new Set(opts.symbols.map((s) => s.symbol));
  // Keep only the tickers asked about; fill any the model skipped as unclear.
  const impacts = parsed.impacts
    .map((i) => ({ ...i, symbol: i.symbol.toUpperCase().replace(/[^A-Z.]/g, "") }))
    .filter((i) => wanted.has(i.symbol));
  if (!impacts.length && parsed.impacts[0])
    impacts.push({ ...parsed.impacts[0], symbol: opts.symbols[0]!.symbol });
  const written = [
    parsed.summary,
    parsed.whyItMatters,
    ...impacts.flatMap((i) => [i.reasoning, i.counterCase]),
  ].join("\n");
  return {
    model: opts.model,
    analyzedAt: new Date(),
    promptVersion: NEWS_PROMPT_VERSION,
    summary: parsed.summary,
    whyItMatters: parsed.whyItMatters,
    topic: parsed.topic,
    aboutTheCompany: parsed.aboutTheCompany,
    impacts,
    terms: parsed.terms,
    unsupportedNumbers: unsupportedNumbers(written, [], user),
  };
}

// ---------- Roll-up ----------

export const rollupSchema = z.object({
  summary: z.string().max(1400),
  bullCase: z.array(z.string().max(300)).max(4),
  bearCase: z.array(z.string().max(300)).max(4),
  watchFor: z.array(z.string().max(240)).max(4),
  politicians: z.string().max(1000).nullable(),
  // Judged after the evidence is written out.
  score: z.number().int().min(-2).max(2),
  confidence,
  headline: z.string().min(1).max(240),
});
const rollupJsonSchema = z.toJSONSchema(rollupSchema);

export const ROLLUP_SYSTEM = `You are the news analyst inside Strategy Lab, a private research app. You get a numbered list of recent news items about one stock (each with the app's earlier reading of it) and some price facts. You sum up what the news, taken together, suggests for the stock.

${STYLE}

How to fill the fields:
- score: the overall leaning of the news for the stock: -2 clearly negative, -1 leans negative, 0 mixed or nothing important, 1 leans positive, 2 clearly positive. Weigh big, company-specific items much more than routine ones and roundups. Recent items count more.
- confidence: low when there are few items, they're mostly press releases or routine filings, or they point different ways; high only when several solid items agree.
- headline: one plain sentence, the main takeaway.
- summary: three to five sentences tying the important items together. Cite items like [N2] right after the claim.
- bullCase: up to four short points someone buying now would be betting on, each citing items.
- bearCase: up to four short points someone selling or staying away would worry about, each citing items. Always give at least one, even when the news is good.
- watchFor: up to four upcoming things that could move the stock (next results, a deal closing, a vote), only if the items mention them.
- politicians: only if POLITICIAN TRADES are listed. In two to four sentences, say what was in the news in the weeks before those trades [N#], and what might plausibly have drawn a buyer (or seller) then. Say clearly that nobody can know their reasons, that they may have relied on public information or an adviser, and that reports come out weeks late. Otherwise null.

Hard rules:
1. Every number must come from the items or the PRICE FACTS. Never invent figures, price targets or forecasts.
2. Never tell the person to buy, sell or hold, and never predict a price. Describe what the news suggests and the case on each side.
3. Company press releases are written to sound good; insider purchases with their own money are a stronger signal than awards or tax sales.`;

export interface RollupInput {
  symbol: string;
  name?: string;
  items: { item: NewsItem; reaction: NewsReaction | null }[];
  priceFacts: string[];
  politicianTrades: string[];
  days: number;
}

function rollupPrompt(input: RollupInput): string {
  const items = input.items.map(({ item, reaction }, i) => {
    const ai = item.ai;
    const impact = ai?.impacts.find((x) => x.symbol === input.symbol) ?? ai?.impacts[0];
    const parts = [
      `[N${i + 1}] ${item.publishedAt.toISOString().slice(0, 10)} · ${item.outlet ?? item.source}${
        item.filing ? ` · ${formLabel(item.filing.form)}` : ""
      }`,
      `Headline: ${item.headline}`,
      ai ? `What happened: ${ai.summary}` : item.plain ? `What happened: ${item.plain}` : "",
      !ai && item.teaser && item.teaser !== item.plain ? `Summary: ${item.teaser}` : "",
      impact
        ? `Earlier reading: ${impact.leaning}, ${impact.strength}, over ${HORIZON_LABEL[impact.horizon]}, ${impact.confidence} confidence. ${impact.reasoning}`
        : "",
      ai && !ai.aboutTheCompany ? "(Only a passing mention of the company.)" : "",
      reaction
        ? `Price move: ${pctText(reaction.oneDay)} on ${reaction.day}${
            reaction.fiveDay != null ? `, ${pctText(reaction.fiveDay)} after five days` : ""
          }`
        : "",
    ];
    return parts.filter(Boolean).join("\n");
  });
  return [
    `Stock: ${input.symbol}${input.name ? ` (${input.name})` : ""}. News from the last ${input.days} days, newest first.`,
    input.priceFacts.length
      ? `PRICE FACTS:\n${input.priceFacts.map((f) => `- ${f}`).join("\n")}`
      : "",
    input.politicianTrades.length
      ? `POLITICIAN TRADES (from public STOCK Act reports):\n${input.politicianTrades.map((t) => `- ${t}`).join("\n")}`
      : "",
    `NEWS ITEMS:\n${items.join("\n\n")}`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

export async function rollUp(opts: {
  model: string;
  input: RollupInput;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
}): Promise<Omit<NewsRollup, "_id">> {
  const user = rollupPrompt(opts.input);
  const raw = await chatJson<unknown>({
    model: opts.model,
    system: ROLLUP_SYSTEM,
    user,
    schema: rollupJsonSchema,
    maxTokens: 1800,
    ...(opts.signal ? { signal: opts.signal } : {}),
    ...(opts.fetchImpl ? { fetchImpl: opts.fetchImpl } : {}),
  });
  const p = rollupSchema.parse(raw);
  const written = [
    p.headline,
    p.summary,
    ...p.bullCase,
    ...p.bearCase,
    ...p.watchFor,
    p.politicians ?? "",
  ].join("\n");
  const ids = opts.input.items.map((x) => x.item._id);
  const cited: string[] = [];
  for (const m of written.matchAll(/N(\d+)/g)) {
    const id = ids[Number(m[1]) - 1];
    if (id && !cited.includes(id)) cited.push(id);
  }
  return {
    symbol: opts.input.symbol,
    model: opts.model,
    createdAt: new Date(),
    promptVersion: ROLLUP_PROMPT_VERSION,
    newestItemAt: opts.input.items[0]?.item.publishedAt ?? null,
    itemCount: opts.input.items.length,
    days: opts.input.days,
    score: p.score as RollupScore,
    confidence: p.confidence,
    headline: p.headline,
    summary: p.summary,
    bullCase: p.bullCase,
    bearCase: p.bearCase,
    watchFor: p.watchFor,
    politicians: opts.input.politicianTrades.length ? p.politicians : null,
    itemIds: ids,
    citedItemIds: cited,
    unsupportedNumbers: unsupportedNumbers(written.replace(/\[?N\d+\]?/g, " "), [], user),
  };
}

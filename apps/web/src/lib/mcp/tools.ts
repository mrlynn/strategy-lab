import "server-only";
import {
  backtestRunsCollection,
  enqueueJob,
  getAppSettings,
  getJob,
  getLatestVersion,
  getStrategy,
  isObjectId,
  listRuns,
  listStrategies,
} from "@strategy-lab/db";
import { describeStrategy, resolveParameters } from "@strategy-lab/engine";
import { DEFAULT_SETTINGS, type ChartDataset, type NextStep } from "@strategy-lab/shared";
import { z } from "zod";
import { cloudRedactor, PRIVATE_SOURCES } from "../ai/privacy";
import { Sheet } from "../ai/sheet";
import { TOOLS, jsonSchema, runTool } from "../ai/tools";
import { getDb } from "../db";
import { signedPct } from "../format";
import { nyDate } from "../ny";
import { DEFAULT_APP_ORIGIN } from "../strategy-share";

/**
 * Strategy Lab as an MCP server's toolbox: what Claude Desktop, Claude Code
 * or any other assistant can call. It reuses Ask AI's read-only lookups and
 * adds three backtest tools (list strategies, queue a backtest of a saved
 * one, read its result). Nothing here places orders, moves money, or
 * changes or deletes saved data; the only writes are queueing a backtest and
 * starting a price download for a ticker the app hasn't stored yet.
 */

export interface McpToolInfo {
  name: string;
  title: string;
  description: string;
  inputSchema: object;
  /** True for lookups; false for the one tool that queues work (run_backtest). */
  readOnly: boolean;
}

export interface McpToolResult {
  text: string;
  isError: boolean;
}

/** Ask AI's wording assumes its own screen; outside the app a few lines read differently. */
const DESCRIPTION_FIXES: Record<string, (d: string) => string> = {
  test_rule: (d) =>
    d.replace(
      "the person can save it with the button under the answer.",
      "the person can save it from the link in the result, or save it as a strategy in the app and use run_backtest.",
    ),
};

const TITLES: Record<string, string> = {
  find_ticker: "Find a ticker",
  stock_overview: "Stock overview",
  compare_stocks: "Compare stocks",
  big_drops: "Biggest drops and recoveries",
  invest_what_if: "What if I had invested",
  thinking_of_buying: "Thinking of buying? check",
  my_holdings: "What I own",
  my_stock_awards: "My stock awards",
  my_play_money_pots: "My play-money pots",
  my_backtests: "My recent backtests",
  backtest_details: "Backtest details",
  test_rule: "Quick-test a rule",
  politician_trades: "Congress members' trades",
  stock_news: "Stock news",
  market_today: "Market today",
  market_pulse: "Market pulse",
  todays_signals: "Today's signals",
  my_stocks_overview: "My stocks",
  screen_sp500: "S&P 500 screener",
  my_retirement: "My retirement accounts",
  everything_i_own: "Everything I own",
  everything_about_ticker: "Everything about a ticker",
};

const objectId = z.string().regex(/^[a-f0-9]{24}$/i);
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .describe("A date as YYYY-MM-DD");

const listStrategiesSchema = z.object({});
const runBacktestSchema = z.object({
  strategyId: objectId.describe("The strategyId from list_strategies"),
  start: day.optional().describe("First day to test, YYYY-MM-DD. Default 2016-01-01."),
  end: day.optional().describe("Last day to test, YYYY-MM-DD. Default today."),
});
const backtestStatusSchema = z.object({
  jobId: objectId.describe("The jobId run_backtest gave back"),
});

interface ExtraTool {
  name: string;
  title: string;
  description: string;
  schema: z.ZodType;
  readOnly: boolean;
  run: (args: never) => Promise<McpToolResult>;
}

const EXTRA: ExtraTool[] = [
  {
    name: "list_strategies",
    title: "My saved strategies",
    description:
      "The person's saved strategies (sets of buying and selling rules), newest first: name, strategyId, latest version, the rules in plain words, and the last backtest's result if there is one. Use a strategyId with run_backtest.",
    schema: listStrategiesSchema,
    readOnly: true,
    run: listStrategiesTool,
  },
  {
    name: "run_backtest",
    title: "Run a backtest",
    description:
      "Queues a backtest of a saved strategy's latest version: the app replays its rules on past prices, with trading costs, buying at the next day's open, and keeps the last part of the period back as a test the rules weren't tuned on. The Strategy Lab worker (started with the app) does the work, usually in under a minute. Returns a jobId; call backtest_status with it to get the result. It only tests rules on old prices; it never places a trade.",
    schema: runBacktestSchema,
    readOnly: false,
    run: runBacktestTool,
  },
  {
    name: "backtest_status",
    title: "Backtest status and result",
    description:
      "Whether a backtest queued with run_backtest has finished, and once it has, its full result: yearly return, worst drop and the rest against just holding the benchmark, for the whole period and for the later test period. If it's still running, wait a little and ask again.",
    schema: backtestStatusSchema,
    readOnly: true,
    run: backtestStatusTool,
  },
];

/** Every tool, as MCP's tools/list wants it. */
export function mcpTools(): McpToolInfo[] {
  return [
    ...TOOLS.map((t) => ({
      name: t.name,
      title: TITLES[t.name] ?? t.name,
      description: (DESCRIPTION_FIXES[t.name] ?? ((d: string) => d))(t.description),
      inputSchema: jsonSchema(t.schema),
      readOnly: true,
    })),
    ...EXTRA.map((t) => ({
      name: t.name,
      title: t.title,
      description: t.description,
      inputSchema: jsonSchema(t.schema),
      readOnly: t.readOnly,
    })),
  ];
}

/** Where links in results point: the app on this Mac. */
export function appOrigin(env: Record<string, string | undefined> = process.env): string {
  const raw = env.MCP_APP_URL?.trim();
  if (!raw) return DEFAULT_APP_ORIGIN;
  try {
    return new URL(raw).origin;
  } catch {
    return DEFAULT_APP_ORIGIN;
  }
}

/**
 * Whether to hide dollar amounts and share counts of what the person owns.
 * MCP_HIDE_AMOUNTS=1 or 0 wins; otherwise it follows Settings → AI → "Hide
 * my dollar amounts", because whatever an assistant reads goes to its cloud.
 */
export async function hideAmounts(
  env: Record<string, string | undefined> = process.env,
): Promise<boolean> {
  const v = env.MCP_HIDE_AMOUNTS?.trim().toLowerCase();
  if (v && ["1", "true", "yes", "on"].includes(v)) return true;
  if (v && ["0", "false", "no", "off"].includes(v)) return false;
  try {
    return (await getAppSettings(getDb())).ai.cloud.hideAmounts;
  } catch {
    return DEFAULT_SETTINGS.ai.cloud.hideAmounts;
  }
}

const CHART_LINE = /^\[D\d+\] Chart available: .*$/;
const MAX_CHART_CHARS = 6000;

function absolute(href: string, origin: string): string {
  return /^https?:\/\//.test(href) ? href : `${origin}${href.startsWith("/") ? "" : "/"}${href}`;
}

/** Chart data as compact JSON an assistant can draw from, or nothing if it's too big. */
function chartText(d: ChartDataset): string | null {
  const copy: Partial<ChartDataset> = { ...d };
  delete copy.id;
  // Fractions like 0.4652345678 would read as long digit runs (and waste room): 4 decimals is plenty.
  const json = JSON.stringify(copy, (_k, v: unknown) =>
    typeof v === "number" && !Number.isInteger(v) ? Number(v.toFixed(4)) : v,
  );
  return json.length <= MAX_CHART_CHARS ? `- ${d.title}: ${json}` : null;
}

/** Turns one Ask AI lookup's sheet into the text an MCP client reads. */
export function formatLookup(
  content: string,
  sheet: Sheet,
  opts: { origin: string; hideAmounts: boolean },
): string {
  const body = content
    .split("\n")
    .filter((l) => !CHART_LINE.test(l))
    .join("\n")
    .trim();
  const parts = [body || "Nothing found."];

  const privateSheet = sheet.facts.some((f) => f.source && PRIVATE_SOURCES.has(f.source));
  const charts = sheet.datasets
    .filter((d) => !(opts.hideAmounts && privateSheet && d.unit === "money"))
    .map(chartText)
    .filter((x): x is string => x !== null);
  if (charts.length)
    parts.push(`Chart data (percent values are fractions: 0.12 means 12%):\n${charts.join("\n")}`);

  const links = new Map<string, string>();
  for (const s of sheet.steps as NextStep[])
    if (s.kind === "link") links.set(absolute(s.href, opts.origin), s.label);
  for (const f of sheet.facts)
    if (f.href && !links.has(absolute(f.href, opts.origin)) && links.size < 8)
      links.set(absolute(f.href, opts.origin), f.source ?? f.label);
  if (links.size)
    parts.push(
      `See it in Strategy Lab:\n${[...links].map(([href, label]) => `- ${label}: ${href}`).join("\n")}`,
    );

  const redact = cloudRedactor(() => sheet.facts, opts.hideAmounts);
  return redact(parts.join("\n\n"));
}

/** Runs one tool by name; never throws (problems come back as an error result). */
export async function callMcpTool(name: string, rawArgs: unknown): Promise<McpToolResult> {
  const extra = EXTRA.find((t) => t.name === name);
  try {
    if (extra) {
      const parsed = extra.schema.safeParse(rawArgs ?? {});
      if (!parsed.success) return badInputs(name, parsed.error);
      return await extra.run(parsed.data as never);
    }
    const sheet = new Sheet();
    const out = await runTool(name, rawArgs, sheet);
    if (!out.ok) return { text: out.content, isError: true };
    const text = formatLookup(out.content, sheet, {
      origin: appOrigin(),
      hideAmounts: await hideAmounts(),
    });
    return { text, isError: false };
  } catch (e) {
    return { text: `${name} failed: ${e instanceof Error ? e.message : String(e)}`, isError: true };
  }
}

function badInputs(name: string, error: z.ZodError): McpToolResult {
  return {
    isError: true,
    text: `The inputs for ${name} weren't right: ${error.issues
      .slice(0, 3)
      .map((i) => `${i.path.join(".") || "input"} ${i.message}`)
      .join("; ")}.`,
  };
}

async function listStrategiesTool(): Promise<McpToolResult> {
  const db = getDb();
  const [strategies, runs] = await Promise.all([listStrategies(db), listRuns(db, { limit: 200 })]);
  const origin = appOrigin();
  if (!strategies.length)
    return {
      isError: false,
      text: `No saved strategies yet. The person can make one at ${origin}/strategies/new, or try a rule right away with test_rule.`,
    };
  const lastRun = new Map<string, (typeof runs)[number]>();
  for (const r of runs) {
    const id = r.strategyId.toHexString();
    if (!lastRun.has(id) && r.status === "complete") lastRun.set(id, r);
  }
  const blocks: string[] = [];
  for (const s of strategies.slice(0, 25)) {
    const id = s._id.toHexString();
    const version = await getLatestVersion(db, s._id);
    const rules = version ? describeStrategy(version.spec, resolveParameters(version.spec)) : [];
    const r = lastRun.get(id);
    blocks.push(
      [
        `“${s.name}” (strategyId ${id}, version ${s.latestVersion}${s.status !== "draft" ? `, ${s.status}` : ""})`,
        s.description ? `About: ${s.description}` : "",
        rules.length ? `Rules: ${rules.join(" ")}` : "",
        r
          ? `Last backtest ${r.range.start} to ${r.range.end}: per year ${signedPct(r.metrics?.full.cagr)} vs just holding ${r.benchmark?.symbol ?? "the benchmark"} ${signedPct(r.benchmark?.metrics.full.cagr)}; later test part ${signedPct(r.metrics?.outOfSample?.cagr)} (runId ${r._id.toHexString()})`
          : "No finished backtest yet.",
        `Open: ${origin}/strategies/${id}`,
      ]
        .filter(Boolean)
        .join("\n"),
    );
  }
  if (strategies.length > 25) blocks.push(`…and ${strategies.length - 25} more in the app.`);
  return { isError: false, text: blocks.join("\n\n") };
}

async function runBacktestTool(a: z.infer<typeof runBacktestSchema>): Promise<McpToolResult> {
  const db = getDb();
  const strategy = await getStrategy(db, a.strategyId);
  if (!strategy) return { isError: true, text: "No saved strategy with that strategyId." };
  const version = await getLatestVersion(db, strategy._id);
  if (!version) return { isError: true, text: `“${strategy.name}” has no saved rules yet.` };
  const start = a.start ?? "2016-01-01";
  const end = a.end ?? nyDate();
  if (start >= end) return { isError: true, text: "The start date has to be before the end date." };
  // A backtest that fails will fail the same way again, so one attempt.
  const { id } = await enqueueJob(
    db,
    "backtest",
    { strategyVersionId: version._id.toHexString(), range: { start, end } },
    { maxAttempts: 1 },
  );
  return {
    isError: false,
    text: [
      `Queued a backtest of “${strategy.name}” version ${version.version}, ${start} to ${end}.`,
      `jobId: ${id.toHexString()}`,
      "Call backtest_status with that jobId in about 15 seconds. Strategy Lab's worker has to be running (it starts with the app).",
      `Progress in the app: ${appOrigin()}/runs`,
    ].join("\n"),
  };
}

/** After this long still queued, the worker probably isn't running. */
const STUCK_MS = 2 * 60_000;

async function backtestStatusTool(a: z.infer<typeof backtestStatusSchema>): Promise<McpToolResult> {
  const db = getDb();
  if (!isObjectId(a.jobId)) return { isError: true, text: "That isn't a jobId." };
  const job = await getJob(db, a.jobId);
  if (!job || job.type !== "backtest")
    return { isError: true, text: "No backtest with that jobId." };
  if (job.status === "queued") {
    const waited = Date.now() - job.createdAt.getTime();
    return {
      isError: false,
      text:
        waited > STUCK_MS
          ? `Still waiting to start after ${Math.round(waited / 60_000)} minutes. Strategy Lab's worker is probably not running: start the app (npm run dev, or the Mac app) and it will pick the backtest up.`
          : "Waiting for the worker to pick it up. Ask again in a few seconds.",
    };
  }
  if (job.status === "running") {
    const p = job.progress;
    const pctDone = p
      ? ` (${Math.round(p.percent)}% done${p.message ? `: ${p.message}` : ""})`
      : "";
    return { isError: false, text: `Running${pctDone}. Ask again in a few seconds.` };
  }
  if (job.status === "failed")
    return { isError: false, text: `The backtest failed: ${job.error ?? "no reason given"}.` };
  const run = await backtestRunsCollection(db).findOne(
    { jobId: job._id },
    { projection: { _id: 1 } },
  );
  if (!run)
    return { isError: false, text: "Finished, but its result isn't saved yet. Ask again shortly." };
  return callMcpTool("backtest_details", { runId: run._id.toHexString() });
}

/**
 * The research assistant: a local language model that explains numbers the app
 * computed. It never sees raw prices it could misquote, only a numbered fact
 * sheet, and it is told to cite each fact it uses as [F3].
 */

/** One number (or short statement) the app worked out, with where it came from. */
export interface Fact {
  /** "F1", "F2", ... in the order given to the model. */
  id: string;
  label: string;
  /** Already formatted for reading, e.g. "+12.4%" or "$187.20" or "above". */
  value: string;
  /** Plain-English meaning, for the hover card. */
  hint?: string;
  /** Where it came from, e.g. "Prices" or "What I own", for the sources line. */
  source?: string;
  /**
   * Where to see it: a page in the app ("/holdings/retirement") or, for news
   * and filings, the original article. Citations link here.
   */
  href?: string;
}

/** How a chart's numbers read: dollars, percents (fractions: 0.12 is 12%) or plain. */
export type ChartUnit = "money" | "percent" | "number";

/**
 * Chart data a lookup produced. The model never sees the numbers, only a
 * one-line description and the id; it places a chart by writing [chart D3]
 * on its own line, and the app draws it from this.
 */
export type ChartDataset =
  | {
      id: string;
      kind: "lines";
      title: string;
      /** Plain-English caption under the chart. */
      note?: string;
      /** Dates, YYYY-MM-DD. */
      x: string[];
      series: { label: string; values: (number | null)[]; muted?: boolean }[];
      unit: ChartUnit;
      /** Shade from this date to the end (e.g. the out-of-sample test period). */
      shadeFrom?: string;
      shadeLabel?: string;
      /** Fill under the first line (drawdown charts). */
      area?: boolean;
      /** A horizontal reference line, e.g. 0 or the amount put in. */
      baseline?: number;
    }
  | {
      id: string;
      kind: "bars";
      title: string;
      note?: string;
      categories: string[];
      series: { label: string; values: (number | null)[] }[];
      unit: ChartUnit;
      horizontal?: boolean;
    }
  | {
      id: string;
      kind: "donut";
      title: string;
      note?: string;
      slices: { label: string; value: number }[];
      unit: ChartUnit;
    };

/** A next step the app offers under an answer: a page to open, or saving a tested rule. */
export type NextStep =
  { kind: "link"; label: string; href: string } | { kind: "save-idea"; label: string; idea: Idea };

export interface FactSheet {
  /** What the sheet is about, e.g. "AAPL" or "Golden cross v2, run of Dec 7". */
  title: string;
  /** Last trading day the numbers include. */
  asOf: string | null;
  facts: Fact[];
}

export type AssistantContext =
  | { kind: "stock"; symbol: string }
  | { kind: "run"; runId: string }
  | { kind: "overview" }
  /** The "My goal" page: the money goal, paths and tickers being researched. */
  | { kind: "goal" }
  /** "Ask anything": no page behind it; the model looks up what it needs. */
  | { kind: "general" };

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

/** One line of the streamed answer (newline-delimited JSON). */
export type AskEvent =
  | {
      type: "facts";
      sheet: FactSheet;
      model: string;
      /** True when a paid cloud model (not the Mac) writes this answer. */
      cloud?: boolean;
      /** Why the cloud model wasn't used, when it's switched on. */
      notice?: string;
    }
  /** The model is looking something up, e.g. "Getting NVDA's price history". */
  | { type: "step"; text: string }
  /** Facts a lookup added to the sheet (ids continue from the sheet's). */
  | { type: "facts-add"; facts: Fact[]; datasets?: ChartDataset[]; steps?: NextStep[] }
  /** The saved conversation this answer belongs to (sent first). */
  | { type: "conversation"; id: string }
  /** Throw away the answer text so far: the model went on to look more things up. */
  | { type: "retract" }
  | { type: "text"; text: string }
  /**
   * Where the answer stands while nothing is being written yet: "loading" (the
   * model is being read into memory, slow the first time after a break) or
   * "quick" (a small model is writing a first take).
   */
  | { type: "phase"; phase: "loading" | "quick"; model: string }
  /** The model's private reasoning as it thinks (thinking models only); shown faintly, never saved. */
  | { type: "thinking"; text: string }
  /** The small model's quick first take, streamed and saved alongside the full answer. */
  | { type: "draft"; text: string; reset?: boolean }
  | { type: "done" }
  | { type: "error"; message: string };

// ---------- Saved conversations ----------

/** One question and its answer, as saved. */
export interface SavedTurn {
  /** Optional for conversations saved before quick takes were retained. */
  draft?: string;
  quickModel?: string;
  question: string;
  answer: string;
  /** Lookups it made, as shown ("Reading NVDA's prices and setups"). */
  steps: string[];
  datasets: ChartDataset[];
  next: NextStep[];
  /** Highest fact id this turn could cite ("F42"): its sheet is the conversation's facts up to here. */
  lastFact: string | null;
  model: string;
  at: string;
}

/** A conversation with the assistant, kept in the local database. */
export interface Conversation {
  id: string;
  title: string;
  context: AssistantContext;
  /** Every fact any turn looked up, in id order. */
  facts: Fact[];
  sheetTitle: string;
  asOf: string | null;
  turns: SavedTurn[];
  createdAt: string;
  updatedAt: string;
}

export interface ConversationSummary {
  id: string;
  title: string;
  context: AssistantContext;
  turns: number;
  updatedAt: string;
}

/** The morning briefing on Today, made once per trading day. */
export interface Briefing {
  /** Last stored trading day it covers. */
  asOf: string;
  answer: string;
  steps: string[];
  facts: Fact[];
  datasets: ChartDataset[];
  next: NextStep[];
  model: string;
  createdAt: string;
}

// ---------- Hunch → rules ----------

/**
 * The small rule vocabulary the model may use to write down a hunch. The app
 * turns it into a real strategy (compileIdea in the engine), so the model never
 * writes the full JSON rule format itself.
 */
export type IdeaCondition =
  | { kind: "priceAboveAverage"; days: number }
  | { kind: "priceBelowAverage"; days: number }
  | { kind: "priceCrossesAboveAverage"; days: number }
  | { kind: "priceCrossesBelowAverage"; days: number }
  | { kind: "averageCrossesAbove"; fastDays: number; slowDays: number }
  | { kind: "averageCrossesBelow"; fastDays: number; slowDays: number }
  | { kind: "rsiBelow"; level: number }
  | { kind: "rsiAbove"; level: number }
  | { kind: "newHigh"; days: number }
  | { kind: "newLow"; days: number }
  | { kind: "droppedPercent"; percent: number; days: number }
  | { kind: "rosePercent"; percent: number; days: number }
  | { kind: "macdCrossesAbove" }
  | { kind: "macdCrossesBelow" }
  | { kind: "belowLowerBand" }
  | { kind: "aboveUpperBand" };

export type IdeaConditionKind = IdeaCondition["kind"];

export interface Idea {
  /** Short name, e.g. "Buy AAPL dips in an uptrend". */
  name: string;
  /** Tickers to test it on. */
  symbols: string[];
  /** All must be true to buy. */
  buyWhen: IdeaCondition[];
  /** Any one sells. May be empty if a stop handles selling. */
  sellWhen: IdeaCondition[];
  stopLossPercent: number | null;
  trailingStopPercent: number | null;
  takeProfitPercent: number | null;
  maxDaysHeld: number | null;
  /** The model's plain-English summary of the idea. */
  summary: string;
  /** Where the model had to guess or simplify what was asked. */
  assumptions: string[];
  /**
   * Set when the heart of the hunch can't be written as price rules (news,
   * earnings, someone's opinion): why, in plain words. Nothing is tested then.
   */
  cannotTest: string | null;
}

/** What the model's rule vocabulary means, for the prompt and for the UI. */
export const IDEA_CONDITION_HELP: Record<IdeaConditionKind, string> = {
  priceAboveAverage: "the close is above its N-day average (days)",
  priceBelowAverage: "the close is below its N-day average (days)",
  priceCrossesAboveAverage: "the close crosses from below to above its N-day average (days)",
  priceCrossesBelowAverage: "the close crosses from above to below its N-day average (days)",
  averageCrossesAbove:
    "the fastDays-day average crosses above the slowDays-day average (a 'golden cross' is 50 over 200)",
  averageCrossesBelow:
    "the fastDays-day average crosses below the slowDays-day average (a 'death cross' is 50 under 200)",
  rsiBelow: "14-day RSI is below level (30 or under means recent days were mostly down)",
  rsiAbove: "14-day RSI is above level (70 or over means recent days were mostly up)",
  newHigh: "the close is higher than every close of the previous N days (days)",
  newLow: "the close is lower than every close of the previous N days (days)",
  droppedPercent: "the close is at least percent% lower than it was days trading days ago",
  rosePercent: "the close is at least percent% higher than it was days trading days ago",
  macdCrossesAbove: "the MACD line crosses above its signal line (momentum turning up)",
  macdCrossesBelow: "the MACD line crosses below its signal line (momentum turning down)",
  belowLowerBand:
    "the close is below the lower Bollinger band (unusually low for the last 20 days)",
  aboveUpperBand:
    "the close is above the upper Bollinger band (unusually high for the last 20 days)",
};

// ---------- Checking the answer ----------

const NUMBER_RE =
  /([-+−]?\$?\d[\d,]*(?:\.\d+)?)(\s*%)?(?:\s*(thousand|million|billion|trillion|[kKmMbB](?![a-zA-Z])))?/g;

const SCALE: Record<string, number> = {
  k: 1e3,
  thousand: 1e3,
  m: 1e6,
  million: 1e6,
  b: 1e9,
  billion: 1e9,
  trillion: 1e12,
};

function parseNum(s: string): number {
  return Number(s.replace(/[$,+\s]/g, "").replace("−", "-"));
}

/** "$2.1 million" -> 2,100,000; "$563K" -> 563,000. */
const scaleOf = (suffix: string | undefined) => (suffix ? (SCALE[suffix.toLowerCase()] ?? 1) : 1);

/** Every number in a fact value, as written and (for percents) as a fraction too. */
function factNumbers(facts: readonly Fact[]): number[] {
  const out: number[] = [];
  for (const f of facts) {
    for (const m of f.value.matchAll(NUMBER_RE)) {
      const v = parseNum(m[1]!) * (m[2] ? 1 : scaleOf(m[3]));
      if (Number.isFinite(v)) out.push(Math.abs(v));
    }
    for (const m of f.label.matchAll(NUMBER_RE)) {
      const v = parseNum(m[1]!) * (m[2] ? 1 : scaleOf(m[3]));
      if (Number.isFinite(v)) out.push(Math.abs(v));
    }
  }
  return out;
}

/**
 * Numbers in the answer that don't match any fact (or the question), allowing
 * for rounding. Small whole numbers ("3 reasons", "50-day"), years and dates are
 * skipped. Used to warn when a model makes a number up.
 */
export function unsupportedNumbers(
  answer: string,
  facts: readonly Fact[],
  alsoAllowed = "",
): string[] {
  const known = factNumbers(facts);
  for (const m of alsoAllowed.matchAll(NUMBER_RE))
    known.push(Math.abs(parseNum(m[1]!) * (m[2] ? 1 : scaleOf(m[3]))));
  // Dates like 2024-03-05, fact ids like F12 and names like "S&P 500" aren't amounts.
  const text = answer
    .replace(/\d{4}-\d{2}-\d{2}/g, " ")
    .replace(/\[?F\d+\]?/g, " ")
    .replace(/S&P\s*\d+|Russell\s*\d+|Nasdaq[- ]100|Dow\s*30|401\s*\(?k\)?/gi, " ");
  const out: string[] = [];
  for (const m of text.matchAll(NUMBER_RE)) {
    const raw = m[0].trim();
    const isPct = !!m[2];
    const scale = isPct ? 1 : scaleOf(m[3]);
    const v = Math.abs(parseNum(m[1]!)) * scale;
    if (!Number.isFinite(v)) continue;
    const isMoney = m[1]!.includes("$") || scale > 1;
    if (!isPct && !isMoney && Number.isInteger(v) && v <= 400) continue; // counts, day lengths
    if (!isPct && !isMoney && v >= 1900 && v <= 2100 && Number.isInteger(v)) continue; // years
    const decimals = (m[1]!.split(".")[1] ?? "").length;
    // "$2.1 million" is rounded to a tenth of a million.
    const tol = Math.max(0.5 * 10 ** -decimals * scale, v * 0.01) + 1e-9;
    if (known.some((k) => Math.abs(k - v) <= tol)) continue;
    if (!out.includes(raw)) out.push(raw);
  }
  return out;
}

/** The chart ids an answer places with [chart D3], in order. */
export function placedCharts(answer: string): string[] {
  const out: string[] = [];
  for (const m of answer.matchAll(/\[chart:?\s*(D\d+)\]/gi)) {
    const id = m[1]!.toUpperCase();
    if (!out.includes(id)) out.push(id);
  }
  return out;
}

/** The fact ids an answer cites, in order of first use. */
export function citedFacts(answer: string): string[] {
  const out: string[] = [];
  for (const m of answer.matchAll(/F(\d+)/g)) {
    const id = `F${m[1]}`;
    if (!out.includes(id)) out.push(id);
  }
  return out;
}

/** One entry of an answer's sources line: where the cited facts can be seen. */
export interface SourceLink {
  label: string;
  /** A page in the app, or an outside article; missing when the fact has no page. */
  href?: string;
  external?: boolean;
}

/**
 * The sources behind the cited facts, in citation order: one per page or
 * article (an outside article is named by its site), and plain names for
 * facts with no page.
 */
export function sourceLinks(
  facts: readonly Fact[],
  cited: readonly string[],
  max = 8,
): SourceLink[] {
  const byId = new Map(facts.map((f) => [f.id, f]));
  const out: SourceLink[] = [];
  const seen = new Set<string>();
  for (const id of cited) {
    const f = byId.get(id);
    if (!f || (!f.source && !f.href)) continue;
    const external = !!f.href && /^https?:\/\//.test(f.href);
    let label = f.source ?? "Source";
    if (external) {
      const host = /^https?:\/\/([^/?#:]+)/.exec(f.href!)?.[1];
      if (!host) continue;
      label = `${label}: ${host.replace(/^www\./, "")}`;
    }
    const key = f.href ?? `name:${label}`;
    if (seen.has(key)) continue;
    // A plain name is dropped when the same source already has a page listed.
    if (!f.href && out.some((o) => o.label === label)) continue;
    seen.add(key);
    out.push({ label, ...(f.href ? { href: f.href } : {}), ...(external ? { external } : {}) });
    if (out.length >= max) break;
  }
  // Number repeated names ("Backtests", "Backtests 2") so each link reads apart.
  const counts = new Map<string, number>();
  return out.map((o) => {
    const n = (counts.get(o.label) ?? 0) + 1;
    counts.set(o.label, n);
    return n > 1 ? { ...o, label: `${o.label} ${n}` } : o;
  });
}

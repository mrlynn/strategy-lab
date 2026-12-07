/**
 * Stock research: the ticker directory, per-stock numbers, and the screener's
 * ready-made filters. Screens describe what matched; they never say what to buy.
 */
import { SP500_AS_OF, SP500_ROWS } from "./sp500";

/** One row of the ticker directory, for the search box. */
export interface SymbolInfo {
  symbol: string;
  name: string;
  exchange?: string;
  /** Set for S&P 500 members. */
  sector?: string;
}

/** Facts about an S&P 500 member from the bundled list. */
export interface Sp500Member {
  symbol: string;
  name: string;
  sector: string;
  industry: string;
  headquarters: string;
  /** YYYY-MM-DD it joined the index, when known. */
  added: string;
  founded: string;
}

export { SP500_AS_OF };

let sp500Map: Map<string, Sp500Member> | undefined;

function sp500(): Map<string, Sp500Member> {
  sp500Map ??= new Map(
    SP500_ROWS.map(([symbol, name, sector, industry, headquarters, added, founded]) => [
      symbol,
      { symbol, name, sector, industry, headquarters, added, founded },
    ]),
  );
  return sp500Map;
}

export function sp500Members(): Sp500Member[] {
  return [...sp500().values()];
}

export function sp500Member(symbol: string): Sp500Member | undefined {
  return sp500().get(symbol.toUpperCase());
}

export const SP500_SECTORS: readonly string[] = [...new Set(SP500_ROWS.map((r) => r[2]))].sort();

/** Numbers worked out from a stock's daily prices. Percentages are fractions (0.1 = 10%). */
export interface StockStats {
  symbol: string;
  /** Last stored trading day. */
  asOf: string;
  firstDate: string;
  bars: number;
  /** Last close as quoted that day (not adjusted). */
  lastClose: number;
  /** Price change over each period, dividends counted as reinvested. Null without enough history. */
  change: {
    m1: number | null;
    m3: number | null;
    m6: number | null;
    y1: number | null;
    y3: number | null;
    y5: number | null;
  };
  /** Yearly growth rate over the last five years. */
  cagr5y: number | null;
  /** The S&P 500 fund (SPY) over the same past year, and the difference. */
  spy1y: number | null;
  vsSpy1y: number | null;
  /** Highest and lowest close over the past year (adjusted). */
  high52: number;
  low52: number;
  high52Date: string;
  /** How far the price is below that high: -0.1 means 10% below. */
  fromHigh52: number;
  /** How far the price is above the year's low. */
  aboveLow52: number;
  sma50: number | null;
  sma200: number | null;
  above200: boolean | null;
  /** The 50-day average is above the 200-day average. */
  sma50Above200: boolean | null;
  /** The 200-day average is higher than a month ago. */
  sma200Rising: boolean | null;
  /** Yearly volatility: how much the price usually swings, from a year of daily moves. */
  volatility1y: number | null;
  /** Worst fall from a high over the past year, and over all stored history. */
  maxDrawdown1y: number | null;
  maxDrawdownAll: number;
  /** How much it tends to move when the S&P 500 moves 1%. */
  beta1y: number | null;
  /** 0 to 1: how closely the past year's prices follow a straight line (1 = very steady). */
  steadiness1y: number | null;
  rsi14: number | null;
  /** Average dollars traded a day over the past three months. */
  dollarVolume3m: number | null;
  computedAt?: Date;
}

export type TrendLabel = "up" | "down" | "mixed" | "unknown";

/** Up: above a rising 200-day average. Down: below a falling one. Anything else is mixed. */
export function trendLabel(s: Pick<StockStats, "above200" | "sma200Rising">): TrendLabel {
  if (s.above200 == null || s.sma200Rising == null) return "unknown";
  if (s.above200 && s.sma200Rising) return "up";
  if (!s.above200 && !s.sma200Rising) return "down";
  return "mixed";
}

export const TREND_TEXT: Record<TrendLabel, { label: string; explain: string }> = {
  up: {
    label: "Uptrend",
    explain: "The price is above its 200-day average, and that average is rising.",
  },
  down: {
    label: "Downtrend",
    explain: "The price is below its 200-day average, and that average is falling.",
  },
  mixed: {
    label: "Mixed",
    explain: "The price and its 200-day average point different ways, so there's no clear trend.",
  },
  unknown: { label: "Too new", explain: "Less than about a year of prices stored." },
};

export type CalmLabel = "calm" | "average" | "bumpy" | "wild";

/** Rough bands for a single stock's yearly volatility. SPY itself is usually 12 to 20%. */
export function calmLabel(volatility: number | null): CalmLabel | null {
  if (volatility == null) return null;
  if (volatility < 0.22) return "calm";
  if (volatility < 0.35) return "average";
  if (volatility < 0.5) return "bumpy";
  return "wild";
}

export const CALM_TEXT: Record<CalmLabel, string> = {
  calm: "Calm",
  average: "Average",
  bumpy: "Bumpy",
  wild: "Wild",
};

export interface ScreenPreset {
  id: string;
  name: string;
  /** One line under the name. */
  tagline: string;
  /** What the filter checks, in plain words. */
  rule: string;
  /** The catch: why matching isn't a reason to buy. */
  caution: string;
  test: (s: StockStats) => boolean;
  /** Default ordering, best match first. */
  sort: { key: ScreenSortKey; dir: "asc" | "desc" };
}

export type ScreenSortKey =
  "symbol" | "y1" | "vsSpy1y" | "fromHigh52" | "volatility1y" | "steadiness1y" | "m3";

const between = (v: number | null, lo: number, hi: number) => v != null && v >= lo && v <= hi;

export const SCREEN_PRESETS: readonly ScreenPreset[] = [
  {
    id: "steady",
    name: "Steady climbers",
    tagline: "Went up over the past year without wild swings.",
    rule: "Up over the past year, price above its 200-day average, 50-day average above the 200-day, a fairly straight path (steadiness 0.6 or more) and volatility under 40%.",
    caution:
      "A smooth past year says nothing certain about next year. Steady stocks can turn on one bad earnings report.",
    test: (s) =>
      (s.change.y1 ?? 0) > 0 &&
      s.above200 === true &&
      s.sma50Above200 === true &&
      (s.steadiness1y ?? 0) >= 0.6 &&
      (s.volatility1y ?? 1) < 0.4,
    sort: { key: "steadiness1y", dir: "desc" },
  },
  {
    id: "near-high",
    name: "Near a 1-year high",
    tagline: "Trading within 3% of their highest close of the past year.",
    rule: "Last close is no more than 3% below the highest close of the past 252 trading days.",
    caution:
      "Stocks at highs have often kept going (that's momentum), but they also have the furthest to fall if the mood changes.",
    test: (s) => s.fromHigh52 >= -0.03,
    sort: { key: "fromHigh52", dir: "desc" },
  },
  {
    id: "dip",
    name: "Dip in an uptrend",
    tagline: "Long-term trend still rising, but 10 to 25% off the recent high.",
    rule: "Up over the past year and the 200-day average is rising, yet the price is 10% to 25% below its 1-year high.",
    caution:
      "A dip can be the start of a real decline. The long-term trend only tells you what has happened so far.",
    test: (s) =>
      (s.change.y1 ?? 0) > 0 && s.sma200Rising === true && between(s.fromHigh52, -0.25, -0.1),
    sort: { key: "fromHigh52", dir: "asc" },
  },
  {
    id: "calm",
    name: "Calm movers",
    tagline: "The smallest day-to-day swings.",
    rule: "Volatility over the past year below 22% (the whole S&P 500 is usually 12 to 20%).",
    caution: "Calm is about the ride, not the result: a calm stock can still drift down for years.",
    test: (s) => s.volatility1y != null && s.volatility1y < 0.22,
    sort: { key: "volatility1y", dir: "asc" },
  },
  {
    id: "beat-market",
    name: "Beat the S&P 500 last year",
    tagline: "Did better than the S&P 500 fund (SPY) over the past year.",
    rule: "1-year change, dividends included, higher than SPY's over the same days.",
    caution:
      "About half of all stocks beat the index in any year. Last year's winners are often not next year's.",
    test: (s) => s.vsSpy1y != null && s.vsSpy1y > 0,
    sort: { key: "vsSpy1y", dir: "desc" },
  },
  {
    id: "big-drop",
    name: "Big drops",
    tagline: "35% or more below their 1-year high.",
    rule: "Last close at least 35% below the highest close of the past year.",
    caution:
      "Big drops usually have a reason: bad news, debt, a shrinking business. Cheaper isn't the same as a bargain.",
    test: (s) => s.fromHigh52 <= -0.35,
    sort: { key: "fromHigh52", dir: "asc" },
  },
  {
    id: "all",
    name: "Everything",
    tagline: "Every company the screener knows, no filter.",
    rule: "No filter. Sort and pick a sector to explore.",
    caution: "This is just the list.",
    test: () => true,
    sort: { key: "symbol", dir: "asc" },
  },
];

export function screenPreset(id: string | undefined): ScreenPreset {
  return SCREEN_PRESETS.find((p) => p.id === id) ?? SCREEN_PRESETS[0]!;
}

/** Sort value for a stats row; nulls always go last. */
export function screenSortValue(s: StockStats, key: ScreenSortKey): number | string | null {
  switch (key) {
    case "symbol":
      return s.symbol;
    case "y1":
      return s.change.y1;
    case "m3":
      return s.change.m3;
    default:
      return s[key];
  }
}

export function sortStats(
  rows: readonly StockStats[],
  key: ScreenSortKey,
  dir: "asc" | "desc",
): StockStats[] {
  const sign = dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const va = screenSortValue(a, key);
    const vb = screenSortValue(b, key);
    if (va == null && vb == null) return a.symbol.localeCompare(b.symbol);
    if (va == null) return 1;
    if (vb == null) return -1;
    if (typeof va === "string" || typeof vb === "string")
      return sign * String(va).localeCompare(String(vb));
    return sign * (va - vb) || a.symbol.localeCompare(b.symbol);
  });
}

/** Screener setup state, kept in app_state under _id "screener". */
export interface ScreenerState {
  /** Set once the person asks for the screener; the nightly refresh then keeps it current. */
  enabledAt?: Date;
  /** When the last stats pass finished, and the trading day it covered. */
  computedAt?: Date;
  asOf?: string;
  count?: number;
}

export const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Orders search candidates: exact ticker, then tickers starting with the text,
 * then names with a word starting with it. S&P 500 members and shorter tickers
 * come first within each group, so "apple" finds AAPL before obscure funds.
 */
export function rankSymbols(query: string, rows: readonly SymbolInfo[], limit = 10): SymbolInfo[] {
  const q = query.trim().replace(/^\$/, "");
  if (!q) return [];
  const upper = q.toUpperCase().replace("/", ".");
  const word = new RegExp(`(^|[^a-z0-9])${escapeRegex(q.toLowerCase())}`);
  const scored: { row: SymbolInfo; score: number }[] = [];
  for (const row of rows) {
    let score: number;
    if (row.symbol === upper) score = 0;
    else if (row.symbol.startsWith(upper)) score = 1;
    else if (word.test(row.name.toLowerCase())) score = 2;
    else continue;
    scored.push({ row, score });
  }
  scored.sort(
    (a, b) =>
      a.score - b.score ||
      Number(!a.row.sector) - Number(!b.row.sector) ||
      a.row.symbol.length - b.row.symbol.length ||
      a.row.symbol.localeCompare(b.row.symbol),
  );
  return scored.slice(0, limit).map((s) => s.row);
}

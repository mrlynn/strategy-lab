import { TRADING_DAYS_PER_YEAR } from "./metrics";

/**
 * "How long to reach my goal?" from real price history.
 *
 * For every possible starting day in the past, put `start` dollars in at that
 * day's close, add `monthly` dollars every 21 trading days, and watch for the
 * first close where the balance reaches `target`. Then count, for each number
 * of years N, what share of the starting days had reached the goal by year N.
 * Only starting days with a full N years of prices after them count for year
 * N, so recent starts that simply haven't had time yet don't drag it down.
 *
 * Prices in are adjusted closes (dividends reinvested). No costs, no taxes.
 */

export interface GoalInput {
  /** Dollars you have now. */
  start: number;
  /** Dollars you want to reach. */
  target: number;
  /** Dollars added every month (0 for none). */
  monthly: number;
}

export interface GoalYear {
  years: number;
  /** Starting days with a full `years` of prices after them. */
  starts: number;
  /** How many of those had reached the goal by then. */
  reached: number;
  /** reached / starts, or null when there were no starts to count. */
  share: number | null;
}

export interface GoalHistory {
  firstDate: string;
  lastDate: string;
  /** Starting days simulated (one every `step` trading days). */
  startsTested: number;
  byYear: GoalYear[];
  /** Fewest whole years by which at least half of past starts had reached the goal. */
  typicalYears: number | null;
  /** Fewest whole years by which at least 9 in 10 past starts had reached it. */
  slowYears: number | null;
  /** Fastest any start got there, in years. */
  fastestYears: number | null;
  /** Worst fall from a high in the price itself, as a negative fraction. */
  worstDrop: number;
  /** Worst return over any 12-month stretch (252 trading days), negative when it lost. */
  worstYear: number | null;
  /** Best return over any 12-month stretch. */
  bestYear: number | null;
  /** Average yearly growth over the whole history. */
  cagr: number | null;
  /** Years of prices behind all this. */
  historyYears: number;
}

const MONTH = 21;

/**
 * The goal simulated from every past starting day. `closes` must line up with
 * `dates` and be positive; use `blendCloses` for a mix of two funds.
 */
export function goalHistory(
  dates: readonly string[],
  closes: readonly number[],
  input: GoalInput,
  opts: { maxYears?: number; step?: number } = {},
): GoalHistory | null {
  const n = Math.min(dates.length, closes.length);
  if (n < MONTH * 3) return null;
  const maxYears = opts.maxYears ?? 10;
  const step = Math.max(1, opts.step ?? 5);
  const Y = TRADING_DAYS_PER_YEAR;

  // Days from each start until the goal was reached (null if never, within the data).
  const hits: { start: number; days: number | null }[] = [];
  for (let i = 0; i < n - 1; i += step) {
    let units = input.start / closes[i]!;
    let days: number | null = input.start >= input.target ? 0 : null;
    for (let j = i + 1; days == null && j < n; j++) {
      if (input.monthly > 0 && (j - i) % MONTH === 0) units += input.monthly / closes[j]!;
      if (units * closes[j]! >= input.target) days = j - i;
    }
    hits.push({ start: i, days });
  }

  const byYear: GoalYear[] = [];
  for (let years = 1; years <= maxYears; years++) {
    const window = years * Y;
    let starts = 0;
    let reached = 0;
    for (const h of hits) {
      if (h.start + window > n - 1) continue;
      starts++;
      if (h.days != null && h.days <= window) reached++;
    }
    byYear.push({ years, starts, reached, share: starts ? reached / starts : null });
  }
  const firstAt = (min: number) =>
    byYear.find((y) => y.share != null && y.starts >= 5 && y.share >= min)?.years ?? null;

  const reachedDays = hits.map((h) => h.days).filter((d): d is number => d != null);

  let peak = closes[0]!;
  let worstDrop = 0;
  for (let i = 0; i < n; i++) {
    if (closes[i]! > peak) peak = closes[i]!;
    worstDrop = Math.min(worstDrop, closes[i]! / peak - 1);
  }
  let worstYear: number | null = null;
  let bestYear: number | null = null;
  for (let i = 0; i + Y < n; i++) {
    const r = closes[i + Y]! / closes[i]! - 1;
    if (worstYear == null || r < worstYear) worstYear = r;
    if (bestYear == null || r > bestYear) bestYear = r;
  }
  const historyYears = (n - 1) / Y;
  const cagr = historyYears > 0 ? (closes[n - 1]! / closes[0]!) ** (1 / historyYears) - 1 : null;

  return {
    firstDate: dates[0]!,
    lastDate: dates[n - 1]!,
    startsTested: hits.length,
    byYear,
    typicalYears: firstAt(0.5),
    slowYears: firstAt(0.9),
    fastestYears: reachedDays.length ? Math.min(...reachedDays) / Y : null,
    worstDrop,
    worstYear,
    bestYear,
    cagr,
    historyYears,
  };
}

/**
 * Years to reach the goal at a steady yearly rate, compounding monthly, with
 * the monthly add. Null if it never gets there within 100 years.
 */
export function yearsAtRate(input: GoalInput, yearlyRate: number): number | null {
  if (input.start >= input.target) return 0;
  const m = (1 + yearlyRate) ** (1 / 12) - 1;
  let bal = input.start;
  for (let month = 1; month <= 1200; month++) {
    bal = bal * (1 + m) + input.monthly;
    if (bal >= input.target) return month / 12;
  }
  return null;
}

/** The yearly rate needed to reach the goal in `years`, by bisection. */
export function rateNeeded(input: GoalInput, years: number): number | null {
  if (input.start >= input.target) return 0;
  let lo = -0.5;
  let hi = 5;
  const reaches = (r: number) => {
    const y = yearsAtRate(input, r);
    return y != null && y <= years;
  };
  if (!reaches(hi)) return null;
  if (reaches(lo)) return lo;
  for (let k = 0; k < 60; k++) {
    const mid = (lo + hi) / 2;
    if (reaches(mid)) hi = mid;
    else lo = mid;
  }
  return hi;
}

/**
 * A mix of two funds kept at fixed weights (rebalanced daily, a fair stand-in
 * for rebalancing now and then), on the dates both have prices.
 */
export function blendCloses(
  a: { dates: readonly string[]; closes: readonly number[] },
  b: { dates: readonly string[]; closes: readonly number[] },
  weightA: number,
): { dates: string[]; closes: number[] } {
  const bBy = new Map(b.dates.map((d, i) => [d, b.closes[i]!]));
  const dates: string[] = [];
  const closes: number[] = [];
  let prevA: number | null = null;
  let prevB: number | null = null;
  let value = 100;
  for (let i = 0; i < a.dates.length; i++) {
    const d = a.dates[i]!;
    const cb = bBy.get(d);
    if (cb == null) continue;
    const ca = a.closes[i]!;
    if (prevA != null && prevB != null) {
      value *= 1 + weightA * (ca / prevA - 1) + (1 - weightA) * (cb / prevB - 1);
    }
    prevA = ca;
    prevB = cb;
    dates.push(d);
    closes.push(value);
  }
  return { dates, closes };
}

/**
 * A mix of any number of funds or stocks at fixed weights, on the dates every
 * one of them has a price. The mix is set back to its weights every
 * `rebalanceEvery` trading days (252 = once a year, what most people would
 * actually do); in between each part drifts with its own price. Weights are
 * scaled to add up to 1. Returns an index that starts at 100.
 */
export function blendMany(
  parts: readonly { dates: readonly string[]; closes: readonly number[]; weight: number }[],
  opts: { rebalanceEvery?: number } = {},
): { dates: string[]; closes: number[] } {
  const used = parts.filter((p) => p.weight > 0 && p.dates.length > 0);
  if (!used.length) return { dates: [], closes: [] };
  const total = used.reduce((s, p) => s + p.weight, 0);
  const weights = used.map((p) => p.weight / total);
  const maps = used.map((p) => new Map(p.dates.map((d, i) => [d, p.closes[i]!])));
  // Walk the first part's dates, keeping only days every part has.
  const base = used[0]!;
  const every = Math.max(1, Math.round(opts.rebalanceEvery ?? 1));
  const dates: string[] = [];
  const closes: number[] = [];
  let units: number[] | null = null;
  let sinceRebalance = 0;
  for (const d of base.dates) {
    const prices = maps.map((m) => m.get(d));
    if (prices.some((c) => c == null || !(c > 0))) continue;
    const px = prices as number[];
    let value: number;
    if (units == null) {
      value = 100;
      units = px.map((c, k) => (value * weights[k]!) / c);
      sinceRebalance = 0;
    } else {
      value = units.reduce((s, u, k) => s + u * px[k]!, 0);
      sinceRebalance++;
      if (sinceRebalance >= every) {
        units = px.map((c, k) => (value * weights[k]!) / c);
        sinceRebalance = 0;
      }
    }
    dates.push(d);
    closes.push(value);
  }
  return { dates, closes };
}

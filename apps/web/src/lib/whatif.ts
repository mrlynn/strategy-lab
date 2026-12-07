/**
 * Pure "what if" calculations for the research page. Safe in client components.
 *
 * Prices in are total-return closes (adjusted for splits and dividends), one per
 * date, so a dividend counts as reinvested. Dates are "YYYY-MM-DD", sorted.
 */

/** Index of the first date on or after `d`, or -1 if every date is before it. */
export function indexOnOrAfter(dates: readonly string[], d: string): number {
  let lo = 0;
  let hi = dates.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (dates[mid]! < d) lo = mid + 1;
    else hi = mid;
  }
  return lo < dates.length ? lo : -1;
}

/** Index of the last date on or before `d`, or -1 if every date is after it. */
export function indexOnOrBefore(dates: readonly string[], d: string): number {
  const i = indexOnOrAfter(dates, d);
  if (i === -1) return dates.length - 1;
  return dates[i] === d ? i : i - 1;
}

/** Carries the last known value forward over gaps; leading gaps stay null. */
export function fillForward(values: readonly (number | null)[]): (number | null)[] {
  let last: number | null = null;
  return values.map((v) => {
    if (v != null && v > 0) last = v;
    return last;
  });
}

const YEAR_DAYS = 365.25;
const daysBetween = (a: string, b: string) =>
  (Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000;

export interface LumpSumResult {
  startDate: string;
  endDate: string;
  invested: number;
  /** Value of the investment on each day from start to end. */
  values: number[];
  final: number;
  gain: number;
  totalReturn: number;
  /** Per year, or null under about a year (it would exaggerate). */
  cagr: number | null;
  /** The lowest the investment was worth, and when. */
  lowestValue: number;
  lowestDate: string;
  /** Worst fall from a high along the way, as a negative fraction. */
  worstDrop: number;
  worstDropFrom: string;
  worstDropTo: string;
}

/** Everything put in on the first trading day on or after start, held to end. */
export function lumpSum(
  dates: readonly string[],
  closes: readonly (number | null)[],
  start: number,
  end: number,
  amount: number,
): LumpSumResult | null {
  const filled = fillForward(closes);
  let s = start;
  while (s <= end && filled[s] == null) s++;
  if (s >= end) return null;
  const base = filled[s]!;
  const values: number[] = [];
  let peak = amount;
  let peakDate = dates[s]!;
  let worst = 0;
  let worstFrom = dates[s]!;
  let worstTo = dates[s]!;
  let lowest = amount;
  let lowestDate = dates[s]!;
  for (let i = s; i <= end; i++) {
    const v = (amount * filled[i]!) / base;
    values.push(v);
    if (v > peak) {
      peak = v;
      peakDate = dates[i]!;
    }
    if (v / peak - 1 < worst) {
      worst = v / peak - 1;
      worstFrom = peakDate;
      worstTo = dates[i]!;
    }
    if (v < lowest) {
      lowest = v;
      lowestDate = dates[i]!;
    }
  }
  const final = values.at(-1)!;
  const total = final / amount - 1;
  const years = daysBetween(dates[s]!, dates[end]!) / YEAR_DAYS;
  return {
    startDate: dates[s]!,
    endDate: dates[end]!,
    invested: amount,
    values,
    final,
    gain: final - amount,
    totalReturn: total,
    cagr: years >= 0.95 ? (1 + total) ** (1 / years) - 1 : null,
    lowestValue: lowest,
    lowestDate,
    worstDrop: worst,
    worstDropFrom: worstFrom,
    worstDropTo: worstTo,
  };
}

export interface MonthlyResult {
  startDate: string;
  endDate: string;
  /** Number of monthly buys. */
  buys: number;
  perMonth: number;
  /** Money put in so far, and what it was worth, on each day from start to end. */
  investedByDay: number[];
  valueByDay: number[];
  totalIn: number;
  final: number;
  gain: number;
  /** Gain as a share of all the money put in. */
  gainPct: number;
}

/**
 * Buys `amount` worth on the first trading day of every month, starting on the
 * first trading day on or after start. Fractional shares, no costs.
 */
export function monthlyInvesting(
  dates: readonly string[],
  closes: readonly (number | null)[],
  start: number,
  end: number,
  amount: number,
): MonthlyResult | null {
  const filled = fillForward(closes);
  let s = start;
  while (s <= end && filled[s] == null) s++;
  if (s >= end) return null;
  let units = 0;
  let totalIn = 0;
  let buys = 0;
  let lastMonth = "";
  const investedByDay: number[] = [];
  const valueByDay: number[] = [];
  for (let i = s; i <= end; i++) {
    const month = dates[i]!.slice(0, 7);
    const p = filled[i]!;
    if (month !== lastMonth) {
      units += amount / p;
      totalIn += amount;
      buys++;
      lastMonth = month;
    }
    investedByDay.push(totalIn);
    valueByDay.push(units * p);
  }
  const final = valueByDay.at(-1)!;
  return {
    startDate: dates[s]!,
    endDate: dates[end]!,
    buys,
    perMonth: amount,
    investedByDay,
    valueByDay,
    totalIn,
    final,
    gain: final - totalIn,
    gainPct: final / totalIn - 1,
  };
}

export interface DropEpisode {
  peakDate: string;
  troughDate: string;
  /** Negative fraction: -0.3 is a 30% fall. */
  drop: number;
  /** First day back at the old high, or null if it hasn't got back yet. */
  recoveredDate: string | null;
  /** Calendar days from the trough back to the high; null while still under water. */
  daysToRecover: number | null;
}

/** Every fall of at least `threshold` (0.2 = 20%) from a high, and how it ended. */
export function dropEpisodes(
  dates: readonly string[],
  closes: readonly (number | null)[],
  threshold: number,
): DropEpisode[] {
  const filled = fillForward(closes);
  const out: DropEpisode[] = [];
  let peak = -Infinity;
  let peakI = -1;
  let troughI = -1;
  const close = (recoveredI: number | null) => {
    const drop = filled[troughI]! / peak - 1;
    if (drop <= -threshold)
      out.push({
        peakDate: dates[peakI]!,
        troughDate: dates[troughI]!,
        drop,
        recoveredDate: recoveredI == null ? null : dates[recoveredI]!,
        daysToRecover:
          recoveredI == null ? null : Math.round(daysBetween(dates[troughI]!, dates[recoveredI]!)),
      });
  };
  for (let i = 0; i < dates.length; i++) {
    const v = filled[i];
    if (v == null) continue;
    if (v >= peak) {
      if (troughI > peakI) close(i);
      peak = v;
      peakI = i;
      troughI = i;
    } else if (v < filled[troughI]!) {
      troughI = i;
    }
  }
  if (troughI > peakI) close(null);
  return out;
}

/** Change from index i to j, null when either end has no price. */
export function changeBetween(
  closes: readonly (number | null)[],
  i: number,
  j: number,
): number | null {
  const a = closes[i];
  const b = closes[j];
  return a != null && b != null && a > 0 ? b / a - 1 : null;
}

/** Worst fall from a high between i and j (inclusive). Zero or negative. */
export function worstDropBetween(closes: readonly (number | null)[], i: number, j: number): number {
  let peak = -Infinity;
  let worst = 0;
  for (let k = i; k <= j; k++) {
    const v = closes[k];
    if (v == null) continue;
    if (v > peak) peak = v;
    worst = Math.min(worst, v / peak - 1);
  }
  return worst;
}

/** First date after `from` on which the close is back at or above the close on `from`. */
export function backToLevel(
  dates: readonly string[],
  closes: readonly (number | null)[],
  from: number,
  after: number,
): string | null {
  const level = closes[from];
  if (level == null) return null;
  for (let k = after; k < dates.length; k++) {
    const v = closes[k];
    if (v != null && v >= level) return dates[k]!;
  }
  return null;
}

/**
 * Beta against the market over the last `days` trading days: the slope of the
 * stock's daily moves against the market's. Needs both on consecutive days.
 */
export function betaLast(
  closes: readonly (number | null)[],
  market: readonly (number | null)[],
  days = 252,
): number | null {
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = Math.max(1, closes.length - days); i < closes.length; i++) {
    const a0 = closes[i - 1];
    const a1 = closes[i];
    const m0 = market[i - 1];
    const m1 = market[i];
    if (a0 == null || a1 == null || m0 == null || m1 == null) continue;
    ys.push(a1 / a0 - 1);
    xs.push(m1 / m0 - 1);
  }
  if (xs.length < 60) return null;
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = ys.reduce((a, b) => a + b, 0) / ys.length;
  let cov = 0;
  let varX = 0;
  for (let k = 0; k < xs.length; k++) {
    cov += (xs[k]! - mx) * (ys[k]! - my);
    varX += (xs[k]! - mx) ** 2;
  }
  return varX === 0 ? null : cov / varX;
}

/** Gain needed to get back to even after a fall: -0.5 needs +100%. */
export const gainToRecover = (drop: number) => (drop <= -1 ? Infinity : 1 / (1 + drop) - 1);

/** Market stretches worth replaying, dated by the S&P 500's high and low closes. */
export const HISTORIC_PERIODS: {
  id: string;
  name: string;
  start: string;
  end: string;
  kind: "drop" | "rise";
  what: string;
}[] = [
  {
    id: "2018q4",
    name: "Late-2018 sell-off",
    start: "2018-09-20",
    end: "2018-12-24",
    kind: "drop",
    what: "Worries about rising interest rates and a US–China trade war. The S&P 500 fell about 20% in three months, then recovered by April 2019.",
  },
  {
    id: "covid",
    name: "COVID crash",
    start: "2020-02-19",
    end: "2020-03-23",
    kind: "drop",
    what: "The fastest fall of its size in history: the S&P 500 lost about a third in 23 trading days as the world shut down.",
  },
  {
    id: "covid-rebound",
    name: "COVID rebound",
    start: "2020-03-23",
    end: "2020-12-31",
    kind: "rise",
    what: "Interest-rate cuts and government support sent the market back to new highs by August 2020. Tech and stay-at-home stocks led.",
  },
  {
    id: "2022",
    name: "2022 bear market",
    start: "2022-01-03",
    end: "2022-10-12",
    kind: "drop",
    what: "High inflation and the fastest interest-rate rises in decades. The S&P 500 fell about 25%; growth and tech stocks fell much more.",
  },
  {
    id: "2023",
    name: "2023 recovery",
    start: "2022-10-12",
    end: "2023-12-29",
    kind: "rise",
    what: "Inflation cooled and excitement about AI lifted big tech. The S&P 500 gained about 35% from its 2022 low.",
  },
  {
    id: "2025",
    name: "Spring 2025 tariff scare",
    start: "2025-02-19",
    end: "2025-04-08",
    kind: "drop",
    what: "Sweeping new US import tariffs. The S&P 500 fell about 19%, then bounced back quickly when many tariffs were paused.",
  },
];

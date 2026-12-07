import type { StockStats } from "@strategy-lab/shared";
import { rsi } from "./indicators/rsi";
import { sma } from "./indicators/sma";
import type { AdjustedSeries } from "./types";

/** Trading days in a year, a month, and so on. */
const YEAR = 252;
const MONTH = 21;

const round = (v: number, places = 4) => {
  const f = 10 ** places;
  return Math.round(v * f) / f;
};
const roundOrNull = (v: number | null, places = 4) => (v == null ? null : round(v, places));

/** Change from `n` bars before the last to the last, or null if there isn't that much history. */
function changeOver(c: readonly number[], n: number): number | null {
  const last = c.length - 1;
  if (last - n < 0) return null;
  return c[last]! / c[last - n]! - 1;
}

/** Worst fall from a running high within c[from..]. Zero or negative. */
export function maxDrawdown(c: readonly number[], from = 0): number {
  let peak = -Infinity;
  let worst = 0;
  for (let i = Math.max(0, from); i < c.length; i++) {
    if (c[i]! > peak) peak = c[i]!;
    const dd = c[i]! / peak - 1;
    if (dd < worst) worst = dd;
  }
  return worst;
}

function dailyReturns(c: readonly number[], from: number): number[] {
  const out: number[] = [];
  for (let i = Math.max(1, from); i < c.length; i++) out.push(c[i]! / c[i - 1]! - 1);
  return out;
}

function stdev(xs: readonly number[]): number {
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1));
}

/** R² of a straight line through log prices: 1 means a perfectly steady climb (or fall). */
export function steadiness(c: readonly number[]): number {
  const n = c.length;
  const ys = c.map((v) => Math.log(v));
  const mx = (n - 1) / 2;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (i - mx) * (ys[i]! - my);
    sxx += (i - mx) ** 2;
    syy += (ys[i]! - my) ** 2;
  }
  if (syy === 0 || sxx === 0) return 0;
  return (sxy * sxy) / (sxx * syy);
}

/**
 * Beta: the slope of the stock's daily moves against SPY's on the same days.
 * Uses only days both have prices for.
 */
export function beta(
  dates: readonly string[],
  closes: readonly number[],
  bench: AdjustedSeries,
  from: number,
): number | null {
  const benchIdx = new Map(bench.dates.map((d, i) => [d, i]));
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = Math.max(1, from); i < dates.length; i++) {
    const j = benchIdx.get(dates[i]!);
    const k = benchIdx.get(dates[i - 1]!);
    if (j == null || k == null || j !== k + 1) continue;
    xs.push(bench.adj.c[j]! / bench.adj.c[k]! - 1);
    ys.push(closes[i]! / closes[i - 1]! - 1);
  }
  if (xs.length < 60) return null;
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = ys.reduce((a, b) => a + b, 0) / ys.length;
  let cov = 0;
  let vx = 0;
  for (let i = 0; i < xs.length; i++) {
    cov += (xs[i]! - mx) * (ys[i]! - my);
    vx += (xs[i]! - mx) ** 2;
  }
  return vx === 0 ? null : cov / vx;
}

/**
 * Works out the research and screener numbers for one stock from its adjusted
 * daily prices. `spy` (optional) is the S&P 500 fund, for the comparison and beta.
 * Uses only stored history through the last bar, nothing later.
 */
export function computeStockStats(series: AdjustedSeries, spy?: AdjustedSeries): StockStats | null {
  const c = series.adj.c;
  const n = c.length;
  if (n < 2) return null;
  const last = n - 1;
  const yearFrom = Math.max(0, n - YEAR);
  const hasYear = n >= 200;

  let high = -Infinity;
  let low = Infinity;
  let highDate = series.dates[last]!;
  for (let i = yearFrom; i < n; i++) {
    if (c[i]! >= high) {
      high = c[i]!;
      highDate = series.dates[i]!;
    }
    if (c[i]! < low) low = c[i]!;
  }

  const avg50 = sma(c, 50);
  const avg200 = sma(c, 200);
  const a50 = avg50[last] ?? null;
  const a200 = avg200[last] ?? null;
  const a200Before = last - MONTH >= 0 ? (avg200[last - MONTH] ?? null) : null;

  const y1 = changeOver(c, Math.min(YEAR, last));
  const y1Full = n > YEAR ? y1 : null;
  let spy1y: number | null = null;
  if (spy && y1Full != null) {
    // SPY over exactly the same two dates.
    const from = series.dates[last - YEAR]!;
    const to = series.dates[last]!;
    const iFrom = spy.dates.indexOf(from);
    const iTo = spy.dates.indexOf(to);
    if (iFrom >= 0 && iTo > iFrom) spy1y = spy.adj.c[iTo]! / spy.adj.c[iFrom]! - 1;
  }

  const y5 = changeOver(c, 5 * YEAR);
  const rets = dailyReturns(c, yearFrom);
  const rsiSeries = rsi(c, 14);

  // Dollar volume uses the prices and share counts as they traded.
  let dv: number | null = null;
  const dvFrom = Math.max(0, n - 3 * MONTH);
  if (n - dvFrom >= 20) {
    let sum = 0;
    for (let i = dvFrom; i < n; i++) sum += series.raw.c[i]! * series.raw.v[i]!;
    dv = sum / (n - dvFrom);
  }

  return {
    symbol: series.symbol,
    asOf: series.dates[last]!,
    firstDate: series.dates[0]!,
    bars: n,
    lastClose: round(series.raw.c[last]!, 2),
    change: {
      m1: roundOrNull(changeOver(c, MONTH)),
      m3: roundOrNull(changeOver(c, 3 * MONTH)),
      m6: roundOrNull(changeOver(c, 6 * MONTH)),
      y1: roundOrNull(y1Full),
      y3: roundOrNull(changeOver(c, 3 * YEAR)),
      y5: roundOrNull(y5),
    },
    cagr5y: y5 == null ? null : round((1 + y5) ** (1 / 5) - 1),
    spy1y: roundOrNull(spy1y),
    vsSpy1y: y1Full != null && spy1y != null ? round(y1Full - spy1y) : null,
    high52: round(high, 2),
    low52: round(low, 2),
    high52Date: highDate,
    fromHigh52: round(c[last]! / high - 1),
    aboveLow52: round(c[last]! / low - 1),
    sma50: roundOrNull(a50, 2),
    sma200: roundOrNull(a200, 2),
    above200: a200 == null ? null : c[last]! > a200,
    sma50Above200: a50 == null || a200 == null ? null : a50 > a200,
    sma200Rising: a200 == null || a200Before == null ? null : a200 > a200Before,
    volatility1y: hasYear && rets.length > 20 ? round(stdev(rets) * Math.sqrt(YEAR)) : null,
    maxDrawdown1y: hasYear ? round(maxDrawdown(c, yearFrom)) : null,
    maxDrawdownAll: round(maxDrawdown(c)),
    beta1y: hasYear && spy ? roundOrNull(beta(series.dates, c, spy, yearFrom), 2) : null,
    steadiness1y: hasYear ? round(steadiness(c.slice(yearFrom)), 3) : null,
    rsi14: roundOrNull(rsiSeries[last] ?? null, 1),
    dollarVolume3m: dv == null ? null : Math.round(dv),
  };
}

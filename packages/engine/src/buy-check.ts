import { rsi } from "./indicators/rsi";
import { sma } from "./indicators/sma";
import type { AdjustedSeries } from "./types";

/**
 * "Thinking of buying?" A look at one stock as it stands on its last stored day:
 * where the price sits against its own history, what happened after earlier days
 * that looked like today, and how holding it for a year compared with holding the
 * S&P 500. Everything uses dividend-adjusted closes, so returns count dividends.
 *
 * This describes the past. The matched days are a small, overlapping sample from
 * one stock's history (ours starts in 2016); they are evidence to read, not a forecast.
 */

const YEAR = 252;
const HALF = 126;
const QUARTER = 63;
const MONTH = 21;

/** Spread of a set of returns (fractions). Percentiles use linear interpolation. */
export interface Outcome {
  count: number;
  median: number | null;
  /** Share that ended higher. */
  upShare: number | null;
  /** One in ten did worse than this. */
  p10: number | null;
  /** One in ten did better than this. */
  p90: number | null;
  worst: number | null;
  best: number | null;
}

export interface PriceSituation {
  asOf: string;
  /** Last close as traded. */
  close: number;
  /** Below (negative) its best close of the past year; 0 at a new high. */
  fromHigh1y: number | null;
  high1yDate: string | null;
  /** Above (positive) or below its 200-day average. */
  vs200: number | null;
  /** Share of earlier days that were further below (or less above) the 200-day average than today. */
  vs200Rank: number | null;
  change: { m1: number | null; m3: number | null; y1: number | null };
  /** Share of earlier 3-month stretches that rose less than the latest one. */
  m3Rank: number | null;
  rsi14: number | null;
  /** Yearly volatility over the past year. */
  vol1y: number | null;
  /** The S&P 500 fund's yearly volatility over the same days. */
  spyVol1y: number | null;
  /** Middle-of-the-road daily move (up or down) over the past year. */
  typicalDay: number | null;
  /** Where today's close sits between the 1-year low (0) and high (1). */
  rangePos1y: number | null;
  low1y: number | null;
  high1y: number | null;
}

export interface SimilarDay {
  date: string;
  vs200: number;
  m3Before: number;
  fromHigh: number;
  /** Stock change over the next 3 months, 6 months and year (null when not yet known). */
  m3: number | null;
  m6: number | null;
  y1: number | null;
  /** The S&P 500 fund over the same year. */
  spyY1: number | null;
  /** Lowest close in the following year, against the price that day. */
  worstDipY1: number | null;
}

export interface SimilarDays {
  /** Days that looked like today, closest first. Starts are at least a month apart. */
  days: SimilarDay[];
  after: { m3: Outcome; m6: Outcome; y1: Outcome };
  /** Every day in the history, for comparison. */
  anyDay: { m3: Outcome; m6: Outcome; y1: Outcome };
  /** The S&P 500 fund over the year after each matched day. */
  spyY1: Outcome;
  /** Of matched days with a full year after, the share where the stock beat the S&P 500. */
  beatSpyShare: number | null;
  /** The deepest the price fell below the buy price during the following year. */
  dipY1: Outcome;
  anyDipY1: Outcome;
}

export interface VersusIndex {
  /** Overlapping one-year holding periods compared (one starting each day). */
  windows: number;
  from: string;
  stockY1: Outcome;
  spyY1: Outcome;
  /** Share of those years where the stock did better. */
  beatShare: number | null;
  /** How the two moved together day to day, -1..1, over all shared days. */
  correlation: number | null;
  /** Worst fall from a high over the shared history. */
  stockMaxDrop: number;
  spyMaxDrop: number;
}

export interface BuyCheck {
  symbol: string;
  situation: PriceSituation;
  /** Null when there isn't enough history (about two and a half years). */
  similar: SimilarDays | null;
  /** Null without S&P 500 prices or with under two years of shared history. */
  versus: VersusIndex | null;
  firstDate: string;
  /** Trading days of history. */
  days: number;
}

export function quantile(sorted: readonly number[], q: number): number | null {
  if (!sorted.length) return null;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (pos - lo);
}

export function outcome(values: readonly (number | null)[]): Outcome {
  const xs = values.filter((v): v is number => v != null && Number.isFinite(v));
  const s = [...xs].sort((a, b) => a - b);
  return {
    count: s.length,
    median: quantile(s, 0.5),
    upShare: s.length ? s.filter((v) => v > 0).length / s.length : null,
    p10: quantile(s, 0.1),
    p90: quantile(s, 0.9),
    worst: s.length ? s[0]! : null,
    best: s.length ? s[s.length - 1]! : null,
  };
}

function stdev(xs: readonly number[]): number {
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1));
}

function maxDrop(c: readonly number[]): number {
  let peak = -Infinity;
  let worst = 0;
  for (const v of c) {
    if (v > peak) peak = v;
    worst = Math.min(worst, v / peak - 1);
  }
  return worst;
}

const fwd = (c: readonly number[], i: number, h: number) =>
  i + h < c.length ? c[i + h]! / c[i]! - 1 : null;

function worstDip(c: readonly number[], i: number, h: number): number | null {
  if (i + h >= c.length) return null;
  let lo = c[i]!;
  for (let k = i + 1; k <= i + h; k++) if (c[k]! < lo) lo = c[k]!;
  return lo / c[i]! - 1;
}

/** Share of `xs` strictly below `v`. */
function rankOf(xs: readonly number[], v: number): number | null {
  if (!xs.length) return null;
  return xs.filter((x) => x < v).length / xs.length;
}

/** How many nearest days to keep, and how far apart their dates must be. */
export const SIMILAR_LIMIT = 25;

export function buyCheck(series: AdjustedSeries, spy?: AdjustedSeries): BuyCheck | null {
  const c = series.adj.c;
  const n = c.length;
  if (n < 2) return null;
  const last = n - 1;
  const a200 = sma(c, 200);
  const r = rsi(c, 14);

  // Running one-year high (closes), and the day it was set.
  const high: (number | null)[] = new Array(n).fill(null);
  for (let i = YEAR - 1; i < n; i++) {
    let h = -Infinity;
    for (let k = i - YEAR + 1; k <= i; k++) if (c[k]! > h) h = c[k]!;
    high[i] = h;
  }
  const vs200At = (i: number) => (a200[i] == null ? null : c[i]! / a200[i]! - 1);
  const m3At = (i: number) => (i >= QUARTER ? c[i]! / c[i - QUARTER]! - 1 : null);

  // --- Where the price sits now ------------------------------------------------
  const yearFrom = Math.max(0, n - YEAR);
  const yearCloses = c.slice(yearFrom);
  const hi1 = Math.max(...yearCloses);
  const lo1 = Math.min(...yearCloses);
  const hiIdx = yearFrom + yearCloses.lastIndexOf(hi1);
  const moves: number[] = [];
  for (let i = Math.max(1, yearFrom); i < n; i++) moves.push(c[i]! / c[i - 1]! - 1);
  const spyByDate = spy ? new Map(spy.dates.map((d, i) => [d, spy.adj.c[i]!])) : null;
  let spyVol: number | null = null;
  if (spyByDate) {
    const sm: number[] = [];
    for (let i = Math.max(1, yearFrom); i < n; i++) {
      const a = spyByDate.get(series.dates[i]!);
      const b = spyByDate.get(series.dates[i - 1]!);
      if (a != null && b != null) sm.push(a / b - 1);
    }
    spyVol = sm.length >= 20 ? stdev(sm) * Math.sqrt(YEAR) : null;
  }
  const absMoves = moves.map(Math.abs).sort((a, b) => a - b);
  const vsNow = vs200At(last);
  const m3Now = m3At(last);
  const pastVs = a200.slice(0, last).flatMap((_, i) => {
    const v = vs200At(i);
    return v == null ? [] : [v];
  });
  const pastM3: number[] = [];
  for (let i = QUARTER; i < last; i++) pastM3.push(m3At(i)!);
  const fullYear = n >= YEAR;
  const situation: PriceSituation = {
    asOf: series.dates[last]!,
    close: series.raw.c[last]!,
    fromHigh1y: fullYear ? c[last]! / hi1 - 1 : null,
    high1yDate: fullYear ? series.dates[hiIdx]! : null,
    vs200: vsNow,
    vs200Rank: vsNow == null || pastVs.length < YEAR ? null : rankOf(pastVs, vsNow),
    change: {
      m1: last >= MONTH ? c[last]! / c[last - MONTH]! - 1 : null,
      m3: m3Now,
      y1: last >= YEAR ? c[last]! / c[last - YEAR]! - 1 : null,
    },
    m3Rank: m3Now == null || pastM3.length < YEAR ? null : rankOf(pastM3, m3Now),
    rsi14: r[last] ?? null,
    vol1y: moves.length >= 20 ? stdev(moves) * Math.sqrt(YEAR) : null,
    spyVol1y: spyVol,
    typicalDay: quantile(absMoves, 0.5),
    rangePos1y: fullYear && hi1 > lo1 ? (c[last]! - lo1) / (hi1 - lo1) : null,
    // Shown next to as-traded prices, so convert back with today's factor.
    low1y: fullYear ? lo1 / (series.factor[last] ?? 1) : null,
    high1y: fullYear ? hi1 / (series.factor[last] ?? 1) : null,
  };

  // --- Days that looked like today ---------------------------------------------
  // Three things describe "today": distance from the 200-day average, the last
  // three months' change, and distance from the one-year high. Each is scaled by
  // how much it usually varies for this stock, then the nearest days win.
  let similar: SimilarDays | null = null;
  const fhNow = high[last] != null ? c[last]! / high[last]! - 1 : null;
  if (vsNow != null && m3Now != null && fhNow != null) {
    const cand: { i: number; f: [number, number, number] }[] = [];
    for (let i = YEAR - 1; i + QUARTER < n; i++) {
      const v = vs200At(i);
      const m = m3At(i);
      if (v == null || m == null || high[i] == null) continue;
      cand.push({ i, f: [v, m, c[i]! / high[i]! - 1] });
    }
    if (cand.length >= 150) {
      const sd = [0, 1, 2].map((k) => stdev(cand.map((x) => x.f[k]!)) || 1);
      const now = [vsNow, m3Now, fhNow];
      const ranked = cand
        .map((x) => ({
          i: x.i,
          f: x.f,
          d: Math.hypot(...x.f.map((v, k) => (v - now[k]!) / sd[k]!)),
        }))
        .sort((a, b) => a.d - b.d);
      const picked: typeof ranked = [];
      for (const x of ranked) {
        if (picked.length >= SIMILAR_LIMIT) break;
        if (picked.every((p) => Math.abs(p.i - x.i) >= MONTH)) picked.push(x);
      }
      const spyFwd = (i: number, h: number) => {
        if (!spyByDate || i + h >= n) return null;
        const a = spyByDate.get(series.dates[i]!);
        const b = spyByDate.get(series.dates[i + h]!);
        return a != null && b != null ? b / a - 1 : null;
      };
      const days: SimilarDay[] = picked.map((p) => ({
        date: series.dates[p.i]!,
        vs200: p.f[0],
        m3Before: p.f[1],
        fromHigh: p.f[2],
        m3: fwd(c, p.i, QUARTER),
        m6: fwd(c, p.i, HALF),
        y1: fwd(c, p.i, YEAR),
        spyY1: spyFwd(p.i, YEAR),
        worstDipY1: worstDip(c, p.i, YEAR),
      }));
      const both = days.filter((d) => d.y1 != null && d.spyY1 != null);
      const all = Array.from({ length: n }, (_, i) => i);
      similar = {
        days,
        after: {
          m3: outcome(days.map((d) => d.m3)),
          m6: outcome(days.map((d) => d.m6)),
          y1: outcome(days.map((d) => d.y1)),
        },
        anyDay: {
          m3: outcome(all.map((i) => fwd(c, i, QUARTER))),
          m6: outcome(all.map((i) => fwd(c, i, HALF))),
          y1: outcome(all.map((i) => fwd(c, i, YEAR))),
        },
        spyY1: outcome(days.map((d) => d.spyY1)),
        beatSpyShare: both.length
          ? both.filter((d) => d.y1! > d.spyY1!).length / both.length
          : null,
        dipY1: outcome(days.map((d) => d.worstDipY1)),
        anyDipY1: outcome(all.map((i) => worstDip(c, i, YEAR))),
      };
    }
  }

  // --- One year of holding it vs the S&P 500 -----------------------------------
  let versus: VersusIndex | null = null;
  if (spyByDate) {
    const idx: number[] = [];
    const sc: number[] = [];
    for (let i = 0; i < n; i++) {
      const v = spyByDate.get(series.dates[i]!);
      if (v != null) {
        idx.push(i);
        sc.push(v);
      }
    }
    if (idx.length >= 2 * YEAR) {
      const st = idx.map((i) => c[i]!);
      const sy: number[] = [];
      const ss: number[] = [];
      for (let k = 0; k + YEAR < st.length; k++) {
        sy.push(st[k + YEAR]! / st[k]! - 1);
        ss.push(sc[k + YEAR]! / sc[k]! - 1);
      }
      const ma: number[] = [];
      const mb: number[] = [];
      for (let k = 1; k < st.length; k++) {
        ma.push(st[k]! / st[k - 1]! - 1);
        mb.push(sc[k]! / sc[k - 1]! - 1);
      }
      const mA = ma.reduce((s, v) => s + v, 0) / ma.length;
      const mB = mb.reduce((s, v) => s + v, 0) / mb.length;
      let cov = 0;
      let va = 0;
      let vb = 0;
      for (let k = 0; k < ma.length; k++) {
        cov += (ma[k]! - mA) * (mb[k]! - mB);
        va += (ma[k]! - mA) ** 2;
        vb += (mb[k]! - mB) ** 2;
      }
      versus = {
        windows: sy.length,
        from: series.dates[idx[0]!]!,
        stockY1: outcome(sy),
        spyY1: outcome(ss),
        beatShare: sy.length ? sy.filter((v, k) => v > ss[k]!).length / sy.length : null,
        correlation: va && vb ? cov / Math.sqrt(va * vb) : null,
        stockMaxDrop: maxDrop(st),
        spyMaxDrop: maxDrop(sc),
      };
    }
  }

  return {
    symbol: series.symbol,
    situation,
    similar,
    versus,
    firstDate: series.dates[0]!,
    days: n,
  };
}

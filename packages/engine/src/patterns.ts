import { rsi } from "./indicators/rsi";
import { sma } from "./indicators/sma";
import { macd } from "./indicators/macd";
import type { AdjustedSeries } from "./types";

/**
 * "What happened after this before?" A setup is a common chart situation
 * (RSI under 30, a golden cross, a big drop). For each one, we look back over a
 * stock's stored history, find every time it started, and measure the next one
 * and three months. Starts closer than a month apart count once, so one long
 * slump doesn't count twenty times. These describe the past; they are a sample,
 * often a small one, not a forecast.
 */

export interface ForwardStats {
  count: number;
  /** Median change over the period, as a fraction. */
  median: number | null;
  /** Share of cases that ended higher. */
  upShare: number | null;
  worst: number | null;
  best: number | null;
}

export interface SetupStat {
  id: string;
  name: string;
  /** What it means, in plain English. */
  meaning: string;
  /** True on the last stored day (crosses: within the last 5 trading days). */
  activeNow: boolean;
  /** Last date it started, if ever. */
  lastStart: string | null;
  m1: ForwardStats;
  m3: ForwardStats;
}

export interface SetupReport {
  symbol: string;
  asOf: string;
  /** Any day in the history, for comparison: how the next month usually went. */
  baseline: { m1: ForwardStats; m3: ForwardStats };
  setups: SetupStat[];
  /** Up (positive) or down (negative) closes in a row up to the last day. */
  streak: number;
}

const MONTH = 21;
const QUARTER = 63;

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

function forward(c: readonly number[], starts: readonly number[], h: number): ForwardStats {
  const rets = starts.filter((i) => i + h < c.length).map((i) => c[i + h]! / c[i]! - 1);
  return {
    count: rets.length,
    median: median(rets),
    upShare: rets.length ? rets.filter((r) => r > 0).length / rets.length : null,
    worst: rets.length ? Math.min(...rets) : null,
    best: rets.length ? Math.max(...rets) : null,
  };
}

/** Days where `cond` turns true, at least `gap` days after the previous counted start. */
function starts(n: number, cond: (i: number) => boolean, gap = MONTH): number[] {
  const out: number[] = [];
  let prev = false;
  let lastStart = -Infinity;
  for (let i = 1; i < n; i++) {
    const now = cond(i);
    if (now && !prev && i - lastStart >= gap) {
      out.push(i);
      lastStart = i;
    }
    prev = now;
  }
  return out;
}

export function setupReport(series: AdjustedSeries): SetupReport | null {
  const c = series.adj.c;
  const n = c.length;
  if (n < 260) return null;
  const last = n - 1;
  const r = rsi(c, 14);
  const a50 = sma(c, 50);
  const a200 = sma(c, 200);
  const m = macd(c);
  const high252: (number | null)[] = new Array(n).fill(null);
  {
    // Running one-year high of closes, including today.
    for (let i = 251; i < n; i++) {
      let h = -Infinity;
      for (let k = i - 251; k <= i; k++) if (c[k]! > h) h = c[k]!;
      high252[i] = h;
    }
  }
  const defined = (...xs: (number | null | undefined)[]) => xs.every((x) => x != null);
  const crossUp = (a: (number | null)[], b: (number | null)[], i: number) =>
    defined(a[i], b[i], a[i - 1], b[i - 1]) && a[i]! > b[i]! && a[i - 1]! <= b[i - 1]!;
  const crossDown = (a: (number | null)[], b: (number | null)[], i: number) =>
    defined(a[i], b[i], a[i - 1], b[i - 1]) && a[i]! < b[i]! && a[i - 1]! >= b[i - 1]!;

  const defs: {
    id: string;
    name: string;
    meaning: string;
    cond: (i: number) => boolean;
    event?: boolean;
  }[] = [
    {
      id: "rsiUnder30",
      name: "RSI under 30",
      meaning: "The last couple of weeks were mostly down days (often called 'oversold').",
      cond: (i) => r[i] != null && r[i]! < 30,
    },
    {
      id: "rsiOver70",
      name: "RSI over 70",
      meaning: "The last couple of weeks were mostly up days (often called 'overbought').",
      cond: (i) => r[i] != null && r[i]! > 70,
    },
    {
      id: "drop15FromHigh",
      name: "15% or more below its 1-year high",
      meaning: "The price has fallen a long way from its best close of the past year.",
      cond: (i) => high252[i] != null && c[i]! / high252[i]! - 1 <= -0.15,
    },
    {
      id: "newYearHigh",
      name: "A new 1-year high",
      meaning: "The close is the highest of the past year.",
      cond: (i) => high252[i] != null && c[i]! >= high252[i]!,
    },
    {
      id: "drop7in5",
      name: "Fell 7% or more in a week",
      meaning: "A sharp drop over the last five trading days.",
      cond: (i) => i >= 5 && c[i]! / c[i - 5]! - 1 <= -0.07,
    },
    {
      id: "goldenCross",
      name: "Golden cross (50-day average rises above the 200-day)",
      meaning: "The short-term trend has turned above the long-term trend.",
      cond: (i) => crossUp(a50, a200, i),
      event: true,
    },
    {
      id: "deathCross",
      name: "Death cross (50-day average falls below the 200-day)",
      meaning: "The short-term trend has turned below the long-term trend.",
      cond: (i) => crossDown(a50, a200, i),
      event: true,
    },
    {
      id: "macdUp",
      name: "MACD crosses above its signal line",
      meaning: "Short-term momentum has turned up.",
      cond: (i) => crossUp(m.macd, m.signal, i),
      event: true,
    },
  ];

  const setups: SetupStat[] = defs.map((d) => {
    const s = starts(n, d.cond);
    let activeNow = d.cond(last);
    if (d.event) {
      activeNow = false;
      for (let i = Math.max(1, last - 4); i <= last; i++) if (d.cond(i)) activeNow = true;
    }
    return {
      id: d.id,
      name: d.name,
      meaning: d.meaning,
      activeNow,
      lastStart: s.length ? series.dates[s[s.length - 1]!]! : null,
      m1: forward(c, s, MONTH),
      m3: forward(c, s, QUARTER),
    };
  });

  const all = Array.from({ length: n }, (_, i) => i);
  let streak = 0;
  for (let i = last; i > 0; i--) {
    const up = c[i]! > c[i - 1]!;
    const down = c[i]! < c[i - 1]!;
    if (streak >= 0 && up) streak++;
    else if (streak <= 0 && down) streak--;
    else break;
  }
  return {
    symbol: series.symbol,
    asOf: series.dates[last]!,
    baseline: { m1: forward(c, all, MONTH), m3: forward(c, all, QUARTER) },
    setups,
    streak,
  };
}

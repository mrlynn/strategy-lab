import { atr } from "./atr";
import { highest, lowest } from "./rolling";
import { checkPeriod, onDefinedTail, type Series } from "./series";
import { sma } from "./sma";

/*
 * Indicators the trading chart offers on top of the rule-builder ones. Each
 * value on day i uses only days up to i, like every other indicator here.
 */

export interface StochasticOutput {
  /** %K: where the close sits in the recent high-low range, 0 to 100 (smoothed). */
  k: Series;
  /** %D: a 3-day average of %K, the slower "signal" line. */
  d: Series;
}

/**
 * Slow stochastic: raw %K = 100 × (close − lowest low) / (highest high −
 * lowest low) over `period` days, smoothed over `smoothK` days; %D is the
 * `smoothD`-day average of that. A flat range counts as 50.
 */
export function stochastic(
  high: readonly number[],
  low: readonly number[],
  close: readonly number[],
  period = 14,
  smoothK = 3,
  smoothD = 3,
): StochasticOutput {
  checkPeriod(period);
  const hh = highest(high, period);
  const ll = lowest(low, period);
  const raw: Series = close.map((c, i) => {
    const h = hh[i];
    const l = ll[i];
    if (h == null || l == null) return null;
    return h === l ? 50 : (100 * (c - l)) / (h - l);
  });
  const k = onDefinedTail(raw, (v) => sma(v, smoothK));
  const d = onDefinedTail(k, (v) => sma(v, smoothD));
  return { k, d };
}

export interface AdxOutput {
  /** Trend strength, 0 to 100, whatever the direction. */
  adx: Series;
  /** +DI: how much of the recent movement was upward. */
  plusDi: Series;
  /** −DI: how much of the recent movement was downward. */
  minusDi: Series;
}

/** Wilder's ADX with +DI and −DI. +DI/−DI start at index `period`, ADX at `2 × period − 1`. */
export function adx(
  high: readonly number[],
  low: readonly number[],
  close: readonly number[],
  period = 14,
): AdxOutput {
  checkPeriod(period);
  const n = close.length;
  const plusDi: Series = new Array(n).fill(null);
  const minusDi: Series = new Array(n).fill(null);
  const out: Series = new Array(n).fill(null);
  if (n <= period) return { adx: out, plusDi, minusDi };
  const tr: number[] = [0];
  const pdm: number[] = [0];
  const mdm: number[] = [0];
  for (let i = 1; i < n; i++) {
    const up = high[i]! - high[i - 1]!;
    const down = low[i - 1]! - low[i]!;
    pdm.push(up > down && up > 0 ? up : 0);
    mdm.push(down > up && down > 0 ? down : 0);
    tr.push(
      Math.max(
        high[i]! - low[i]!,
        Math.abs(high[i]! - close[i - 1]!),
        Math.abs(low[i]! - close[i - 1]!),
      ),
    );
  }
  let sTr = 0;
  let sP = 0;
  let sM = 0;
  for (let i = 1; i <= period; i++) {
    sTr += tr[i]!;
    sP += pdm[i]!;
    sM += mdm[i]!;
  }
  const dx: number[] = [];
  for (let i = period; i < n; i++) {
    if (i > period) {
      sTr = sTr - sTr / period + tr[i]!;
      sP = sP - sP / period + pdm[i]!;
      sM = sM - sM / period + mdm[i]!;
    }
    const p = sTr === 0 ? 0 : (100 * sP) / sTr;
    const m = sTr === 0 ? 0 : (100 * sM) / sTr;
    plusDi[i] = p;
    minusDi[i] = m;
    dx.push(p + m === 0 ? 0 : (100 * Math.abs(p - m)) / (p + m));
  }
  if (dx.length < period) return { adx: out, plusDi, minusDi };
  let a = dx.slice(0, period).reduce((s, v) => s + v, 0) / period;
  out[2 * period - 1] = a;
  for (let j = period; j < dx.length; j++) {
    a = (a * (period - 1) + dx[j]!) / period;
    out[period + j] = a;
  }
  return { adx: out, plusDi, minusDi };
}

/** On-balance volume: a running total that adds a day's volume when it closed up and takes it away when it closed down. */
export function obv(close: readonly number[], volume: readonly number[]): Series {
  const out: Series = new Array(close.length).fill(null);
  if (!close.length) return out;
  let total = 0;
  out[0] = 0;
  for (let i = 1; i < close.length; i++) {
    if (close[i]! > close[i - 1]!) total += volume[i]!;
    else if (close[i]! < close[i - 1]!) total -= volume[i]!;
    out[i] = total;
  }
  return out;
}

export interface TrendLineOutput {
  /** The line's value each day (null during warm-up). */
  value: Series;
  /** true while the indicator reads an uptrend, false a downtrend, null in warm-up. */
  up: (boolean | null)[];
}

/**
 * Supertrend: a line `multiplier` ATRs below the price in an uptrend (above
 * it in a downtrend) that only moves in the trend's direction. A close
 * through the line flips the trend.
 */
export function supertrend(
  high: readonly number[],
  low: readonly number[],
  close: readonly number[],
  period = 10,
  multiplier = 3,
): TrendLineOutput {
  const n = close.length;
  const value: Series = new Array(n).fill(null);
  const up: (boolean | null)[] = new Array(n).fill(null);
  const a = atr(high, low, close, period);
  let fu = 0;
  let fl = 0;
  let isUp = true;
  let started = false;
  for (let i = 0; i < n; i++) {
    const r = a[i];
    if (r == null) continue;
    const mid = (high[i]! + low[i]!) / 2;
    const bu = mid + multiplier * r;
    const bl = mid - multiplier * r;
    if (!started) {
      fu = bu;
      fl = bl;
      isUp = close[i]! >= mid;
      started = true;
    } else {
      const pc = close[i - 1]!;
      fu = bu < fu || pc > fu ? bu : fu;
      fl = bl > fl || pc < fl ? bl : fl;
      if (isUp && close[i]! < fl) isUp = false;
      else if (!isUp && close[i]! > fu) isUp = true;
    }
    value[i] = isUp ? fl : fu;
    up[i] = isUp;
  }
  return { value, up };
}

/**
 * Wilder's Parabolic SAR ("stop and reverse"): dots that trail the price and
 * speed up as a trend runs on. The price touching the dots flips them.
 */
export function parabolicSar(
  high: readonly number[],
  low: readonly number[],
  close: readonly number[],
  step = 0.02,
  max = 0.2,
): TrendLineOutput {
  const n = close.length;
  const value: Series = new Array(n).fill(null);
  const up: (boolean | null)[] = new Array(n).fill(null);
  if (n < 2) return { value, up };
  let isUp = close[1]! >= close[0]!;
  let sar = isUp ? Math.min(low[0]!, low[1]!) : Math.max(high[0]!, high[1]!);
  let ep = isUp ? Math.max(high[0]!, high[1]!) : Math.min(low[0]!, low[1]!);
  let af = step;
  value[1] = sar;
  up[1] = isUp;
  for (let i = 2; i < n; i++) {
    sar = sar + af * (ep - sar);
    if (isUp) {
      sar = Math.min(sar, low[i - 1]!, low[i - 2]!);
      if (low[i]! < sar) {
        isUp = false;
        sar = ep;
        ep = low[i]!;
        af = step;
      } else if (high[i]! > ep) {
        ep = high[i]!;
        af = Math.min(af + step, max);
      }
    } else {
      sar = Math.max(sar, high[i - 1]!, high[i - 2]!);
      if (high[i]! > sar) {
        isUp = true;
        sar = ep;
        ep = high[i]!;
        af = step;
      } else if (low[i]! < ep) {
        ep = low[i]!;
        af = Math.min(af + step, max);
      }
    }
    value[i] = sar;
    up[i] = isUp;
  }
  return { value, up };
}

export interface ChannelOutput {
  upper: Series;
  middle: Series;
  lower: Series;
}

/** Donchian channel: the highest high and lowest low of the last `period` days, and the midpoint. */
export function donchian(
  high: readonly number[],
  low: readonly number[],
  period = 20,
): ChannelOutput {
  const upper = highest(high, period);
  const lower = lowest(low, period);
  const middle = upper.map((u, i) => (u == null || lower[i] == null ? null : (u + lower[i]!) / 2));
  return { upper, middle, lower };
}

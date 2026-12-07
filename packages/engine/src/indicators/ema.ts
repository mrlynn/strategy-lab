import { checkPeriod, type Series } from "./series";

/**
 * Exponential moving average. alpha = 2 / (period + 1), seeded with the simple
 * average of the first `period` values, so the first value is at period - 1.
 */
export function ema(values: readonly number[], period: number): Series {
  checkPeriod(period);
  const out: Series = new Array(values.length).fill(null);
  if (values.length < period) return out;
  const alpha = 2 / (period + 1);
  let seed = 0;
  for (let i = 0; i < period; i++) seed += values[i]!;
  let prev = seed / period;
  out[period - 1] = prev;
  for (let i = period; i < values.length; i++) {
    prev = alpha * values[i]! + (1 - alpha) * prev;
    out[i] = prev;
  }
  return out;
}

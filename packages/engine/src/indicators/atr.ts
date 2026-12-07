import { checkPeriod, type Series } from "./series";

/**
 * Average true range with Wilder smoothing. True range needs the prior close,
 * so it starts at index 1 and the first ATR (a plain average of `period` true
 * ranges) is at index `period`.
 */
export function atr(
  high: readonly number[],
  low: readonly number[],
  close: readonly number[],
  period = 14,
): Series {
  checkPeriod(period);
  const n = close.length;
  const out: Series = new Array(n).fill(null);
  if (n <= period) return out;
  const tr = (i: number) =>
    Math.max(
      high[i]! - low[i]!,
      Math.abs(high[i]! - close[i - 1]!),
      Math.abs(low[i]! - close[i - 1]!),
    );
  let sum = 0;
  for (let i = 1; i <= period; i++) sum += tr(i);
  let prev = sum / period;
  out[period] = prev;
  for (let i = period + 1; i < n; i++) {
    prev = (prev * (period - 1) + tr(i)) / period;
    out[i] = prev;
  }
  return out;
}

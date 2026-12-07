/**
 * Simple moving average.
 *
 * Returns an array the same length as `values`. Index i holds the mean of
 * values[i - period + 1 .. i], or null until a full window exists. The value at
 * i uses only data through i, so it is safe to read on day i's close (B3).
 */
export function sma(values: readonly number[], period: number): (number | null)[] {
  if (!Number.isInteger(period) || period < 1) {
    throw new RangeError(`period must be a positive integer, got ${period}`);
  }
  const out: (number | null)[] = new Array(values.length).fill(null);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    const v = values[i]!;
    if (!Number.isFinite(v)) {
      throw new RangeError(`non-finite value at index ${i}`);
    }
    sum += v;
    if (i >= period) sum -= values[i - period]!;
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

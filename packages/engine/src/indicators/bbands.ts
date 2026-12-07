import { checkPeriod, type Series } from "./series";

export interface BbandsOutput {
  upper: Series;
  middle: Series;
  lower: Series;
  bandwidth: Series;
  percentB: Series;
}

/** Bollinger Bands with population standard deviation (divide by n). */
export function bbands(values: readonly number[], period = 20, stdDev = 2): BbandsOutput {
  checkPeriod(period);
  if (!(stdDev > 0)) throw new RangeError(`stdDev must be above 0, got ${stdDev}`);
  const n = values.length;
  const mk = (): Series => new Array(n).fill(null);
  const out: BbandsOutput = {
    upper: mk(),
    middle: mk(),
    lower: mk(),
    bandwidth: mk(),
    percentB: mk(),
  };
  for (let i = period - 1; i < n; i++) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) sum += values[j]!;
    const mean = sum / period;
    let sq = 0;
    for (let j = i - period + 1; j <= i; j++) sq += (values[j]! - mean) ** 2;
    const sd = Math.sqrt(sq / period);
    const up = mean + stdDev * sd;
    const lo = mean - stdDev * sd;
    out.middle[i] = mean;
    out.upper[i] = up;
    out.lower[i] = lo;
    out.bandwidth[i] = mean !== 0 ? (up - lo) / mean : null;
    out.percentB[i] = up !== lo ? (values[i]! - lo) / (up - lo) : null;
  }
  return out;
}

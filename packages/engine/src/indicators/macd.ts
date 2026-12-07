import { ema } from "./ema";
import { checkPeriod, onDefinedTail, type Series } from "./series";

export interface MacdOutput {
  macd: Series;
  signal: Series;
  histogram: Series;
}

/** MACD = EMA(fast) - EMA(slow); signal = EMA(signal) of MACD; histogram = MACD - signal. */
export function macd(values: readonly number[], fast = 12, slow = 26, signal = 9): MacdOutput {
  checkPeriod(fast, "fast");
  checkPeriod(slow, "slow");
  checkPeriod(signal, "signal");
  if (fast >= slow) throw new RangeError(`fast (${fast}) must be shorter than slow (${slow})`);
  const f = ema(values, fast);
  const s = ema(values, slow);
  const line: Series = values.map((_, i) => (f[i] != null && s[i] != null ? f[i]! - s[i]! : null));
  const sig = onDefinedTail(line, (v) => ema(v, signal));
  const hist: Series = line.map((m, i) => (m != null && sig[i] != null ? m - sig[i]! : null));
  return { macd: line, signal: sig, histogram: hist };
}

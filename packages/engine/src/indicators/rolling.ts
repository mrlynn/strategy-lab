import { checkPeriod, type Series } from "./series";

/** Highest value over the last `period` values, including index i. */
export function highest(values: readonly number[], period: number): Series {
  return rollingExtreme(values, period, (a, b) => a >= b);
}

/** Lowest value over the last `period` values, including index i. */
export function lowest(values: readonly number[], period: number): Series {
  return rollingExtreme(values, period, (a, b) => a <= b);
}

/** Monotonic deque: O(n) regardless of period. */
function rollingExtreme(
  values: readonly number[],
  period: number,
  dominates: (a: number, b: number) => boolean,
): Series {
  checkPeriod(period);
  const out: Series = new Array(values.length).fill(null);
  const dq: number[] = [];
  let head = 0;
  for (let i = 0; i < values.length; i++) {
    while (dq.length > head && dominates(values[i]!, values[dq[dq.length - 1]!]!)) dq.pop();
    dq.push(i);
    if (dq[head]! <= i - period) head++;
    if (i >= period - 1) out[i] = values[dq[head]!]!;
  }
  return out;
}

export type Series = (number | null)[];

/**
 * Run `fn` on the part of `values` after its leading nulls and pad the result
 * back to full length. Lets an indicator take another indicator as its source.
 */
export function onDefinedTail(
  values: readonly (number | null)[],
  fn: (v: number[]) => Series,
): Series {
  let start = 0;
  while (start < values.length && values[start] == null) start++;
  const tail: number[] = [];
  for (let i = start; i < values.length; i++) {
    const v = values[i];
    if (v == null || !Number.isFinite(v)) {
      throw new RangeError(`source has a gap at index ${i} after it started`);
    }
    tail.push(v);
  }
  const out: Series = new Array(start).fill(null);
  return out.concat(tail.length ? fn(tail) : []);
}

export function checkPeriod(period: number, name = "period"): void {
  if (!Number.isInteger(period) || period < 1) {
    throw new RangeError(`${name} must be a positive whole number, got ${period}`);
  }
}

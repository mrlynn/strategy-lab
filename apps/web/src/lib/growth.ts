/**
 * Pure helpers for "growth of $100" comparisons. Safe in client components.
 * Prices in are adjusted closes (dividends reinvested), one per date.
 */

export const RANGES = [
  { id: "1y", label: "1 year", years: 1 },
  { id: "3y", label: "3 years", years: 3 },
  { id: "5y", label: "5 years", years: 5 },
  { id: "all", label: "All", years: null },
] as const;
export type RangeId = (typeof RANGES)[number]["id"];

/** Index of the first date on or after `years` before the last date (0 for "all"). */
export function rangeStartIndex(dates: readonly string[], range: RangeId): number {
  const r = RANGES.find((x) => x.id === range);
  if (!r?.years || !dates.length) return 0;
  const last = new Date(`${dates.at(-1)}T00:00:00Z`);
  last.setUTCFullYear(last.getUTCFullYear() - r.years);
  const cutoff = last.toISOString().slice(0, 10);
  const i = dates.findIndex((d) => d >= cutoff);
  return i < 0 ? 0 : i;
}

/**
 * Rebases a price series so its first value in the window is 100. Days before
 * the series has data stay null, so a stock that listed later starts later.
 */
export function rebase(values: readonly (number | null)[], from: number): (number | null)[] {
  let base: number | null = null;
  const out: (number | null)[] = [];
  for (let i = from; i < values.length; i++) {
    const v = values[i] ?? null;
    if (v == null || !(v > 0)) {
      out.push(null);
      continue;
    }
    base ??= v;
    out.push((100 * v) / base);
  }
  return out;
}

export interface GrowthStats {
  totalReturn: number | null;
  cagr: number | null;
  /** Worst fall from a high, as a negative fraction. */
  maxDrawdown: number | null;
}

/** Return, return per year and worst drop over a rebased window. */
export function growthStats(rebased: readonly (number | null)[]): GrowthStats {
  const vals = rebased.filter((v): v is number => v != null);
  if (vals.length < 2) return { totalReturn: null, cagr: null, maxDrawdown: null };
  let peak = vals[0]!;
  let dd = 0;
  for (const v of vals) {
    if (v > peak) peak = v;
    dd = Math.min(dd, v / peak - 1);
  }
  const total = vals.at(-1)! / vals[0]! - 1;
  const years = vals.length / 252;
  return {
    totalReturn: total,
    cagr: years >= 0.9 ? (1 + total) ** (1 / years) - 1 : null,
    maxDrawdown: dd,
  };
}

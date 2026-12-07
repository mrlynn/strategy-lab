import type { EquityPoint } from "@strategy-lab/shared";

/**
 * Helpers for charts and tables built from a run's daily equity curve.
 * Percentages are fractions: 0.12 means 12%.
 */

export interface DrawdownPoint {
  date: string;
  /** How far below its previous high the account is, as a negative fraction (0 at a new high). */
  strategy: number;
  benchmark: number;
}

/** Day-by-day distance below the previous high, for the strategy and the benchmark. */
export function drawdownSeries(equity: readonly EquityPoint[]): DrawdownPoint[] {
  let peakS = -Infinity;
  let peakB = -Infinity;
  return equity.map((p) => {
    peakS = Math.max(peakS, p.equity);
    peakB = Math.max(peakB, p.benchmark);
    return {
      date: p.date,
      strategy: peakS > 0 ? p.equity / peakS - 1 : 0,
      benchmark: peakB > 0 ? p.benchmark / peakB - 1 : 0,
    };
  });
}

export interface MonthlyReturnsRow {
  year: number;
  /** Index 0 is January. null where the run has no data for that month. */
  months: (number | null)[];
  /** The whole calendar year (or the part of it the run covers). */
  yearTotal: number;
  /** The same year for the benchmark. */
  benchmarkTotal: number;
}

/**
 * Return for each calendar month: the month's last value against the previous
 * month's last value (or the run's first value, for the first month).
 */
export function monthlyReturns(equity: readonly EquityPoint[]): MonthlyReturnsRow[] {
  if (!equity.length) return [];
  const rows = new Map<number, MonthlyReturnsRow>();
  const yearStart = new Map<number, { s: number; b: number }>();
  const yearEnd = new Map<number, { s: number; b: number }>();
  let prevMonthEnd = equity[0]!.equity;
  let prevKey = equity[0]!.date.slice(0, 7);
  let last = equity[0]!;
  const close = (p: EquityPoint) => {
    const y = Number(p.date.slice(0, 4));
    const m = Number(p.date.slice(5, 7)) - 1;
    let row = rows.get(y);
    if (!row) {
      row = { year: y, months: Array(12).fill(null), yearTotal: 0, benchmarkTotal: 0 };
      rows.set(y, row);
    }
    row.months[m] = prevMonthEnd > 0 ? p.equity / prevMonthEnd - 1 : 0;
    prevMonthEnd = p.equity;
  };
  for (const p of equity) {
    const y = Number(p.date.slice(0, 4));
    if (!yearStart.has(y)) {
      // A year starts from the previous year's last value, or the first point.
      yearStart.set(y, yearEnd.get(y - 1) ?? { s: p.equity, b: p.benchmark });
    }
    yearEnd.set(y, { s: p.equity, b: p.benchmark });
    const key = p.date.slice(0, 7);
    if (key !== prevKey) {
      close(last);
      prevKey = key;
    }
    last = p;
  }
  close(last);
  for (const row of rows.values()) {
    const s = yearStart.get(row.year)!;
    const e = yearEnd.get(row.year)!;
    row.yearTotal = s.s > 0 ? e.s / s.s - 1 : 0;
    row.benchmarkTotal = s.b > 0 ? e.b / s.b - 1 : 0;
  }
  return [...rows.values()].sort((a, b) => a.year - b.year);
}

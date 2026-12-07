import "server-only";
import { loadBars, loadCorporateActions } from "@strategy-lab/db";
import { adjustBars, type AdjustedSeries } from "@strategy-lab/engine";
import { getDb } from "./db";

/** Adjusted daily series for each symbol that has stored prices, as known now. */
export async function loadAdjusted(
  symbols: readonly string[],
): Promise<Map<string, AdjustedSeries>> {
  const now = new Date();
  const uniq = [...new Set(symbols)];
  const db = getDb();
  const [bars, actions] = await Promise.all([
    loadBars(db, uniq, { to: now.toISOString().slice(0, 10) }, now),
    loadCorporateActions(db, uniq, now),
  ]);
  const out = new Map<string, AdjustedSeries>();
  for (const s of uniq) {
    const list = bars[s] ?? [];
    if (list.length >= 2) out.set(s, adjustBars(s, list, actions));
  }
  return out;
}

/** Closes of `series` on each of `dates`, null where it has no bar that day. */
export function alignCloses(series: AdjustedSeries, dates: readonly string[]): (number | null)[] {
  const byDate = new Map(series.dates.map((d, i) => [d, series.adj.c[i]!]));
  return dates.map((d) => {
    const v = byDate.get(d);
    return v == null ? null : round2(v);
  });
}

export const round2 = (v: number) => Math.round(v * 100) / 100;
export const round2OrNull = (v: number | null | undefined) => (v == null ? null : round2(v));

/** Funds offered for comparison, with short labels, grouped for the picker. */
export const COMPARE_FUNDS: { symbol: string; label: string; group: string }[] = [
  { symbol: "SPY", label: "S&P 500 (SPY)", group: "Whole market" },
  { symbol: "DIA", label: "Dow (DIA)", group: "Whole market" },
  { symbol: "QQQ", label: "Nasdaq 100 (QQQ)", group: "Whole market" },
  { symbol: "IWM", label: "Small companies (IWM)", group: "Whole market" },
  { symbol: "XLK", label: "Tech (XLK)", group: "Sectors" },
  { symbol: "XLF", label: "Financials (XLF)", group: "Sectors" },
  { symbol: "XLV", label: "Health care (XLV)", group: "Sectors" },
  { symbol: "XLY", label: "Consumer discretionary (XLY)", group: "Sectors" },
  { symbol: "XLP", label: "Consumer staples (XLP)", group: "Sectors" },
  { symbol: "XLE", label: "Energy (XLE)", group: "Sectors" },
  { symbol: "XLI", label: "Industrials (XLI)", group: "Sectors" },
  { symbol: "XLU", label: "Utilities (XLU)", group: "Sectors" },
  { symbol: "XLB", label: "Materials (XLB)", group: "Sectors" },
];

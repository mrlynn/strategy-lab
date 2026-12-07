import "server-only";
import { dataCoverage, type DataCoverage } from "@strategy-lab/db";
import { getDb } from "./db";

export interface CoverageSummary {
  first: string | null;
  last: string | null;
  symbols: DataCoverage[];
}

/** Date range of stored prices, taken from SPY when present (it's the benchmark). */
export async function loadCoverage(): Promise<CoverageSummary> {
  const symbols = await dataCoverage(getDb());
  const spy = symbols.find((s) => s.symbol === "SPY");
  const first = spy?.first ?? symbols.map((s) => s.first).sort()[0] ?? null;
  const last =
    spy?.last ??
    symbols
      .map((s) => s.last)
      .sort()
      .at(-1) ??
    null;
  return { first, last, symbols };
}

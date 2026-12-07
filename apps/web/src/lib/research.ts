import "server-only";
import { enqueueJob, searchSymbolDirectory, symbolDirectorySize } from "@strategy-lab/db";
import { rankSymbols, sp500Members, type SymbolInfo } from "@strategy-lab/shared";
import { getDb } from "./db";
import { COMPARE_FUNDS } from "./prices";
import { ETF_NAMES } from "./format";

/** Used until the full ticker list has been downloaded: S&P 500 members and the market funds. */
let fallback: SymbolInfo[] | undefined;
function fallbackRows(): SymbolInfo[] {
  fallback ??= [
    ...sp500Members().map((m) => ({ symbol: m.symbol, name: m.name, sector: m.sector })),
    ...COMPARE_FUNDS.map((f) => ({ symbol: f.symbol, name: ETF_NAMES[f.symbol] ?? f.label })),
  ];
  return fallback;
}

const today = () => new Date().toISOString().slice(0, 10);

/**
 * Ticker and company-name search. Until the worker has downloaded the full
 * list (about 12,000 tickers), searches the S&P 500 and asks the worker for the list.
 */
export async function searchSymbols(query: string, limit = 10): Promise<SymbolInfo[]> {
  const db = getDb();
  if ((await symbolDirectorySize(db)) > 0) return searchSymbolDirectory(db, query, limit);
  await enqueueJob(db, "refresh-symbols", {}, { dedupeKey: `refresh-symbols:first:${today()}` });
  return rankSymbols(query, fallbackRows(), limit);
}

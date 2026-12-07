import "server-only";
import { listMyStocks } from "@strategy-lab/db";
import { getDb } from "./db";

/** Downloaded My stocks entries, as the editor's ticker picker wants them. */
export async function loadMyStockOptions(): Promise<{ symbol: string; name?: string }[]> {
  return (await listMyStocks(getDb()))
    .filter((s) => s.status === "ready")
    .map((s) => ({ symbol: s.symbol, ...(s.name ? { name: s.name } : {}) }));
}

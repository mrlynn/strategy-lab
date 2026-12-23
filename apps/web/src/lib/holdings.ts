import "server-only";
import {
  lastHoldingImport,
  listBrokerAccounts,
  listHoldings,
  loadBars,
  loadCorporateActions,
} from "@strategy-lab/db";
import { adjustBars } from "@strategy-lab/engine";
import {
  valuePortfolio,
  type BrokerAccount,
  type OwnedPortfolio,
  type PriceNow,
} from "@strategy-lab/shared";
import { getDb } from "./db";

/**
 * Latest close (as traded) and the day's change for each symbol, from the
 * last few weeks of stored bars only, so it's quick on every page.
 */
export async function latestPrices(symbols: readonly string[]): Promise<Map<string, PriceNow>> {
  const out = new Map<string, PriceNow>();
  const uniq = [...new Set(symbols)];
  if (!uniq.length) return out;
  const now = new Date();
  const from = new Date(now.getTime() - 21 * 86_400_000).toISOString().slice(0, 10);
  const db = getDb();
  const [bars, actions] = await Promise.all([
    loadBars(db, uniq, { from, to: now.toISOString().slice(0, 10) }, now),
    loadCorporateActions(db, uniq, now),
  ]);
  for (const s of uniq) {
    const list = bars[s] ?? [];
    if (!list.length) continue;
    const last = list.at(-1)!;
    let dayChange: number | null = null;
    if (list.length >= 2) {
      // Adjusted closes so a split on the last day doesn't look like a crash.
      const adj = adjustBars(s, list, actions).adj.c;
      const a = adj.at(-1)!;
      const b = adj.at(-2)!;
      dayChange = b > 0 ? a / b - 1 : null;
    }
    out.set(s, { close: last.c, date: last.date, dayChange });
  }
  return out;
}

export interface PortfolioView extends OwnedPortfolio {
  accounts: BrokerAccount[];
  /** The newest price date among holdings, for "as of" labels. */
  asOf: string | null;
  /** The stored prices behind the values, so the page can lay live ones over them. */
  prices: [string, PriceNow][];
  lastImport: { at: string; fileName: string; broker: string; fileAsOf: string | null } | null;
}

/** Everything you own, valued at the latest stored prices. */
export async function loadPortfolio(): Promise<PortfolioView> {
  const db = getDb();
  const [holdings, accounts, last] = await Promise.all([
    listHoldings(db),
    listBrokerAccounts(db),
    lastHoldingImport(db),
  ]);
  const prices = await latestPrices(holdings.map((h) => h.symbol));
  const cash = accounts.reduce((s, a) => s + (a.cash ?? 0), 0);
  const pf = valuePortfolio(holdings, prices, cash);
  const asOf =
    [...prices.values()]
      .map((p) => p.date)
      .sort()
      .at(-1) ?? null;
  return {
    ...pf,
    accounts,
    asOf,
    prices: [...prices],
    lastImport: last
      ? {
          at: last.importedAt.toISOString(),
          fileName: last.fileName,
          broker: last.broker,
          fileAsOf: last.fileAsOf,
        }
      : null,
  };
}

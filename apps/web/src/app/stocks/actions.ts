"use server";

import {
  addMyStocks,
  dataCoverage,
  enqueueJob,
  getMyStock,
  removeMyStock,
  saveStrategyVersion,
} from "@strategy-lab/db";
import { STOCK_RULES } from "@strategy-lab/engine";
import { parseTickers } from "@strategy-lab/shared";
import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/db";
import { requireSession } from "@/lib/session";

export type AddOutcome =
  | { ok: true; queued: string[]; alreadyThere: string[]; invalid: string[] }
  | { ok: false; error: string };

/** Puts typed tickers on the list and asks the worker to check and download them. */
export async function addStocks(input: string): Promise<AddOutcome> {
  await requireSession();
  const { symbols, invalid } = parseTickers(input);
  if (!symbols.length)
    return {
      ok: false,
      error: invalid.length
        ? `“${invalid.join(", ")}” doesn't look like a US ticker. Tickers are 1 to 5 letters, like AAPL or BRK.B.`
        : "Type one or more tickers, like AAPL, MSFT.",
    };
  if (symbols.length > 50) return { ok: false, error: "Add at most 50 tickers at a time." };
  const db = getDb();
  const queued = await addMyStocks(db, symbols);
  if (queued.length) await enqueueJob(db, "add-stocks", { symbols: queued }, { maxAttempts: 2 });
  revalidatePath("/stocks");
  return {
    ok: true,
    queued,
    alreadyThere: symbols.filter((s) => !queued.includes(s)),
    invalid,
  };
}

export async function removeStock(symbol: string): Promise<void> {
  await requireSession();
  await removeMyStock(getDb(), symbol);
  revalidatePath("/stocks");
}

export type TryOutcome = { ok: true; jobId: string } | { ok: false; error: string };

/**
 * Saves one of the single-stock rules for this ticker (a strategy with the
 * same name gets a new version only if the rules changed) and queues a backtest over all
 * stored history.
 */
export async function tryRuleOnStock(ruleId: string, symbol: string): Promise<TryOutcome> {
  await requireSession();
  const rule = STOCK_RULES.find((r) => r.id === ruleId);
  if (!rule) return { ok: false, error: "Unknown rule." };
  const db = getDb();
  // Any stock with stored prices works, on My stocks or just looked up.
  const stock = await getMyStock(db, symbol);
  const cov =
    stock?.status === "ready" && stock.firstDate && stock.lastDate
      ? { symbol: stock.symbol, first: stock.firstDate, last: stock.lastDate }
      : (await dataCoverage(db, [symbol.toUpperCase()]))[0];
  if (!cov) return { ok: false, error: `${symbol}'s prices aren't downloaded yet.` };
  const name = `${rule.name} on ${cov.symbol}`;
  try {
    const saved = await saveStrategyVersion(db, {
      name,
      description: rule.tagline,
      spec: rule.spec(cov.symbol),
    });
    const { id } = await enqueueJob(
      db,
      "backtest",
      {
        strategyVersionId: saved.versionId.toHexString(),
        range: { start: cov.first, end: cov.last },
      },
      { maxAttempts: 1 },
    );
    revalidatePath("/runs");
    revalidatePath("/strategies");
    return { ok: true, jobId: id.toHexString() };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/** Asks the worker to fetch a ticker's prices and facts again (e.g. after a failed lookup). */
export async function lookUpAgain(symbol: string): Promise<void> {
  await requireSession();
  const s = symbol.toUpperCase();
  await enqueueJob(getDb(), "look-up-stock", { symbol: s }, { maxAttempts: 1 });
  revalidatePath(`/stocks/${encodeURIComponent(s)}`);
}

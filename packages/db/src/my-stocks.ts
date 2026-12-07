import type { Db } from "mongodb";
import type { MyStock, MyStockStatus } from "@strategy-lab/shared";
import { myStocksCollection } from "./collections";
import { dataCoverage } from "./views";

/** The "My stocks" list, alphabetical. */
export async function listMyStocks(db: Db): Promise<MyStock[]> {
  return myStocksCollection(db)
    .find({}, { projection: { _id: 0 } })
    .sort({ symbol: 1 })
    .toArray();
}

export async function getMyStock(db: Db, symbol: string): Promise<MyStock | null> {
  return myStocksCollection(db).findOne(
    { symbol: symbol.toUpperCase() },
    { projection: { _id: 0 } },
  );
}

/** Tickers whose prices are downloaded, for the nightly refresh and the strategy editor. */
export async function readyMyStockSymbols(db: Db): Promise<string[]> {
  const docs = await myStocksCollection(db)
    .find({ status: "ready" }, { projection: { symbol: 1 } })
    .sort({ symbol: 1 })
    .toArray();
  return docs.map((d) => d.symbol);
}

/**
 * Put tickers on the list (or back into "checking" if they were there and
 * failed). Returns the tickers that need a check-and-download job.
 */
export async function addMyStocks(
  db: Db,
  symbols: readonly string[],
  now: Date = new Date(),
): Promise<string[]> {
  if (!symbols.length) return [];
  const existing = await myStocksCollection(db)
    .find({ symbol: { $in: [...symbols] } }, { projection: { symbol: 1, status: 1 } })
    .toArray();
  const busyOrReady = new Set(
    existing.filter((d) => d.status !== "not-found" && d.status !== "failed").map((d) => d.symbol),
  );
  const todo = symbols.filter((s) => !busyOrReady.has(s));
  if (!todo.length) return [];
  await myStocksCollection(db).bulkWrite(
    todo.map((symbol) => ({
      updateOne: {
        filter: { symbol },
        update: {
          $set: { status: "checking" as MyStockStatus, updatedAt: now },
          $unset: { message: "" },
          $setOnInsert: { symbol, addedAt: now },
        },
        upsert: true,
      },
    })),
    { ordered: false },
  );
  return todo;
}

export async function updateMyStock(
  db: Db,
  symbol: string,
  patch: Partial<Omit<MyStock, "symbol" | "addedAt">>,
  now: Date = new Date(),
): Promise<void> {
  await myStocksCollection(db).updateOne({ symbol }, { $set: { ...patch, updatedAt: now } });
}

/** Takes a ticker off the list. Its stored prices stay, so old backtests still rerun. */
export async function removeMyStock(db: Db, symbol: string): Promise<boolean> {
  const r = await myStocksCollection(db).deleteOne({ symbol: symbol.toUpperCase() });
  return r.deletedCount === 1;
}

/** Copies the stored date range of each ticker onto its list entry. */
export async function syncMyStockCoverage(
  db: Db,
  symbols: readonly string[],
  now: Date = new Date(),
): Promise<void> {
  if (!symbols.length) return;
  const cov = new Map((await dataCoverage(db, symbols)).map((c) => [c.symbol, c]));
  for (const s of symbols) {
    const c = cov.get(s);
    if (c) await updateMyStock(db, s, { firstDate: c.first, lastDate: c.last, bars: c.bars }, now);
  }
}

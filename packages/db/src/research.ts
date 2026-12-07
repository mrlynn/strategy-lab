import type { Db } from "mongodb";
import {
  escapeRegex,
  rankSymbols,
  type ScreenerState,
  type StockStats,
  type SymbolInfo,
} from "@strategy-lab/shared";
import {
  appStateCollection,
  stockProfilesCollection,
  stockStatsCollection,
  symbolDirectoryCollection,
  type StockProfileDoc,
  type StockStatsDoc,
} from "./collections";

/** Replaces the ticker directory with a fresh download. Tickers no longer listed are dropped. */
export async function replaceSymbolDirectory(
  db: Db,
  rows: readonly SymbolInfo[],
  now: Date = new Date(),
): Promise<number> {
  if (!rows.length) return 0;
  const col = symbolDirectoryCollection(db);
  for (let k = 0; k < rows.length; k += 2000) {
    await col.bulkWrite(
      rows.slice(k, k + 2000).map((r) => ({
        replaceOne: {
          filter: { symbol: r.symbol },
          replacement: { ...r, updatedAt: now },
          upsert: true,
        },
      })),
      { ordered: false },
    );
  }
  await col.deleteMany({ updatedAt: { $lt: now } });
  return rows.length;
}

export async function symbolDirectorySize(db: Db): Promise<number> {
  return symbolDirectoryCollection(db).estimatedDocumentCount();
}

/** Ticker and name search over the directory. */
export async function searchSymbolDirectory(
  db: Db,
  query: string,
  limit = 10,
): Promise<SymbolInfo[]> {
  const q = query.trim().replace(/^\$/, "");
  if (!q) return [];
  const col = symbolDirectoryCollection(db);
  const projection = { _id: 0, symbol: 1, name: 1, exchange: 1, sector: 1 } as const;
  const [bySymbol, byName] = await Promise.all([
    col
      .find({ symbol: { $regex: `^${escapeRegex(q.toUpperCase())}` } }, { projection })
      .limit(60)
      .toArray(),
    q.length >= 2
      ? col
          .find({ name: { $regex: escapeRegex(q), $options: "i" } }, { projection })
          .limit(300)
          .toArray()
      : Promise.resolve([]),
  ]);
  const seen = new Set<string>();
  const rows = [...bySymbol, ...byName].filter((r) => !seen.has(r.symbol) && seen.add(r.symbol));
  return rankSymbols(q, rows, limit);
}

export async function getSymbolInfo(db: Db, symbol: string): Promise<SymbolInfo | null> {
  return symbolDirectoryCollection(db).findOne(
    { symbol: symbol.toUpperCase() },
    { projection: { _id: 0, updatedAt: 0 } },
  );
}

export async function saveStockStats(
  db: Db,
  stats: readonly StockStats[],
  now: Date = new Date(),
): Promise<void> {
  if (!stats.length) return;
  await stockStatsCollection(db).bulkWrite(
    stats.map((s) => ({
      replaceOne: {
        filter: { symbol: s.symbol },
        replacement: { ...s, computedAt: now },
        upsert: true,
      },
    })),
    { ordered: false },
  );
}

export async function getStockStats(db: Db, symbol: string): Promise<StockStatsDoc | null> {
  return stockStatsCollection(db).findOne(
    { symbol: symbol.toUpperCase() },
    { projection: { _id: 0 } },
  );
}

export async function listStockStats(
  db: Db,
  symbols?: readonly string[],
): Promise<StockStatsDoc[]> {
  return stockStatsCollection(db)
    .find(symbols ? { symbol: { $in: [...symbols] } } : {}, { projection: { _id: 0 } })
    .sort({ symbol: 1 })
    .toArray();
}

export async function getStockProfile(db: Db, symbol: string): Promise<StockProfileDoc | null> {
  return stockProfilesCollection(db).findOne(
    { symbol: symbol.toUpperCase() },
    { projection: { _id: 0 } },
  );
}

export async function saveStockProfile(
  db: Db,
  symbol: string,
  patch: Partial<Omit<StockProfileDoc, "_id" | "symbol" | "updatedAt">>,
  now: Date = new Date(),
): Promise<void> {
  const unset: Record<string, ""> = {};
  const set: Record<string, unknown> = { updatedAt: now };
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) unset[k] = "";
    else set[k] = v;
  }
  await stockProfilesCollection(db).updateOne(
    { symbol },
    { $set: set, ...(Object.keys(unset).length ? { $unset: unset } : {}) },
    { upsert: true },
  );
}

const SCREENER_ID = "screener";

export async function getScreenerState(db: Db): Promise<ScreenerState> {
  const doc = await appStateCollection(db).findOne({ _id: SCREENER_ID });
  if (!doc) return {};
  return {
    ...(doc.enabledAt ? { enabledAt: doc.enabledAt } : {}),
    ...(doc.computedAt ? { computedAt: doc.computedAt } : {}),
    ...(doc.asOf ? { asOf: doc.asOf } : {}),
    ...(doc.count != null ? { count: doc.count } : {}),
  };
}

export async function setScreenerState(db: Db, patch: ScreenerState): Promise<void> {
  await appStateCollection(db).updateOne({ _id: SCREENER_ID }, { $set: patch }, { upsert: true });
}

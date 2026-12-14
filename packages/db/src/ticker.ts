import type { Db } from "mongodb";
import {
  defaultTickerSettings,
  normalizeTickerSettings,
  type TickerSettings,
} from "@strategy-lab/shared";
import { appStateCollection, myStocksCollection } from "./collections";
import { rsuGrantsCollection } from "./rsu";

const ID = "ticker";

/** Saved ticker settings, or the starter list (market funds + My stocks + stock awards). */
export async function getTickerSettings(db: Db): Promise<TickerSettings> {
  const doc = await appStateCollection(db).findOne({ _id: ID });
  if (doc?.ticker) return normalizeTickerSettings(doc.ticker);
  const [mine, awards] = await Promise.all([
    myStocksCollection(db)
      .find({ status: { $nin: ["not-found", "failed"] } }, { projection: { symbol: 1 } })
      .sort({ symbol: 1 })
      .toArray(),
    rsuGrantsCollection(db).distinct("symbol"),
  ]);
  return defaultTickerSettings([...mine.map((d) => d.symbol), ...(awards as string[]).sort()]);
}

export async function saveTickerSettings(db: Db, input: TickerSettings): Promise<TickerSettings> {
  const ticker: TickerSettings = normalizeTickerSettings({
    ...input,
    enabled: Boolean(input.enabled),
  });
  await appStateCollection(db).updateOne(
    { _id: ID },
    { $set: { ticker, updatedAt: new Date() } },
    { upsert: true },
  );
  return ticker;
}

/**
 * Saved ticker symbols, for the nightly price refresh (empty if never saved, or
 * if both the strip and the menu bar ticker are switched off).
 */
export async function savedTickerSymbols(db: Db): Promise<string[]> {
  const doc = await appStateCollection(db).findOne({ _id: ID });
  return doc?.ticker?.enabled || doc?.ticker?.menuBar ? doc.ticker.symbols : [];
}

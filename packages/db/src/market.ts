import type { Db } from "mongodb";
import type { EarningsEvent, SeriesPoint } from "@strategy-lab/shared";
import { COLLECTIONS } from "./collections";

/**
 * Market hub data that isn't a stock's daily bars: FRED series (index levels,
 * yields, VIX, oil, dollar) and crypto closes, one document per series with
 * about 15 months of points. Small enough to read whole on every visit.
 */
export interface MarketSeriesDoc {
  /** "fred:DGS10", "crypto:BTC/USD". */
  _id: string;
  points: SeriesPoint[];
  updatedAt: Date;
}

/** Upcoming earnings for your stocks and the last refresh's outcome. */
export interface MarketCalendarDoc {
  _id: "earnings";
  items: EarningsEvent[];
  /** Symbols that were asked about, so "no earnings found" is meaningful. */
  symbols: string[];
  updatedAt: Date;
}

export interface MarketStatusDoc {
  _id: "status";
  at: Date;
  /** Plain-language problems from the last refresh, e.g. "FRED didn't answer". */
  problems: string[];
  /** "finnhub" when earnings came in, "none" when no key is set. */
  earningsSource: "finnhub" | "none";
}

export const marketSeriesCollection = (db: Db) =>
  db.collection<MarketSeriesDoc>(COLLECTIONS.marketSeries);
export const marketCalendarCollection = (db: Db) =>
  db.collection<MarketCalendarDoc | MarketStatusDoc>(COLLECTIONS.marketCalendar);

/** Keeps the newest `keep` points per series (about 15 months of trading days). */
export async function saveMarketSeries(
  db: Db,
  id: string,
  points: readonly SeriesPoint[],
  now = new Date(),
  keep = 320,
): Promise<void> {
  const byDate = new Map<string, number>();
  const old = await marketSeriesCollection(db).findOne({ _id: id });
  for (const p of old?.points ?? []) byDate.set(p.date, p.value);
  for (const p of points) if (Number.isFinite(p.value)) byDate.set(p.date, p.value);
  const merged = [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-keep)
    .map(([date, value]) => ({ date, value }));
  await marketSeriesCollection(db).replaceOne(
    { _id: id },
    { points: merged, updatedAt: now },
    { upsert: true },
  );
}

export async function loadMarketSeries(
  db: Db,
  ids: readonly string[],
): Promise<Map<string, SeriesPoint[]>> {
  const docs = await marketSeriesCollection(db)
    .find({ _id: { $in: [...ids] } })
    .toArray();
  return new Map(docs.map((d) => [d._id, d.points]));
}

export async function saveEarnings(
  db: Db,
  items: readonly EarningsEvent[],
  symbols: readonly string[],
  now = new Date(),
): Promise<void> {
  await marketCalendarCollection(db).replaceOne(
    { _id: "earnings" },
    { items: [...items], symbols: [...symbols], updatedAt: now },
    { upsert: true },
  );
}

export async function loadEarnings(db: Db): Promise<MarketCalendarDoc | null> {
  return (await marketCalendarCollection(db).findOne({
    _id: "earnings",
  })) as MarketCalendarDoc | null;
}

export async function saveMarketStatus(
  db: Db,
  status: Omit<MarketStatusDoc, "_id">,
): Promise<void> {
  await marketCalendarCollection(db).replaceOne({ _id: "status" }, status, { upsert: true });
}

export async function loadMarketStatus(db: Db): Promise<MarketStatusDoc | null> {
  return (await marketCalendarCollection(db).findOne({ _id: "status" })) as MarketStatusDoc | null;
}

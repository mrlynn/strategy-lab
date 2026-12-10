import { ObjectId, type Db } from "mongodb";
import { normalizeDesk, type DayTrade, type DeskSettings } from "@strategy-lab/shared";
import { COLLECTIONS, appStateCollection } from "./collections";

const ID = "desk";

/** The trading desk's layout, risk settings and alert preferences. */
export async function getDesk(db: Db): Promise<DeskSettings> {
  const doc = (await appStateCollection(db).findOne({ _id: ID })) as { desk?: unknown } | null;
  return normalizeDesk(doc?.desk);
}

export async function saveDesk(db: Db, input: unknown): Promise<DeskSettings> {
  const desk = normalizeDesk(input);
  await appStateCollection(db).updateOne(
    { _id: ID },
    { $set: { desk, updatedAt: new Date() } as Record<string, unknown> },
    { upsert: true },
  );
  return desk;
}

/** A trade you made today at your broker, typed in so the loss limit can count it. */
export interface DayTradeDoc {
  _id: ObjectId;
  /** New York trading day, "YYYY-MM-DD". */
  date: string;
  symbol: string;
  side: "buy" | "sell";
  shares: number;
  price: number;
  time: Date;
  createdAt: Date;
}

export function dayTradesCollection(db: Db) {
  return db.collection<DayTradeDoc>(COLLECTIONS.dayTrades);
}

export async function listDayTrades(db: Db, date: string): Promise<DayTradeDoc[]> {
  return dayTradesCollection(db).find({ date }).sort({ time: 1 }).toArray();
}

export async function addDayTrade(
  db: Db,
  t: Omit<DayTradeDoc, "_id" | "createdAt">,
  now = new Date(),
): Promise<ObjectId> {
  const _id = new ObjectId();
  await dayTradesCollection(db).insertOne({ _id, ...t, createdAt: now });
  return _id;
}

export async function deleteDayTrade(db: Db, id: ObjectId): Promise<void> {
  await dayTradesCollection(db).deleteOne({ _id: id });
}

/** The shape the shared P&L math wants. */
export function toDayTrade(d: DayTradeDoc): DayTrade {
  return {
    id: d._id.toHexString(),
    symbol: d.symbol,
    side: d.side,
    shares: d.shares,
    price: d.price,
    time: d.time.getTime(),
  };
}

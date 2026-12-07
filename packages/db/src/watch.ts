import { ObjectId, type Db } from "mongodb";
import { COLLECTIONS } from "./collections";
import { loadBars } from "./market-data";

/** A note pinned to a day on a stock's chart. */
export interface StockNoteDoc {
  _id: ObjectId;
  symbol: string;
  /** Trading day the note is about, "YYYY-MM-DD". */
  date: string;
  text: string;
  createdAt: Date;
}

export type AlertDirection = "above" | "below";

/** "Tell me when SYMBOL closes above/below PRICE." Prices are as traded (raw). */
export interface PriceAlertDoc {
  _id: ObjectId;
  symbol: string;
  direction: AlertDirection;
  price: number;
  /** Why you set it, in your own words. Optional. */
  note?: string;
  status: "active" | "triggered";
  createdAt: Date;
  /** Only closes after this trading day count, so an alert never fires on old prices. */
  afterDate: string;
  triggeredDate?: string;
  triggeredClose?: number;
  /** Set when you've seen it on the Today page. */
  seenAt?: Date;
}

export function stockNotesCollection(db: Db) {
  return db.collection<StockNoteDoc>(COLLECTIONS.stockNotes);
}

export function priceAlertsCollection(db: Db) {
  return db.collection<PriceAlertDoc>(COLLECTIONS.priceAlerts);
}

export async function listNotes(db: Db, symbol: string): Promise<StockNoteDoc[]> {
  return stockNotesCollection(db).find({ symbol }).sort({ date: 1, createdAt: 1 }).toArray();
}

export async function addNote(
  db: Db,
  note: { symbol: string; date: string; text: string },
  now = new Date(),
): Promise<ObjectId> {
  const _id = new ObjectId();
  await stockNotesCollection(db).insertOne({ _id, ...note, createdAt: now });
  return _id;
}

export async function deleteNote(db: Db, id: ObjectId): Promise<void> {
  await stockNotesCollection(db).deleteOne({ _id: id });
}

export async function listAlerts(db: Db, symbol?: string): Promise<PriceAlertDoc[]> {
  return priceAlertsCollection(db)
    .find(symbol ? { symbol } : {})
    .sort({ status: 1, createdAt: -1 })
    .toArray();
}

export async function addAlert(
  db: Db,
  alert: {
    symbol: string;
    direction: AlertDirection;
    price: number;
    note?: string;
    afterDate: string;
  },
  now = new Date(),
): Promise<ObjectId> {
  const _id = new ObjectId();
  await priceAlertsCollection(db).insertOne({
    _id,
    symbol: alert.symbol,
    direction: alert.direction,
    price: alert.price,
    ...(alert.note ? { note: alert.note } : {}),
    afterDate: alert.afterDate,
    status: "active",
    createdAt: now,
  });
  return _id;
}

export async function deleteAlert(db: Db, id: ObjectId): Promise<void> {
  await priceAlertsCollection(db).deleteOne({ _id: id });
}

/** Tickers with an alert still waiting, so the evening refresh keeps their prices fresh. */
export async function activeAlertSymbols(db: Db): Promise<string[]> {
  return (await priceAlertsCollection(db).distinct("symbol", { status: "active" })).sort();
}

/** Triggered alerts you haven't dismissed yet, newest first. */
export async function unseenTriggeredAlerts(db: Db): Promise<PriceAlertDoc[]> {
  return priceAlertsCollection(db)
    .find({ status: "triggered", seenAt: { $exists: false } })
    .sort({ triggeredDate: -1 })
    .toArray();
}

export async function markAlertsSeen(db: Db, now = new Date()): Promise<void> {
  await priceAlertsCollection(db).updateMany(
    { status: "triggered", seenAt: { $exists: false } },
    { $set: { seenAt: now } },
  );
}

/** Whether a close sets off an alert. Pure, for tests. */
export const alertHit = (direction: AlertDirection, price: number, close: number) =>
  direction === "above" ? close >= price : close <= price;

/**
 * Checks every active alert against the stored daily closes after its start
 * day and marks the first one that crosses it. Returns the alerts it set off.
 */
export async function checkAlerts(db: Db, now = new Date()): Promise<PriceAlertDoc[]> {
  const active = await priceAlertsCollection(db).find({ status: "active" }).toArray();
  if (!active.length) return [];
  const symbols = [...new Set(active.map((a) => a.symbol))];
  const from = active.map((a) => a.afterDate).sort()[0]!;
  const bars = await loadBars(db, symbols, { from, to: now.toISOString().slice(0, 10) }, now);
  const fired: PriceAlertDoc[] = [];
  for (const a of active) {
    const hit = (bars[a.symbol] ?? []).find(
      (b) => b.date > a.afterDate && alertHit(a.direction, a.price, b.c),
    );
    if (!hit) continue;
    await priceAlertsCollection(db).updateOne(
      { _id: a._id, status: "active" },
      { $set: { status: "triggered", triggeredDate: hit.date, triggeredClose: hit.c } },
    );
    fired.push({ ...a, status: "triggered", triggeredDate: hit.date, triggeredClose: hit.c });
  }
  return fired;
}

import { ObjectId, type Db } from "mongodb";
import {
  describeLiveAlert,
  type AlertSide,
  type LiveAlertKind,
  type LiveAlertSpec,
} from "@strategy-lab/shared";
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

/**
 * "Tell me when SYMBOL closes above/below PRICE" (checked each evening), or a
 * live alert checked about every 30 seconds while the market is open: a price,
 * a big move on the day, a cross of VWAP, or unusual volume. Prices are as
 * traded (raw). Old documents have no `kind` or `when`: a closing-price alert.
 */
export interface PriceAlertDoc {
  _id: ObjectId;
  symbol: string;
  direction: AlertDirection;
  /** The price to watch (kind "price"); 0 for the other kinds. */
  price: number;
  kind?: LiveAlertKind;
  /** "live": during the day; "close": at the evening close. */
  when?: "live" | "close";
  /** kind "move": the day's move as a fraction. */
  pct?: number;
  /** kind "volume": times normal volume. */
  ratio?: number;
  /** kind "vwap": which side of VWAP the price was on at the last check. */
  lastSide?: AlertSide;
  /** When a live alert went off, and the price then. */
  triggeredAt?: Date;
  triggeredPrice?: number;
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
    kind?: LiveAlertKind;
    when?: "live" | "close";
    pct?: number;
    ratio?: number;
  },
  now = new Date(),
): Promise<ObjectId> {
  const _id = new ObjectId();
  const kind = alert.kind ?? "price";
  await priceAlertsCollection(db).insertOne({
    _id,
    symbol: alert.symbol,
    direction: alert.direction,
    price: kind === "price" ? alert.price : 0,
    kind,
    // Only price alerts can wait for the close; the others are about the day itself.
    when: kind === "price" ? (alert.when ?? "live") : "live",
    ...(kind === "move" && alert.pct ? { pct: alert.pct } : {}),
    ...(kind === "volume" && alert.ratio ? { ratio: alert.ratio } : {}),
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
  // Price alerts only: a live one that the day's checks missed (the app was closed) still
  // fires on the close. Move, VWAP and volume alerts are about the day as it happens.
  const active = await priceAlertsCollection(db)
    .find({ status: "active", $or: [{ kind: { $exists: false } }, { kind: "price" }] })
    .toArray();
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
    await addAlertEvent(db, {
      kind: "alert",
      symbol: a.symbol,
      title: `${a.symbol} closed ${a.direction} $${a.price.toFixed(2)}`,
      body: `It closed at $${hit.c.toFixed(2)} on ${hit.date}.${a.note ? ` Your note: ${a.note}` : ""}`,
      href: `/stocks/${a.symbol}`,
      dedupeKey: `alert:${a._id.toHexString()}`,
      at: now,
    });
  }
  return fired;
}

// ---------------------------------------------------------------- live alerts

/** The spec the shared checker understands. */
export function alertSpec(a: PriceAlertDoc): LiveAlertSpec {
  return {
    kind: a.kind ?? "price",
    symbol: a.symbol,
    direction: a.direction,
    price: a.price,
    ...(a.pct != null ? { pct: a.pct } : {}),
    ...(a.ratio != null ? { ratio: a.ratio } : {}),
  };
}

/** Plain words for any alert, old or new. */
export function describeAlert(a: PriceAlertDoc): string {
  if ((a.kind ?? "price") === "price" && (a.when ?? "close") === "close")
    return `${a.symbol} closes ${a.direction} $${a.price.toFixed(2)}`;
  return describeLiveAlert(alertSpec(a));
}

/** Alerts the worker checks during the day. */
export async function activeLiveAlerts(db: Db): Promise<PriceAlertDoc[]> {
  return priceAlertsCollection(db).find({ status: "active", when: "live" }).toArray();
}

export async function setAlertSide(db: Db, id: ObjectId, side: AlertSide): Promise<void> {
  await priceAlertsCollection(db).updateOne({ _id: id }, { $set: { lastSide: side } });
}

/** Marks a live alert as gone off and adds it to the pop-up feed. */
export async function fireLiveAlert(
  db: Db,
  a: PriceAlertDoc,
  price: number,
  detail: string,
  now = new Date(),
): Promise<boolean> {
  const res = await priceAlertsCollection(db).updateOne(
    { _id: a._id, status: "active" },
    {
      $set: {
        status: "triggered",
        triggeredAt: now,
        triggeredPrice: price,
        triggeredDate: now.toISOString().slice(0, 10),
        triggeredClose: price,
      },
    },
  );
  if (!res.modifiedCount) return false;
  await addAlertEvent(db, {
    kind: "alert",
    symbol: a.symbol,
    title: describeAlert(a).replace(/^(\S+) trades at or/, "$1 traded at or"),
    body: `${detail}${a.note ? ` Your note: ${a.note}` : ""}`,
    href: `/stocks/${a.symbol}`,
    dedupeKey: `alert:${a._id.toHexString()}`,
    at: now,
  });
  return true;
}

/** Turns a triggered alert back on. */
export async function rearmAlert(db: Db, id: ObjectId, afterDate: string): Promise<void> {
  await priceAlertsCollection(db).updateOne(
    { _id: id },
    {
      $set: { status: "active", afterDate },
      $unset: {
        triggeredAt: "",
        triggeredPrice: "",
        triggeredDate: "",
        triggeredClose: "",
        seenAt: "",
        lastSide: "",
      },
    },
  );
}

// ---------------------------------------------------------------- the pop-up feed

/** Something that should pop up while you're in the app: an alert, a rule heads-up, the loss limit. */
export interface AlertEventDoc {
  _id: ObjectId;
  /** "signal": the evening's buy or sell from a rule you follow on Today. */
  kind: "alert" | "rule" | "loss-limit" | "signal";
  symbol?: string;
  title: string;
  body: string;
  href?: string;
  /** One event per key: an alert fires once, a rule heads-up once a day. */
  dedupeKey?: string;
  at: Date;
  seenAt?: Date;
}

export function alertEventsCollection(db: Db) {
  return db.collection<AlertEventDoc>(COLLECTIONS.alertEvents);
}

/** Adds an event unless one with the same key exists. Returns whether it was new. */
export async function addAlertEvent(
  db: Db,
  e: Omit<AlertEventDoc, "_id" | "at"> & { at?: Date },
): Promise<boolean> {
  const doc: AlertEventDoc = { _id: new ObjectId(), ...e, at: e.at ?? new Date() };
  try {
    await alertEventsCollection(db).insertOne(doc);
    return true;
  } catch (err) {
    if ((err as { code?: number }).code === 11000) return false;
    throw err;
  }
}

/** Events newer than `since`, oldest first, for the pop-ups. */
export async function alertEventsSince(db: Db, since: Date, limit = 20): Promise<AlertEventDoc[]> {
  return alertEventsCollection(db)
    .find({ at: { $gt: since } })
    .sort({ at: 1 })
    .limit(limit)
    .toArray();
}

export async function recentAlertEvents(db: Db, limit = 30): Promise<AlertEventDoc[]> {
  return alertEventsCollection(db).find({}).sort({ at: -1 }).limit(limit).toArray();
}

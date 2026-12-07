import type { Db } from "mongodb";
import type { CorporateAction, RawBar } from "@strategy-lab/engine";
import { barsCollection, corporateActionsCollection, type BarDoc } from "./collections";

/** "2024-01-02" <-> 2024-01-02T00:00:00Z. Bars are keyed by trading date, stored at UTC midnight. */
export const dateToTs = (date: string) => new Date(`${date}T00:00:00.000Z`);
export const tsToDate = (ts: Date) => ts.toISOString().slice(0, 10);

/**
 * Insert bars that aren't stored yet. Stored bars are never changed, so an
 * old backtest keeps seeing the same prices (raw prices are kept for audit).
 */
export async function insertMissingBars(
  db: Db,
  symbol: string,
  bars: readonly RawBar[],
  source: string,
  ingestedAt: Date = new Date(),
): Promise<number> {
  if (!bars.length) return 0;
  const dates = bars.map((b) => b.date).sort();
  const existing = await barsCollection(db)
    .find(
      { "meta.symbol": symbol, ts: { $gte: dateToTs(dates[0]!), $lte: dateToTs(dates.at(-1)!) } },
      { projection: { ts: 1 } },
    )
    .toArray();
  const have = new Set(existing.map((d) => tsToDate(d.ts)));
  const docs: BarDoc[] = [];
  for (const b of bars) {
    if (have.has(b.date)) continue;
    have.add(b.date);
    docs.push({
      ts: dateToTs(b.date),
      meta: { symbol },
      o: b.o,
      h: b.h,
      l: b.l,
      c: b.c,
      v: b.v,
      source,
      ingestedAt,
    });
  }
  if (docs.length) await barsCollection(db).insertMany(docs, { ordered: false });
  return docs.length;
}

/**
 * Raw bars per symbol as they were known at `snapshotAsOf`, sorted by date.
 * If a date was somehow stored twice, the earliest ingested copy wins.
 */
export async function loadBars(
  db: Db,
  symbols: readonly string[],
  range: { from?: string; to: string },
  snapshotAsOf: Date,
): Promise<Record<string, RawBar[]>> {
  const out: Record<string, RawBar[]> = {};
  for (const s of symbols) out[s] = [];
  const cursor = barsCollection(db)
    .find(
      {
        "meta.symbol": { $in: [...symbols] },
        ts: { ...(range.from ? { $gte: dateToTs(range.from) } : {}), $lte: dateToTs(range.to) },
        ingestedAt: { $lte: snapshotAsOf },
      },
      { projection: { _id: 0, ts: 1, meta: 1, o: 1, h: 1, l: 1, c: 1, v: 1, ingestedAt: 1 } },
    )
    .sort({ "meta.symbol": 1, ts: 1, ingestedAt: 1 });
  for await (const d of cursor) {
    const list = out[d.meta.symbol]!;
    const date = tsToDate(d.ts);
    if (list.at(-1)?.date === date) continue;
    list.push({ date, o: d.o, h: d.h, l: d.l, c: d.c, v: d.v });
  }
  return out;
}

export async function lastBarDates(
  db: Db,
  symbols: readonly string[],
): Promise<Record<string, string | null>> {
  const rows = await barsCollection(db)
    .aggregate<{ _id: string; last: Date }>([
      { $match: { "meta.symbol": { $in: [...symbols] } } },
      { $group: { _id: "$meta.symbol", last: { $max: "$ts" } } },
    ])
    .toArray();
  const out: Record<string, string | null> = {};
  for (const s of symbols) out[s] = null;
  for (const r of rows) out[r._id] = tsToDate(r.last);
  return out;
}

const nyParts = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** True if `ingestedAt` is before 4:30 PM New York time on the bar's own date. */
export function savedBeforeClose(barDate: string, ingestedAt: Date): boolean {
  const p = Object.fromEntries(nyParts.formatToParts(ingestedAt).map((x) => [x.type, x.value]));
  const date = `${p.year}-${p.month}-${p.day}`;
  if (date !== barDate) return date < barDate;
  return Number(p.hour) * 60 + Number(p.minute) < 16 * 60 + 30;
}

/**
 * Remove bars that were stored before their trading day had finished (for
 * example, a download run at 11am saves a half day). The next download
 * stores the finished bar in their place.
 */
export async function deleteIncompleteBars(
  db: Db,
  symbols: readonly string[],
): Promise<{ symbol: string; date: string }[]> {
  // Narrow with the database (saved within a day of the bar's date), then check exactly.
  const candidates = await barsCollection(db)
    .find(
      {
        "meta.symbol": { $in: [...symbols] },
        $expr: { $lt: ["$ingestedAt", { $add: ["$ts", 86_400_000] }] },
      },
      { projection: { _id: 0, ts: 1, meta: 1, ingestedAt: 1 } },
    )
    .toArray();
  const bad = candidates.filter((b) => savedBeforeClose(tsToDate(b.ts), b.ingestedAt));
  for (const b of bad)
    await barsCollection(db).deleteMany({ "meta.symbol": b.meta.symbol, ts: b.ts });
  return bad.map((b) => ({ symbol: b.meta.symbol, date: tsToDate(b.ts) }));
}

/** Insert splits and dividends we haven't seen. knownAt records when we learned of each one. */
export async function upsertCorporateActions(
  db: Db,
  actions: readonly CorporateAction[],
  knownAt: Date = new Date(),
): Promise<number> {
  if (!actions.length) return 0;
  const res = await corporateActionsCollection(db).bulkWrite(
    actions.map((a) => ({
      updateOne: {
        filter: { symbol: a.symbol, exDate: dateToTs(a.exDate), type: a.type },
        update: {
          $setOnInsert: {
            symbol: a.symbol,
            exDate: dateToTs(a.exDate),
            type: a.type,
            ...(a.ratio !== undefined ? { ratio: a.ratio } : {}),
            ...(a.amount !== undefined ? { amount: a.amount } : {}),
            knownAt,
          },
        },
        upsert: true,
      },
    })),
    { ordered: false },
  );
  return res.upsertedCount;
}

export async function loadCorporateActions(
  db: Db,
  symbols: readonly string[],
  snapshotAsOf: Date,
): Promise<CorporateAction[]> {
  const docs = await corporateActionsCollection(db)
    .find({ symbol: { $in: [...symbols] }, knownAt: { $lte: snapshotAsOf } })
    .sort({ symbol: 1, exDate: 1, type: 1 })
    .toArray();
  return docs.map((d) => ({
    symbol: d.symbol,
    exDate: tsToDate(d.exDate),
    type: d.type,
    ...(d.ratio !== undefined ? { ratio: d.ratio } : {}),
    ...(d.amount !== undefined ? { amount: d.amount } : {}),
  }));
}

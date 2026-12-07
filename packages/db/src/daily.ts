import { ObjectId, type Db } from "mongodb";
import type { PotSleeve, PotSnapshot } from "@strategy-lab/shared";
import {
  dailySignalsCollection,
  followsCollection,
  myStocksCollection,
  potsCollection,
  strategiesCollection,
  type DailySignalsDoc,
  type FollowDoc,
  type PotDoc,
  type StrategyVersionDoc,
} from "./collections";

const oid = (id: ObjectId | string) => (typeof id === "string" ? new ObjectId(id) : id);

// ---------- Follows (the Today page) ----------

export async function listFollows(db: Db): Promise<FollowDoc[]> {
  return followsCollection(db).find({}).sort({ createdAt: 1 }).toArray();
}

/**
 * Follow one strategy version on the Today page. Following a newer version of
 * the same strategy replaces the older one, so a strategy shows up once.
 */
export async function followVersion(
  db: Db,
  version: StrategyVersionDoc,
  now: Date = new Date(),
): Promise<{ followId: ObjectId; created: boolean }> {
  const existing = await followsCollection(db).findOne({ strategyVersionId: version._id });
  if (existing) return { followId: existing._id, created: false };
  const strategy = await strategiesCollection(db).findOne({ _id: version.strategyId });
  const old = await followsCollection(db).find({ strategyId: version.strategyId }).toArray();
  if (old.length) await unfollow(db, ...old.map((o) => o._id));
  const doc: FollowDoc = {
    _id: new ObjectId(),
    strategyId: version.strategyId,
    strategyVersionId: version._id,
    strategyVersion: version.version,
    name: strategy?.name ?? "Strategy",
    createdAt: now,
  };
  await followsCollection(db).insertOne(doc);
  return { followId: doc._id, created: true };
}

export async function unfollow(db: Db, ...ids: (ObjectId | string)[]): Promise<void> {
  const _ids = ids.map(oid);
  await followsCollection(db).deleteMany({ _id: { $in: _ids } });
  await dailySignalsCollection(db).deleteMany({ followId: { $in: _ids } });
}

export async function isFollowed(db: Db, versionId: ObjectId | string): Promise<boolean> {
  return (await followsCollection(db).countDocuments({ strategyVersionId: oid(versionId) })) > 0;
}

/** Saves one evening's reading. Re-running the same day overwrites it. */
export async function saveDailySignals(db: Db, doc: Omit<DailySignalsDoc, "_id">): Promise<void> {
  await dailySignalsCollection(db).updateOne(
    { followId: doc.followId, asOf: doc.asOf },
    { $set: doc },
    { upsert: true },
  );
}

/** The latest reading for each followed strategy, in follow order. */
export async function latestDailySignals(
  db: Db,
): Promise<
  { follow: FollowDoc; latest: DailySignalsDoc | null; previous: DailySignalsDoc | null }[]
> {
  const follows = await listFollows(db);
  return Promise.all(
    follows.map(async (follow) => {
      const [latest, previous] = await dailySignalsCollection(db)
        .find({ followId: follow._id })
        .sort({ asOf: -1 })
        .limit(2)
        .toArray();
      return { follow, latest: latest ?? null, previous: previous ?? null };
    }),
  );
}

// ---------- Long-term holdings ----------

export async function setLongTerm(db: Db, symbol: string, longTerm: boolean): Promise<void> {
  await myStocksCollection(db).updateOne(
    { symbol: symbol.toUpperCase() },
    { $set: { longTerm, updatedAt: new Date() } },
  );
}

export async function longTermSymbols(db: Db): Promise<Set<string>> {
  const docs = await myStocksCollection(db)
    .find({ longTerm: true }, { projection: { symbol: 1 } })
    .toArray();
  return new Set(docs.map((d) => d.symbol));
}

// ---------- Play-money pots ----------

export async function createPot(
  db: Db,
  input: { name: string; amount: number; startDate: string; sleeves: PotSleeve[] },
  now: Date = new Date(),
): Promise<ObjectId> {
  if (!(input.amount >= 100)) throw new Error("A pot needs at least $100.");
  if (!input.sleeves.length) throw new Error("Pick at least one strategy.");
  const total = input.sleeves.reduce((a, s) => a + s.weight, 0);
  if (Math.abs(total - 100) > 0.01) throw new Error("The strategy shares must add up to 100%.");
  const doc: PotDoc = {
    _id: new ObjectId(),
    name: input.name.trim() || "Play-money pot",
    amount: input.amount,
    startDate: input.startDate,
    sleeves: input.sleeves,
    status: "active",
    createdAt: now,
  };
  await potsCollection(db).insertOne(doc);
  return doc._id;
}

export async function listPots(db: Db): Promise<PotDoc[]> {
  return potsCollection(db).find({}).sort({ status: 1, createdAt: -1 }).toArray();
}

export async function getPot(db: Db, id: ObjectId | string): Promise<PotDoc | null> {
  try {
    return await potsCollection(db).findOne({ _id: oid(id) });
  } catch {
    return null;
  }
}

export async function savePotSnapshot(
  db: Db,
  id: ObjectId,
  snapshot: PotSnapshot | null,
  error?: string,
): Promise<void> {
  await potsCollection(db).updateOne(
    { _id: id },
    error ? { $set: { error } } : { $set: { latest: snapshot! }, $unset: { error: "" } },
  );
}

/** Stops a pot: it keeps its last snapshot but is no longer updated. */
export async function stopPot(db: Db, id: ObjectId | string, now: Date = new Date()) {
  await potsCollection(db).updateOne(
    { _id: oid(id) },
    { $set: { status: "stopped", stoppedAt: now } },
  );
}

export async function deletePot(db: Db, id: ObjectId | string) {
  await potsCollection(db).deleteOne({ _id: oid(id) });
}

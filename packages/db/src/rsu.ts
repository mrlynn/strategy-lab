import { ObjectId, type Db } from "mongodb";
import type { RsuGrant, VestEvent } from "@strategy-lab/shared";
import { COLLECTIONS } from "./collections";

/**
 * Unvested stock awards (RSUs). Real pay details: local database only, never
 * in logs, fixtures or screenshots. Kept apart from holdings because
 * unvested shares aren't owned yet.
 */
export interface RsuGrantDoc {
  _id: ObjectId;
  symbol: string;
  grantDate: string | null;
  name: string | null;
  vests: VestEvent[];
  manualPrice: number | null;
  manualPriceDate: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export function rsuGrantsCollection(db: Db) {
  return db.collection<RsuGrantDoc>(COLLECTIONS.rsuGrants);
}

function toGrant(d: RsuGrantDoc): RsuGrant {
  return {
    id: d._id.toHexString(),
    symbol: d.symbol,
    grantDate: d.grantDate,
    name: d.name,
    vests: d.vests,
    manualPrice: d.manualPrice,
    manualPriceDate: d.manualPriceDate,
    updatedAt: d.updatedAt.toISOString(),
  };
}

export async function listRsuGrants(db: Db, symbol?: string): Promise<RsuGrant[]> {
  const docs = await rsuGrantsCollection(db)
    .find(symbol ? { symbol } : {})
    .sort({ symbol: 1, grantDate: 1 })
    .toArray();
  return docs.map(toGrant);
}

export interface RsuGrantInput {
  symbol: string;
  grantDate: string | null;
  name: string | null;
  vests: VestEvent[];
}

export async function addRsuGrant(db: Db, input: RsuGrantInput, now = new Date()): Promise<string> {
  const _id = new ObjectId();
  await rsuGrantsCollection(db).insertOne({
    _id,
    ...input,
    manualPrice: null,
    manualPriceDate: null,
    createdAt: now,
    updatedAt: now,
  });
  return _id.toHexString();
}

export async function updateRsuGrant(
  db: Db,
  id: ObjectId,
  input: RsuGrantInput,
  now = new Date(),
): Promise<boolean> {
  const r = await rsuGrantsCollection(db).updateOne(
    { _id: id },
    { $set: { ...input, updatedAt: now } },
  );
  return r.matchedCount === 1;
}

export async function setRsuManualPrice(
  db: Db,
  id: ObjectId,
  price: number | null,
  date: string | null,
  now = new Date(),
): Promise<boolean> {
  const r = await rsuGrantsCollection(db).updateOne(
    { _id: id },
    { $set: { manualPrice: price, manualPriceDate: price == null ? null : date, updatedAt: now } },
  );
  return r.matchedCount === 1;
}

export async function deleteRsuGrant(db: Db, id: ObjectId): Promise<void> {
  await rsuGrantsCollection(db).deleteOne({ _id: id });
}

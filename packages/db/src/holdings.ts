import { ObjectId, type Db } from "mongodb";
import type { BrokerAccount, Holding, HoldingSource, ParsedPortfolio } from "@strategy-lab/shared";
import { COLLECTIONS } from "./collections";

/**
 * What you own. These documents hold real financial details, so they stay in
 * the local database only: never log them, never put them in fixtures or
 * screenshots.
 */
export interface HoldingDoc {
  _id: ObjectId;
  account: string;
  symbol: string;
  shares: number;
  costPerShare: number | null;
  source: HoldingSource;
  filePrice?: number | null;
  fileValue?: number | null;
  fileAsOf?: string | null;
  description?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface BrokerAccountDoc {
  _id?: ObjectId;
  name: string;
  broker: string;
  cash: number | null;
  lastImportAt: Date | null;
  createdAt: Date;
}

/** A record of each import: when, which file and how much it held. No positions. */
export interface HoldingImportDoc {
  _id: ObjectId;
  fileName: string;
  broker: string;
  accounts: string[];
  positions: number;
  skipped: number;
  fileAsOf: string | null;
  importedAt: Date;
}

/** Where hand-typed holdings go unless you pick an account. */
export const MANUAL_ACCOUNT = "My holdings";

export function holdingsCollection(db: Db) {
  return db.collection<HoldingDoc>(COLLECTIONS.holdings);
}
export function brokerAccountsCollection(db: Db) {
  return db.collection<BrokerAccountDoc>(COLLECTIONS.brokerAccounts);
}
export function holdingImportsCollection(db: Db) {
  return db.collection<HoldingImportDoc>(COLLECTIONS.holdingImports);
}

export function toHolding(d: HoldingDoc): Holding {
  return {
    id: d._id.toHexString(),
    account: d.account,
    symbol: d.symbol,
    shares: d.shares,
    costPerShare: d.costPerShare,
    source: d.source,
    ...(d.filePrice !== undefined ? { filePrice: d.filePrice } : {}),
    ...(d.fileValue !== undefined ? { fileValue: d.fileValue } : {}),
    ...(d.fileAsOf !== undefined ? { fileAsOf: d.fileAsOf } : {}),
    ...(d.description ? { description: d.description } : {}),
    updatedAt: d.updatedAt.toISOString(),
  };
}

export async function listHoldings(db: Db): Promise<Holding[]> {
  const docs = await holdingsCollection(db).find({}).sort({ account: 1, symbol: 1 }).toArray();
  return docs.map(toHolding);
}

export async function listBrokerAccounts(db: Db): Promise<BrokerAccount[]> {
  const docs = await brokerAccountsCollection(db).find({}).sort({ name: 1 }).toArray();
  return docs.map((d) => ({
    name: d.name,
    broker: d.broker,
    cash: d.cash,
    lastImportAt: d.lastImportAt ? d.lastImportAt.toISOString() : null,
  }));
}

export async function lastHoldingImport(db: Db): Promise<HoldingImportDoc | null> {
  return holdingImportsCollection(db).find({}).sort({ importedAt: -1 }).limit(1).next();
}

export interface ImportSummary {
  accounts: string[];
  added: number;
  updated: number;
  removed: number;
  symbols: string[];
}

/**
 * Saves a parsed portfolio file. The file is a snapshot, so for each account
 * in it the lab's holdings become exactly what the file says: new tickers are
 * added, changed ones updated, and ones no longer in the file removed.
 * Accounts not in the file are left alone.
 */
export async function importHoldings(
  db: Db,
  parsed: ParsedPortfolio,
  fileName: string,
  now = new Date(),
): Promise<ImportSummary> {
  const col = holdingsCollection(db);
  const summary: ImportSummary = { accounts: [], added: 0, updated: 0, removed: 0, symbols: [] };
  for (const acct of parsed.accounts) {
    summary.accounts.push(acct.name);
    const existing = new Map(
      (await col.find({ account: acct.name }).toArray()).map((d) => [d.symbol, d]),
    );
    for (const p of acct.positions) {
      const fields = {
        shares: p.shares,
        costPerShare: p.costPerShare,
        source: "import" as const,
        filePrice: p.lastPrice,
        fileValue: p.value,
        fileAsOf: parsed.asOf,
        ...(p.description ? { description: p.description } : {}),
        updatedAt: now,
      };
      const old = existing.get(p.symbol);
      if (old) {
        await col.updateOne({ _id: old._id }, { $set: fields });
        existing.delete(p.symbol);
        summary.updated++;
      } else {
        await col.insertOne({
          _id: new ObjectId(),
          account: acct.name,
          symbol: p.symbol,
          ...fields,
          createdAt: now,
        });
        summary.added++;
      }
      if (!summary.symbols.includes(p.symbol)) summary.symbols.push(p.symbol);
    }
    if (existing.size) {
      await col.deleteMany({ _id: { $in: [...existing.values()].map((d) => d._id) } });
      summary.removed += existing.size;
    }
    await brokerAccountsCollection(db).updateOne(
      { name: acct.name },
      {
        $set: { broker: parsed.broker, cash: acct.cash, lastImportAt: now },
        $setOnInsert: { name: acct.name, createdAt: now },
      },
      { upsert: true },
    );
  }
  await holdingImportsCollection(db).insertOne({
    _id: new ObjectId(),
    fileName: fileName.slice(0, 200),
    broker: parsed.broker,
    accounts: summary.accounts,
    positions: parsed.accounts.reduce((s, a) => s + a.positions.length, 0),
    skipped: parsed.skipped.length,
    fileAsOf: parsed.asOf,
    importedAt: now,
  });
  return summary;
}

export interface HoldingInput {
  account: string;
  symbol: string;
  shares: number;
  costPerShare: number | null;
}

/**
 * Adds a hand-typed holding. If that account already has the ticker, the new
 * shares are added to it and the price paid becomes the average.
 */
export async function addHolding(db: Db, h: HoldingInput, now = new Date()): Promise<void> {
  const col = holdingsCollection(db);
  const old = await col.findOne({ account: h.account, symbol: h.symbol });
  if (!old) {
    await col.insertOne({
      _id: new ObjectId(),
      ...h,
      source: "manual",
      createdAt: now,
      updatedAt: now,
    });
    return;
  }
  const shares = old.shares + h.shares;
  const costPerShare =
    old.costPerShare != null && h.costPerShare != null
      ? (old.costPerShare * old.shares + h.costPerShare * h.shares) / shares
      : (old.costPerShare ?? h.costPerShare);
  await col.updateOne({ _id: old._id }, { $set: { shares, costPerShare, updatedAt: now } });
}

/** Changes the share count or price paid of one holding. */
export async function updateHolding(
  db: Db,
  id: ObjectId,
  patch: { shares: number; costPerShare: number | null },
  now = new Date(),
): Promise<boolean> {
  const r = await holdingsCollection(db).updateOne(
    { _id: id },
    { $set: { ...patch, updatedAt: now } },
  );
  return r.matchedCount === 1;
}

export async function deleteHolding(db: Db, id: ObjectId): Promise<boolean> {
  return (await holdingsCollection(db).deleteOne({ _id: id })).deletedCount === 1;
}

/** Forgets everything you own: holdings, accounts and the import log. */
export async function clearHoldings(db: Db): Promise<void> {
  await Promise.all([
    holdingsCollection(db).deleteMany({}),
    brokerAccountsCollection(db).deleteMany({}),
    holdingImportsCollection(db).deleteMany({}),
  ]);
}

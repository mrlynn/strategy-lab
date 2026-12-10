import { ObjectId, type Db } from "mongodb";
import {
  indexStandIn,
  type RetirementAccount,
  type RetirementAccountType,
  type RetirementPosition,
  type RetirementStatement,
} from "@strategy-lab/shared";
import { COLLECTIONS } from "./collections";

/**
 * Retirement accounts (IRAs, 401(k)s, annuities) and their statements. Real
 * balances: local database only, never in logs, fixtures or screenshots. The
 * statement file itself is never stored, only the numbers checked on the
 * review screen, and account numbers only as their last four digits.
 */
export interface RetirementAccountDoc {
  _id: ObjectId;
  name: string;
  provider: string | null;
  accountType: RetirementAccountType;
  product: string | null;
  isAnnuity: boolean;
  numberMasked: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface RetirementStatementDoc {
  _id: ObjectId;
  accountId: ObjectId;
  asOf: string;
  periodStart: string | null;
  value: number;
  cashValue: number | null;
  contributionsTotal: number | null;
  contributionsPeriod: number | null;
  positions: RetirementPosition[];
  fileName: string | null;
  source: "pdf" | "manual";
  createdAt: Date;
}

export function retirementAccountsCollection(db: Db) {
  return db.collection<RetirementAccountDoc>(COLLECTIONS.retirementAccounts);
}

export function retirementStatementsCollection(db: Db) {
  return db.collection<RetirementStatementDoc>(COLLECTIONS.retirementStatements);
}

function toAccount(d: RetirementAccountDoc): RetirementAccount {
  return {
    id: d._id.toHexString(),
    name: d.name,
    provider: d.provider,
    accountType: d.accountType,
    product: d.product,
    isAnnuity: d.isAnnuity,
    numberMasked: d.numberMasked,
    updatedAt: d.updatedAt.toISOString(),
  };
}

function toStatement(d: RetirementStatementDoc): RetirementStatement {
  return {
    id: d._id.toHexString(),
    accountId: d.accountId.toHexString(),
    asOf: d.asOf,
    periodStart: d.periodStart,
    value: d.value,
    cashValue: d.cashValue,
    contributionsTotal: d.contributionsTotal,
    contributionsPeriod: d.contributionsPeriod,
    positions: d.positions,
    fileName: d.fileName,
    source: d.source,
    createdAt: d.createdAt.toISOString(),
  };
}

export async function listRetirementAccounts(db: Db): Promise<RetirementAccount[]> {
  const docs = await retirementAccountsCollection(db).find().sort({ name: 1 }).toArray();
  return docs.map(toAccount);
}

/** Every statement, oldest first, optionally for one account. */
export async function listRetirementStatements(
  db: Db,
  accountId?: ObjectId,
): Promise<RetirementStatement[]> {
  const docs = await retirementStatementsCollection(db)
    .find(accountId ? { accountId } : {})
    .sort({ accountId: 1, asOf: 1 })
    .toArray();
  return docs.map(toStatement);
}

export interface RetirementAccountInput {
  name: string;
  provider: string | null;
  accountType: RetirementAccountType;
  product: string | null;
  isAnnuity: boolean;
  numberMasked: string | null;
}

export interface RetirementStatementInput {
  asOf: string;
  periodStart: string | null;
  value: number;
  cashValue: number | null;
  contributionsTotal: number | null;
  contributionsPeriod: number | null;
  positions: RetirementPosition[];
  fileName: string | null;
  source: "pdf" | "manual";
}

/**
 * Saves a statement. With an accountId it's added to that account (and the
 * account's details updated); without one a new account is made. A second
 * statement for the same account and date replaces the first.
 */
export async function saveRetirementStatement(
  db: Db,
  accountId: ObjectId | null,
  account: RetirementAccountInput,
  statement: RetirementStatementInput,
  now = new Date(),
): Promise<{ accountId: string; statementId: string; replaced: boolean }> {
  const accounts = retirementAccountsCollection(db);
  let id = accountId;
  if (id) {
    const r = await accounts.updateOne({ _id: id }, { $set: { ...account, updatedAt: now } });
    if (r.matchedCount !== 1) throw new Error("That account no longer exists.");
  } else {
    id = new ObjectId();
    await accounts.insertOne({ _id: id, ...account, createdAt: now, updatedAt: now });
  }
  const statements = retirementStatementsCollection(db);
  const existing = await statements.findOne({ accountId: id, asOf: statement.asOf });
  const statementId = existing?._id ?? new ObjectId();
  await statements.replaceOne(
    { _id: statementId },
    { accountId: id, ...statement, createdAt: now },
    { upsert: true },
  );
  return {
    accountId: id.toHexString(),
    statementId: statementId.toHexString(),
    replaced: !!existing,
  };
}

export async function renameRetirementAccount(
  db: Db,
  id: ObjectId,
  name: string,
  now = new Date(),
): Promise<boolean> {
  const r = await retirementAccountsCollection(db).updateOne(
    { _id: id },
    { $set: { name, updatedAt: now } },
  );
  return r.matchedCount === 1;
}

export async function deleteRetirementStatement(db: Db, id: ObjectId): Promise<void> {
  await retirementStatementsCollection(db).deleteOne({ _id: id });
}

/** Removes an account and all its statements. */
export async function deleteRetirementAccount(db: Db, id: ObjectId): Promise<void> {
  await retirementStatementsCollection(db).deleteMany({ accountId: id });
  await retirementAccountsCollection(db).deleteOne({ _id: id });
}

/**
 * Tickers that retirement accounts need prices for: funds held inside them,
 * and the funds that stand in for each annuity segment's index.
 */
export async function retirementSymbols(db: Db): Promise<string[]> {
  const docs = await retirementStatementsCollection(db)
    .find({}, { projection: { "positions.symbol": 1, "positions.segment.index": 1 } })
    .toArray();
  const out = new Set<string>();
  for (const d of docs)
    for (const p of d.positions ?? []) {
      if (p.symbol) out.add(p.symbol);
      const standIn = p.segment?.index ? indexStandIn(p.segment.index) : null;
      if (standIn) out.add(standIn);
    }
  return [...out].sort();
}

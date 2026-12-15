import { ObjectId, type Db } from "mongodb";
import {
  normalizeTaxProfile,
  type ParsedTaxFile,
  type TaxBuy,
  type TaxProfile,
  type TaxSale,
} from "@strategy-lab/shared";
import { COLLECTIONS, appStateCollection } from "./collections";

/**
 * Shares you sold and bought, for the Taxes page. Real financial details:
 * local database only, never in logs, fixtures or screenshots.
 *
 * Imported rows carry a `key` made from their contents, so importing the same
 * file twice (or two overlapping files) doesn't count a sale twice.
 */
export interface TaxSaleDoc extends Omit<TaxSale, "id"> {
  _id: ObjectId;
  key: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface TaxBuyDoc extends Omit<TaxBuy, "id"> {
  _id: ObjectId;
  key: string | null;
  fileName?: string | null;
  createdAt: Date;
}

export function taxSalesCollection(db: Db) {
  return db.collection<TaxSaleDoc>(COLLECTIONS.taxSales);
}
export function taxBuysCollection(db: Db) {
  return db.collection<TaxBuyDoc>(COLLECTIONS.taxBuys);
}

const toSale = ({ _id, key: _k, createdAt: _c, updatedAt: _u, ...d }: TaxSaleDoc): TaxSale => ({
  ...d,
  id: _id.toHexString(),
});
const toBuy = ({ _id, key: _k, createdAt: _c, fileName: _f, ...d }: TaxBuyDoc): TaxBuy => ({
  ...d,
  id: _id.toHexString(),
});

export async function listTaxSales(db: Db): Promise<TaxSale[]> {
  return (await taxSalesCollection(db).find({}).sort({ sold: 1, symbol: 1 }).toArray()).map(toSale);
}
export async function listTaxBuys(db: Db): Promise<TaxBuy[]> {
  return (await taxBuysCollection(db).find({}).sort({ date: 1, symbol: 1 }).toArray()).map(toBuy);
}

const r4 = (n: number | null) => (n == null ? "" : n.toFixed(4));
const saleKey = (s: Omit<TaxSale, "id" | "source" | "fileName">) =>
  [
    "s",
    s.account,
    s.symbol,
    s.sold,
    s.acquired ?? "",
    r4(s.shares),
    r4(s.proceeds),
    r4(s.cost),
  ].join("|");
const buyKey = (b: Omit<TaxBuy, "id" | "source">) =>
  ["b", b.account, b.symbol, b.date, r4(b.shares), r4(b.price)].join("|");

export interface TaxImportResult {
  salesAdded: number;
  buysAdded: number;
  duplicates: number;
}

/** Saves what a file held; rows already saved from an earlier import are skipped. */
export async function importTaxFile(
  db: Db,
  parsed: Pick<ParsedTaxFile, "sales" | "buys">,
  fileName: string,
  now = new Date(),
): Promise<TaxImportResult> {
  const out: TaxImportResult = { salesAdded: 0, buysAdded: 0, duplicates: 0 };
  // The same lot can legitimately appear twice in one file (two identical
  // sales on a day), so number repeats within the file.
  const seen = new Map<string, number>();
  const nth = (k: string) => {
    const n = (seen.get(k) ?? 0) + 1;
    seen.set(k, n);
    return `${k}#${n}`;
  };
  for (const s of parsed.sales) {
    const key = nth(saleKey(s));
    const r = await taxSalesCollection(db).updateOne(
      { key },
      {
        $setOnInsert: {
          _id: new ObjectId(),
          ...s,
          source: "import",
          fileName,
          key,
          createdAt: now,
          updatedAt: now,
        },
      },
      { upsert: true },
    );
    if (r.upsertedCount) out.salesAdded++;
    else out.duplicates++;
  }
  for (const b of parsed.buys) {
    const key = nth(buyKey(b));
    const r = await taxBuysCollection(db).updateOne(
      { key },
      {
        $setOnInsert: {
          _id: new ObjectId(),
          ...b,
          source: "import",
          fileName,
          key,
          createdAt: now,
        },
      },
      { upsert: true },
    );
    if (r.upsertedCount) out.buysAdded++;
    else out.duplicates++;
  }
  return out;
}

export type TaxSaleInput = Omit<TaxSale, "id" | "source" | "fileName">;

export async function addTaxSale(db: Db, s: TaxSaleInput, now = new Date()): Promise<string> {
  const _id = new ObjectId();
  await taxSalesCollection(db).insertOne({
    _id,
    ...s,
    source: "manual",
    fileName: null,
    key: null,
    createdAt: now,
    updatedAt: now,
  });
  return _id.toHexString();
}

/** Fills in or corrects what you paid and when (the usual gap in a broker file). */
export async function updateTaxSale(
  db: Db,
  id: ObjectId,
  patch: Partial<Pick<TaxSale, "acquired" | "cost" | "shares" | "proceeds" | "sold" | "symbol">>,
  now = new Date(),
): Promise<boolean> {
  const r = await taxSalesCollection(db).updateOne(
    { _id: id },
    { $set: { ...patch, updatedAt: now } },
  );
  return r.matchedCount === 1;
}

export async function deleteTaxSale(db: Db, id: ObjectId): Promise<void> {
  await taxSalesCollection(db).deleteOne({ _id: id });
}

export type TaxBuyInput = Omit<TaxBuy, "id" | "source">;

export async function addTaxBuy(db: Db, b: TaxBuyInput, now = new Date()): Promise<string> {
  const _id = new ObjectId();
  await taxBuysCollection(db).insertOne({ _id, ...b, source: "manual", key: null, createdAt: now });
  return _id.toHexString();
}

export async function deleteTaxBuy(db: Db, id: ObjectId): Promise<void> {
  await taxBuysCollection(db).deleteOne({ _id: id });
}

/** Removes every imported or typed sale and buy (not stock awards). */
export async function clearTaxRecords(db: Db): Promise<void> {
  await Promise.all([taxSalesCollection(db).deleteMany({}), taxBuysCollection(db).deleteMany({})]);
}

const PROFILE_ID = "taxes";

/** Filing status, pay and state rate for the estimate. */
export async function getTaxProfile(db: Db): Promise<TaxProfile> {
  const doc = (await appStateCollection(db).findOne({ _id: PROFILE_ID })) as {
    taxes?: unknown;
  } | null;
  return normalizeTaxProfile(doc?.taxes);
}

export async function saveTaxProfile(db: Db, input: unknown): Promise<TaxProfile> {
  const taxes = normalizeTaxProfile(input);
  await appStateCollection(db).updateOne(
    { _id: PROFILE_ID },
    { $set: { taxes, updatedAt: new Date() } as Record<string, unknown> },
    { upsert: true },
  );
  return taxes;
}

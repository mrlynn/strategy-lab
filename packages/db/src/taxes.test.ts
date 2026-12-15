import { MongoMemoryServer } from "mongodb-memory-server";
import { MongoClient, ObjectId, type Db } from "mongodb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parseTaxFile } from "@strategy-lab/shared";
import { ensureCollections } from "./setup";
import {
  addTaxSale,
  clearTaxRecords,
  getTaxProfile,
  importTaxFile,
  listTaxBuys,
  listTaxSales,
  saveTaxProfile,
  updateTaxSale,
} from "./taxes";

let mongod: MongoMemoryServer | undefined;
let client: MongoClient;
let db: Db;

beforeAll(async () => {
  let uri = process.env.MONGODB_TEST_URI;
  if (!uri) {
    mongod = await MongoMemoryServer.create();
    uri = mongod.getUri();
  }
  client = await MongoClient.connect(uri);
  db = client.db(`strategy_lab_taxes_test_${process.pid}`);
  await db.dropDatabase();
  await ensureCollections(db);
}, 120_000);

afterAll(async () => {
  await db?.dropDatabase();
  await client?.close();
  await mongod?.stop();
});

const TRADES = [
  "TransactionDate,TransactionType,SecurityType,Symbol,Quantity,Amount,Price,Commission",
  "01/05/26,Bought,EQ,MSFT,10,-4000,400,0",
  "03/02/26,Sold,EQ,MSFT,-4,1700,425,0",
  "03/02/26,Sold,EQ,MSFT,-4,1700,425,0",
].join("\n");

describe("tax records", () => {
  it("imports a file once, even when it's imported again", async () => {
    await clearTaxRecords(db);
    const p = parseTaxFile(TRADES);
    const first = await importTaxFile(db, p, "trades.csv");
    // Two identical sales on one day are both kept.
    expect(first).toEqual({ salesAdded: 2, buysAdded: 1, duplicates: 0 });
    const again = await importTaxFile(db, p, "trades.csv");
    expect(again).toEqual({ salesAdded: 0, buysAdded: 0, duplicates: 3 });
    expect(await listTaxSales(db)).toHaveLength(2);
    expect((await listTaxBuys(db))[0]).toMatchObject({
      symbol: "MSFT",
      price: 400,
      source: "import",
    });
  });

  it("adds and corrects a typed sale", async () => {
    const id = await addTaxSale(db, {
      symbol: "AAPL",
      account: "My holdings",
      shares: 5,
      acquired: null,
      sold: "2026-04-01",
      proceeds: 1000,
      cost: null,
      washDisallowed: 0,
      termHint: null,
    });
    await updateTaxSale(db, new ObjectId(id), { cost: 600, acquired: "2024-02-01" });
    const s = (await listTaxSales(db)).find((x) => x.id === id)!;
    expect(s).toMatchObject({ cost: 600, acquired: "2024-02-01", source: "manual" });
  });

  it("stores the tax profile", async () => {
    expect((await getTaxProfile(db)).wages).toBeNull();
    await saveTaxProfile(db, { filingStatus: "married", wages: 150000 });
    expect(await getTaxProfile(db)).toMatchObject({ filingStatus: "married", wages: 150000 });
  });
});

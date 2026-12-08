import { MongoMemoryServer } from "mongodb-memory-server";
import { MongoClient, type Db } from "mongodb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parsePortfolioCsv } from "@strategy-lab/shared";
import { ensureCollections } from "./setup";
import {
  addHolding,
  clearHoldings,
  deleteHolding,
  holdingsCollection,
  importHoldings,
  lastHoldingImport,
  listBrokerAccounts,
  listHoldings,
  updateHolding,
} from "./holdings";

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
  db = client.db(`strategy_lab_holdings_test_${process.pid}`);
  await db.dropDatabase();
  await ensureCollections(db);
}, 120_000);

afterAll(async () => {
  await db?.dropDatabase();
  await client?.close();
  await mongod?.stop();
});

// Made-up positions.
const file1 = [
  "Brokerage -1111",
  "Symbol,Qty #,Price Paid $,Last Price $,Value $",
  "AAA,10,5,6,60",
  "BBB,2,50,40,80",
  "CASH,,,,25",
].join("\n");
const file2 = [
  "Brokerage -1111",
  "Symbol,Qty #,Price Paid $,Last Price $,Value $",
  "AAA,12,5.5,7,84",
  "CCC,1,10,11,11",
].join("\n");

describe("holdings", () => {
  it("imports a file, then a newer file replaces that account only", async () => {
    await addHolding(db, { account: "My holdings", symbol: "ZZZ", shares: 3, costPerShare: 2 });
    const s1 = await importHoldings(db, parsePortfolioCsv(file1), "PortfolioDownload.csv");
    expect(s1).toMatchObject({ added: 2, updated: 0, removed: 0, symbols: ["AAA", "BBB"] });
    expect((await listBrokerAccounts(db))[0]).toMatchObject({ name: "Brokerage -1111", cash: 25 });

    const s2 = await importHoldings(db, parsePortfolioCsv(file2), "PortfolioDownload (1).csv");
    expect(s2).toMatchObject({ added: 1, updated: 1, removed: 1 });
    const all = await listHoldings(db);
    expect(all.map((h) => `${h.account}:${h.symbol}:${h.shares}`)).toEqual([
      "Brokerage -1111:AAA:12",
      "Brokerage -1111:CCC:1",
      "My holdings:ZZZ:3",
    ]);
    expect(all[0]!.filePrice).toBe(7);
    expect((await lastHoldingImport(db))!.fileName).toBe("PortfolioDownload (1).csv");
  });

  it("adds typed shares to an existing holding at the average price", async () => {
    await addHolding(db, { account: "My holdings", symbol: "ZZZ", shares: 1, costPerShare: 6 });
    const z = await holdingsCollection(db).findOne({ symbol: "ZZZ" });
    expect(z!.shares).toBe(4);
    expect(z!.costPerShare).toBe(3);
    expect(await updateHolding(db, z!._id, { shares: 5, costPerShare: null })).toBe(true);
    expect((await holdingsCollection(db).findOne({ _id: z!._id }))!.shares).toBe(5);
    expect(await deleteHolding(db, z!._id)).toBe(true);
  });

  it("clears everything", async () => {
    await clearHoldings(db);
    expect(await listHoldings(db)).toEqual([]);
    expect(await listBrokerAccounts(db)).toEqual([]);
  });
});

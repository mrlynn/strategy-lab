import { MongoMemoryServer } from "mongodb-memory-server";
import { MongoClient, ObjectId, type Db } from "mongodb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { RetirementPosition } from "@strategy-lab/shared";
import { ensureCollections } from "./setup";
import {
  deleteRetirementAccount,
  listRetirementAccounts,
  listRetirementStatements,
  retirementSymbols,
  saveRetirementStatement,
} from "./retirement";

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
  db = client.db(`strategy_lab_retirement_test_${process.pid}`);
  await db.dropDatabase();
  await ensureCollections(db);
}, 120_000);

afterAll(async () => {
  await db?.dropDatabase();
  await client?.close();
  await mongod?.stop();
});

// Made-up accounts and amounts.
const account = {
  name: "Demo IRA",
  provider: "Equitable",
  accountType: "traditional-ira" as const,
  product: "Demo annuity",
  isAnnuity: true,
  numberMasked: "••1234",
};

const segment: RetirementPosition = {
  name: "S&P 500 Standard 6 Year -10% Buffer March 05, 2032",
  kind: "segment",
  value: 30_000,
  symbol: null,
  shares: null,
  segment: {
    index: "S&P 500",
    type: "standard",
    years: 6,
    buffer: 0.1,
    cap: 2.5,
    maturity: "2032-03-05",
    startDate: "2026-03-05",
    startIndexValue: 6000,
    invested: 30_000,
  },
};

const fund: RetirementPosition = {
  name: "Demo Index Fund",
  kind: "fund",
  value: 5_000,
  symbol: "VFIAX",
  shares: 10,
  segment: null,
};

const statement = (asOf: string, value: number) => ({
  asOf,
  periodStart: null,
  value,
  cashValue: null,
  contributionsTotal: 30_000,
  contributionsPeriod: null,
  positions: [segment, fund],
  fileName: "demo.pdf",
  source: "pdf" as const,
});

describe("retirement accounts", () => {
  it("adds accounts and statements, replacing same-date statements", async () => {
    const a = await saveRetirementStatement(db, null, account, statement("2026-03-31", 35_000));
    expect(a.replaced).toBe(false);
    const id = new ObjectId(a.accountId);
    await saveRetirementStatement(db, id, account, statement("2026-06-30", 36_000));
    const again = await saveRetirementStatement(db, id, account, statement("2026-06-30", 36_500));
    expect(again.replaced).toBe(true);

    expect(await listRetirementAccounts(db)).toHaveLength(1);
    const list = await listRetirementStatements(db, id);
    expect(list.map((s) => [s.asOf, s.value])).toEqual([
      ["2026-03-31", 35_000],
      ["2026-06-30", 36_500],
    ]);
    expect(await retirementSymbols(db)).toEqual(["SPY", "VFIAX"]);

    await expect(
      saveRetirementStatement(db, new ObjectId(), account, statement("2026-09-30", 1)),
    ).rejects.toThrow(/no longer exists/);

    await deleteRetirementAccount(db, id);
    expect(await listRetirementAccounts(db)).toHaveLength(0);
    expect(await listRetirementStatements(db)).toHaveLength(0);
  });
});

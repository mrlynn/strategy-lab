import { MongoMemoryServer } from "mongodb-memory-server";
import { MongoClient, type Db } from "mongodb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  addMyStocks,
  ensureCollections,
  getMyStock,
  listMyStocks,
  readyMyStockSymbols,
  removeMyStock,
} from "@strategy-lab/db";
import type { CorporateAction, RawBar } from "@strategy-lab/engine";
import { parseTickers } from "@strategy-lab/shared";
import type { AlpacaAsset } from "./data/alpaca";
import { addStocks } from "./services";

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
  db = client.db(`strategy_lab_mystocks_${process.pid}`);
  await db.dropDatabase();
  await ensureCollections(db);
}, 120_000);

afterAll(async () => {
  await db?.dropDatabase();
  await client?.close();
  await mongod?.stop();
});

const bars = (n: number): RawBar[] =>
  Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(2024, 0, 2 + i)).toISOString().slice(0, 10);
    return { date: d, o: 100 + i, h: 101 + i, l: 99 + i, c: 100.5 + i, v: 1000 };
  });

/** Knows AAPL and MSFT (MSFT has no prices), and BTCUSD as crypto. */
const fakeAlpaca = {
  async asset(symbol: string): Promise<AlpacaAsset | null> {
    const known: Record<string, AlpacaAsset> = {
      AAPL: {
        symbol: "AAPL",
        name: "Apple Inc. Common Stock",
        exchange: "NASDAQ",
        class: "us_equity",
        status: "active",
        tradable: true,
      },
      MSFT: {
        symbol: "MSFT",
        name: "Microsoft Corporation Common Stock",
        exchange: "NASDAQ",
        class: "us_equity",
        status: "active",
        tradable: true,
      },
      BTCUSD: {
        symbol: "BTCUSD",
        name: "Bitcoin",
        exchange: "CRYPTO",
        class: "crypto",
        status: "active",
        tradable: true,
      },
    };
    return known[symbol] ?? null;
  },
  async dailyBars(symbols: readonly string[]): Promise<Record<string, RawBar[]>> {
    return Object.fromEntries(symbols.map((s) => [s, s === "AAPL" ? bars(10) : []]));
  },
  async corporateActions(): Promise<CorporateAction[]> {
    return [];
  },
};

describe("parseTickers", () => {
  it("accepts commas, spaces, $ and class shares, and rejects junk", () => {
    expect(parseTickers(" aapl, $msft\nbrk/b  BRK.B goog;; 123 toolongticker")).toEqual({
      symbols: ["AAPL", "MSFT", "BRK.B", "GOOG"],
      invalid: ["123", "toolongticker"],
    });
  });
});

describe("My stocks", () => {
  it("checks tickers, downloads the real ones and records what happened", async () => {
    const now = new Date("2024-02-01T22:00:00Z");
    const todo = await addMyStocks(db, ["AAPL", "MSFT", "ZZZZ", "BTCUSD"], now);
    expect(todo).toEqual(["AAPL", "MSFT", "ZZZZ", "BTCUSD"]);
    expect((await getMyStock(db, "AAPL"))?.status).toBe("checking");

    const report = await addStocks(db, todo, {
      alpaca: fakeAlpaca,
      dataStart: "2016-01-01",
      now,
    });
    expect(report.ready).toEqual(["AAPL"]);
    expect(report.notFound.sort()).toEqual(["BTCUSD", "ZZZZ"]);
    expect(report.failed).toEqual(["MSFT"]);

    const aapl = await getMyStock(db, "AAPL");
    expect(aapl).toMatchObject({
      status: "ready",
      name: "Apple Inc. Common Stock",
      exchange: "NASDAQ",
      firstDate: "2024-01-02",
      lastDate: "2024-01-11",
      bars: 10,
    });
    expect((await getMyStock(db, "ZZZZ"))?.message).toMatch(/spelling/);
    expect((await getMyStock(db, "BTCUSD"))?.message).toMatch(/US stocks and ETFs/);
    expect(await readyMyStockSymbols(db)).toEqual(["AAPL"]);
  });

  it("doesn't requeue a ready ticker but retries a failed one, and removal keeps prices", async () => {
    expect(await addMyStocks(db, ["AAPL", "MSFT"])).toEqual(["MSFT"]);
    expect((await getMyStock(db, "MSFT"))?.status).toBe("checking");
    expect(await removeMyStock(db, "aapl")).toBe(true);
    expect((await listMyStocks(db)).map((s) => s.symbol)).not.toContain("AAPL");
    expect(await db.collection("bars").countDocuments({ "meta.symbol": "AAPL" })).toBe(10);
  });
});

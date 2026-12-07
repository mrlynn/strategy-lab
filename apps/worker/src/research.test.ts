import { MongoMemoryServer } from "mongodb-memory-server";
import { MongoClient, type Db } from "mongodb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  ensureCollections,
  getScreenerState,
  getStockProfile,
  getStockStats,
  insertMissingBars,
  searchSymbolDirectory,
  setScreenerState,
} from "@strategy-lab/db";
import type { CorporateAction, RawBar } from "@strategy-lab/engine";
import type { AlpacaAsset, AlpacaClient } from "./data/alpaca";
import { lookUpStock, refreshScreener, refreshSymbolDirectory } from "./research";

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
  db = client.db(`strategy_lab_research_${process.pid}`);
  await db.dropDatabase();
  await ensureCollections(db);
}, 120_000);

afterAll(async () => {
  await db?.dropDatabase();
  await client?.close();
  await mongod?.stop();
});

function weekdayBars(n: number, price: (i: number) => number): RawBar[] {
  const out: RawBar[] = [];
  const d = new Date(Date.UTC(2024, 0, 1));
  while (out.length < n) {
    if (d.getUTCDay() % 6 !== 0) {
      const p = price(out.length);
      out.push({ date: d.toISOString().slice(0, 10), o: p, h: p, l: p, c: p, v: 1000 });
    }
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

const asset = (symbol: string, name: string): AlpacaAsset => ({
  symbol,
  name,
  exchange: "NASDAQ",
  class: "us_equity",
  status: "active",
  tradable: true,
});

const fakeAlpaca = {
  async assets() {
    return [
      asset("AAPL", "Apple Inc. Common Stock"),
      asset("APLE", "Apple Hospitality REIT, Inc."),
      asset("PINE", "Alpine Income Property Trust"),
      asset("BRK/B", "Berkshire Hathaway Inc. Class B"),
      { ...asset("OLD", "Gone Corp"), status: "inactive" },
    ];
  },
  async asset(symbol: string) {
    return symbol === "ZZZZ" ? null : asset(symbol, `${symbol} Corp`);
  },
  async dailyBars(symbols: readonly string[]): Promise<Record<string, RawBar[]>> {
    return Object.fromEntries(
      symbols.map((s) => [s, weekdayBars(300, (i) => (s === "SPY" ? 400 + i / 10 : 50 + i / 5))]),
    );
  },
  async corporateActions(): Promise<CorporateAction[]> {
    return [];
  },
} as unknown as AlpacaClient;

describe("ticker search", () => {
  it("stores active tickers and finds them by ticker or by name", async () => {
    expect(await refreshSymbolDirectory(db, fakeAlpaca)).toBe(4);
    const byTicker = await searchSymbolDirectory(db, "aap");
    expect(byTicker[0]).toMatchObject({ symbol: "AAPL", sector: "Information Technology" });
    // "apple" matches names at a word start (Alpine doesn't), S&P members first.
    const byName = await searchSymbolDirectory(db, "apple");
    expect(byName.map((r) => r.symbol)).toEqual(["AAPL", "APLE"]);
    expect((await searchSymbolDirectory(db, "brk.b"))[0]?.symbol).toBe("BRK.B");
    expect(await searchSymbolDirectory(db, "(")).toEqual([]);
  });
});

describe("looking up a stock", () => {
  it("downloads prices and SPY, saves a description and works out the numbers", async () => {
    const tiingo = { meta: async () => ({ description: "Makes things." }) };
    const r = await lookUpStock(db, "ACME", {
      alpaca: fakeAlpaca,
      tiingo,
      dataStart: "2016-01-01",
      tradingDate: "2026-12-04",
      now: new Date("2026-12-05T12:00:00Z"),
    });
    expect(r).toMatchObject({ found: true, description: true });
    const profile = await getStockProfile(db, "ACME");
    expect(profile).toMatchObject({ name: "ACME Corp", description: "Makes things." });
    const stats = await getStockStats(db, "ACME");
    expect(stats?.bars).toBe(300);
    expect(stats?.change.y1).toBeGreaterThan(0);
    expect(stats?.spy1y).toBeGreaterThan(0);
    expect(stats?.beta1y).not.toBeNull();
  });

  it("records an unknown ticker without downloading", async () => {
    const r = await lookUpStock(db, "ZZZZ", {
      alpaca: fakeAlpaca,
      dataStart: "2016-01-01",
      tradingDate: "2026-12-04",
    });
    expect(r.found).toBe(false);
    expect((await getStockProfile(db, "ZZZZ"))?.notFound).toBe(true);
  });
});

describe("evening screener pass", () => {
  it("only recomputes numbers until the screener is switched on", async () => {
    await insertMissingBars(
      db,
      "MINE",
      weekdayBars(260, (i) => 20 + i / 20),
      "test",
    );
    const off = await refreshScreener(db, {
      alpaca: fakeAlpaca,
      dataStart: "2016-01-01",
      tradingDate: "2026-12-04",
    });
    expect(off.downloaded).toBe(false);
    expect(await getStockStats(db, "MINE")).not.toBeNull();
    expect(await getStockStats(db, "MSFT")).toBeNull();

    await setScreenerState(db, { enabledAt: new Date() });
    const on = await refreshScreener(db, {
      alpaca: fakeAlpaca,
      dataStart: "2016-01-01",
      tradingDate: "2026-12-04",
    });
    expect(on.downloaded).toBe(true);
    expect(on.statsComputed).toBeGreaterThan(500);
    expect(await getStockStats(db, "MSFT")).not.toBeNull();
    const state = await getScreenerState(db);
    expect(state.count).toBe(on.statsComputed);
    expect(state.asOf).toBeTruthy();
  }, 60_000);
});

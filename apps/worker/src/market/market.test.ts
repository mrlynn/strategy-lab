import { MongoMemoryServer } from "mongodb-memory-server";
import { MongoClient, type Db } from "mongodb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  addMyStocks,
  ensureCollections,
  loadEarnings,
  loadMarketSeries,
  loadMarketStatus,
  saveMarketSeries,
} from "@strategy-lab/db";
import { DEFAULT_SETTINGS } from "@strategy-lab/shared";
import type { WorkerEnv } from "../env";
import { refreshMarket } from "./refresh";
import { fetchEarnings } from "./sources";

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
  db = client.db(`strategy_lab_market_${process.pid}`);
  await db.dropDatabase();
  await ensureCollections(db);
}, 120_000);

afterAll(async () => {
  await db?.dropDatabase();
  await client?.close();
  await mongod?.stop();
});

const env = (over: Partial<WorkerEnv> = {}): WorkerEnv => ({
  workerId: "test",
  pollMs: 1000,
  universe: [],
  dataStart: "2016-01-01",
  ...over,
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("refreshMarket", () => {
  it("saves FRED series and Bitcoin, notes failures in plain words, and skips what has no key", async () => {
    const asked: string[] = [];
    const fakeFetch = (async (input: string | URL) => {
      const url = String(input);
      asked.push(url);
      if (url.includes("fredgraph.csv")) {
        const id = new URL(url).searchParams.get("id")!;
        if (id === "DTWEXBGS") return new Response("oops", { status: 500 });
        return new Response(`observation_date,${id}\n2026-12-07,10\n2026-12-08,.\n2026-12-08,11\n`);
      }
      if (url.includes("/crypto/us/bars"))
        return json({
          bars: {
            "BTC/USD": [
              { t: "2026-12-07T00:00:00Z", c: 90000 },
              { t: "2026-12-08T00:00:00Z", c: 92000 },
            ],
          },
          next_page_token: null,
        });
      throw new Error(`unexpected ${url}`);
    }) as typeof fetch;

    const report = await refreshMarket(db, env(), DEFAULT_SETTINGS, {
      now: new Date("2026-12-09T12:00:00Z"),
      fetchImpl: fakeFetch,
    });
    expect(report.fred.DGS10).toBe(2);
    expect(report.crypto["BTC/USD"]).toBe(2);
    expect(report.earnings).toBeNull();
    expect(report.problems).toContain(
      "Broad US dollar index, because the Federal Reserve's data site didn't answer",
    );
    expect(report.problems.some((p) => /no Alpaca keys/.test(p))).toBe(true);
    // No raw source codes reach the hub.
    expect(report.problems.join(" ")).not.toMatch(/FRED [A-Z]|fetch failed|HTTP/);
    // A year and a bit of history, so the month view and the AI have enough.
    expect(asked.find((u) => u.includes("id=DGS10"))).toContain("cosd=2025-09-05");

    const s = await loadMarketSeries(db, ["fred:DGS10", "crypto:BTC/USD"]);
    expect(s.get("fred:DGS10")).toEqual([
      { date: "2026-12-07", value: 10 },
      { date: "2026-12-08", value: 11 },
    ]);
    expect(s.get("crypto:BTC/USD")?.at(-1)).toEqual({ date: "2026-12-08", value: 92000 });
    const status = await loadMarketStatus(db);
    expect(status?.earningsSource).toBe("none");
    expect(status?.problems.length).toBe(report.problems.length);
  });

  it("merges new points into a series and keeps only the newest", async () => {
    await saveMarketSeries(db, "fred:X", [
      { date: "2026-01-01", value: 1 },
      { date: "2026-01-02", value: 2 },
    ]);
    await saveMarketSeries(
      db,
      "fred:X",
      [
        { date: "2026-01-02", value: 2.5 },
        { date: "2026-01-03", value: 3 },
      ],
      new Date(),
      2,
    );
    expect((await loadMarketSeries(db, ["fred:X"])).get("fred:X")).toEqual([
      { date: "2026-01-02", value: 2.5 },
      { date: "2026-01-03", value: 3 },
    ]);
  });

  it("asks Finnhub about your stocks (not funds) when there's a key", async () => {
    await addMyStocks(db, ["NVDA", "SPY"]);
    const asked: string[] = [];
    const fakeFetch = (async (input: string | URL) => {
      const url = String(input);
      if (url.includes("finnhub.io")) {
        const sym = new URL(url).searchParams.get("symbol")!;
        asked.push(sym);
        return json({
          earningsCalendar: [
            {
              symbol: sym,
              date: "2026-12-17",
              hour: "amc",
              epsEstimate: 1.1,
              quarter: 4,
              year: 2026,
            },
          ],
        });
      }
      if (url.includes("fredgraph.csv")) return new Response("observation_date,X\n");
      return json({ bars: {}, next_page_token: null });
    }) as typeof fetch;
    const report = await refreshMarket(db, env({ finnhubKey: "k" }), DEFAULT_SETTINGS, {
      now: new Date("2026-12-09T12:00:00Z"),
      fetchImpl: fakeFetch,
    });
    expect(asked).toEqual(["NVDA"]);
    expect(report.earnings).toBe(1);
    const e = await loadEarnings(db);
    expect(e?.items).toEqual([
      { symbol: "NVDA", date: "2026-12-17", hour: "amc", epsEstimate: 1.1, quarter: 4, year: 2026 },
    ]);
  }, 20_000);

  it("drops duplicate earnings lines", async () => {
    const fakeFetch = (async () =>
      json({
        earningsCalendar: [
          { symbol: "aapl", date: "2027-01-28", hour: "amc" },
          { symbol: "AAPL", date: "2027-01-28", hour: "amc" },
          { symbol: "AAPL", date: "bad" },
        ],
      })) as typeof fetch;
    const out = await fetchEarnings("k", ["AAPL"], "2027-01-01", "2027-02-01", fakeFetch);
    expect(out).toHaveLength(1);
    expect(out[0]!.symbol).toBe("AAPL");
  }, 10_000);
});

import { MongoMemoryServer } from "mongodb-memory-server";
import { MongoClient, type Db } from "mongodb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  addMyStocks,
  createPot,
  dailySignalsCollection,
  ensureCollections,
  followVersion,
  getPot,
  getStrategyVersion,
  insertMissingBars,
  latestDailySignals,
  listFollows,
  saveStrategyVersion,
  setLongTerm,
  updateMyStock,
} from "@strategy-lab/db";
import { TREND_FILTER_EXAMPLE, aggressiveSpec, type RawBar } from "@strategy-lab/engine";
import { dailyUpdate } from "./daily";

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
  db = client.db(`strategy_lab_daily_${process.pid}`);
  await db.dropDatabase();
  await ensureCollections(db);
}, 120_000);

afterAll(async () => {
  await db?.dropDatabase();
  await client?.close();
  await mongod?.stop();
});

function weekdays(n: number, from = Date.UTC(2022, 0, 3)): string[] {
  const out: string[] = [];
  const d = new Date(from);
  while (out.length < n) {
    if (d.getUTCDay() % 6 !== 0) out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

const make = (seed: number): RawBar[] =>
  weekdays(600).map((date, i) => {
    const c = 100 + 15 * Math.sin((i + seed * 11) / 30) + i * 0.05 + 4 * Math.sin(i / 4 + seed);
    return { date, o: c - 0.3, h: c + 1, l: c - 1, c, v: 1_000_000 };
  });

const FUNDS = ["SPY", "QQQ", "IWM", "XLK", "XLF", "XLE", "XLV", "XLI", "XLP", "XLY", "XLU", "XLB"];
const now = new Date("2024-12-31T23:00:00Z");

describe("daily update", () => {
  it("reads followed rules and runs pots forward from their start date", async () => {
    for (const [k, s] of FUNDS.entries()) await insertMissingBars(db, s, make(k), "test", now);
    const lastDate = make(0).at(-1)!.date;

    // Follow the SPY trend filter; mark SPY as a long-term holding.
    await addMyStocks(db, ["SPY"]);
    await updateMyStock(db, "SPY", { status: "ready" });
    await setLongTerm(db, "SPY", true);
    const saved = await saveStrategyVersion(db, { name: "Trend", spec: TREND_FILTER_EXAMPLE });
    const version = (await getStrategyVersion(db, saved.versionId))!;
    await followVersion(db, version);

    // A pot that started 40 trading days before the end of the data.
    const startDate = make(0).at(-40)!.date;
    const mom = await saveStrategyVersion(db, {
      name: "Momentum",
      spec: aggressiveSpec("momentum-rotation"),
    });
    const potId = await createPot(db, {
      name: "Test pot",
      amount: 10_000,
      startDate,
      sleeves: [
        {
          strategyId: mom.strategyId.toHexString(),
          strategyVersionId: mom.versionId.toHexString(),
          strategyVersion: 1,
          name: "Momentum",
          weight: 60,
        },
        {
          strategyId: saved.strategyId.toHexString(),
          strategyVersionId: saved.versionId.toHexString(),
          strategyVersion: 1,
          name: "Trend",
          weight: 40,
        },
      ],
    });

    const report = await dailyUpdate(db, { now });
    expect(report.follows).toEqual([{ name: "Trend", asOf: lastDate }]);
    expect(report.pots[0]).toEqual({ name: "Test pot", asOf: lastDate });

    const [today] = await latestDailySignals(db);
    expect(today!.latest!.rows).toHaveLength(1);
    const row = today!.latest!.rows[0]!;
    expect(row.symbol).toBe("SPY");
    expect(row.longTerm).toBe(true);
    expect(["buy", "sell", "hold", "wait"]).toContain(row.action);
    expect(today!.latest!.trust.benchmark).toBe("SPY");

    const pot = (await getPot(db, potId))!;
    const snap = pot.latest!;
    expect(snap.firstDay).toBe(startDate);
    expect(snap.curve).toHaveLength(40);
    expect(snap.sleeves.map((s) => s.start)).toEqual([6000, 4000]);
    // Value adds up: cash plus positions.
    const held = snap.positions.reduce((a, p) => a + p.value, 0);
    expect(snap.cash + held).toBeCloseTo(snap.value, 6);
    // Nothing before the start date was traded.
    for (const t of snap.recentTrades) expect(t.entryDate > startDate).toBe(true);

    // Same evening again: same answer, one stored reading per day.
    await dailyUpdate(db, { now });
    const again = (await getPot(db, potId))!.latest!;
    expect(again.value).toBe(snap.value);
    const follow = (await listFollows(db))[0]!;
    expect(await dailySignalsCollection(db).countDocuments({ followId: follow._id })).toBe(1);
  });
});

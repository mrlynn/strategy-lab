import { MongoMemoryServer } from "mongodb-memory-server";
import { MongoClient, type Db } from "mongodb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  backtestRunsCollection,
  deleteIncompleteBars,
  ensureCollections,
  insertMissingBars,
  loadBars,
  saveStrategyVersion,
  tradesCollection,
  upsertCorporateActions,
} from "@strategy-lab/db";
import { SMA_CROSS_EXAMPLE, type RawBar } from "@strategy-lab/engine";
import { runStoredBacktest } from "./services";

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
  db = client.db(`strategy_lab_services_${process.pid}`);
  await db.dropDatabase();
  await ensureCollections(db);
}, 120_000);

afterAll(async () => {
  await db?.dropDatabase();
  await client?.close();
  await mongod?.stop();
});

function weekdays(n: number, from = Date.UTC(2019, 0, 1)): string[] {
  const out: string[] = [];
  const d = new Date(from);
  while (out.length < n) {
    if (d.getUTCDay() % 6 !== 0) out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

const series: RawBar[] = weekdays(400).map((date, i) => {
  const c = 300 + 30 * Math.sin(i / 25) + i * 0.1;
  return { date, o: c - 0.5, h: c + 1, l: c - 1.5, c, v: 1_000_000 };
});

describe("stored data and runs", () => {
  it("stores bars once, honours the snapshot date, and runs a saved strategy end to end", async () => {
    const t1 = new Date("2026-01-01T00:00:00Z");
    expect(await insertMissingBars(db, "SPY", series.slice(0, 300), "test", t1)).toBe(300);
    const t2 = new Date("2026-02-01T00:00:00Z");
    // Rerunning with overlap only adds the new days.
    expect(await insertMissingBars(db, "SPY", series, "test", t2)).toBe(100);
    await upsertCorporateActions(
      db,
      [{ symbol: "SPY", exDate: series[200]!.date, type: "dividend", amount: 1.5 }],
      t1,
    );
    expect(
      await upsertCorporateActions(
        db,
        [{ symbol: "SPY", exDate: series[200]!.date, type: "dividend", amount: 1.5 }],
        t2,
      ),
    ).toBe(0);

    const asOfT1 = await loadBars(db, ["SPY"], { to: "2030-01-01" }, t1);
    expect(asOfT1.SPY).toHaveLength(300);
    const asOfT2 = await loadBars(db, ["SPY"], { to: "2030-01-01" }, t2);
    expect(asOfT2.SPY).toEqual(series);

    const saved = await saveStrategyVersion(db, { name: "SMA test", spec: SMA_CROSS_EXAMPLE });
    expect(saved.version).toBe(1);
    const again = await saveStrategyVersion(db, {
      name: "SMA test",
      spec: { ...SMA_CROSS_EXAMPLE },
    });
    expect(again).toMatchObject({ version: 1, created: false });
    const changed = await saveStrategyVersion(db, {
      name: "SMA test",
      spec: { ...SMA_CROSS_EXAMPLE, costs: { commission: { perTrade: 0 }, slippageBps: 10 } },
    });
    expect(changed).toMatchObject({ version: 2, created: true });

    const payload = {
      strategyVersionId: saved.versionId.toHexString(),
      range: { start: series[0]!.date, end: series.at(-1)!.date },
      snapshotAsOf: t2.toISOString(),
    };
    const a = await runStoredBacktest(db, payload, { now: t2 });
    const b = await runStoredBacktest(db, payload, { now: t2 });
    expect(a.result.trades.length).toBeGreaterThan(0);
    // Reproducible: same version + same snapshot -> same trades.
    expect(b.result.trades).toEqual(a.result.trades);

    const run = await backtestRunsCollection(db).findOne({ _id: a.runId });
    expect(run).toMatchObject({
      strategyVersion: 1,
      contentHash: expect.stringMatching(/^sha256:/),
      status: "complete",
    });
    expect(await tradesCollection(db).countDocuments({ runId: a.runId })).toBe(
      a.result.trades.length,
    );

    // An older snapshot sees less data, so its run ends earlier.
    const old = await runStoredBacktest(
      db,
      { ...payload, snapshotAsOf: t1.toISOString() },
      { now: t2 },
    );
    expect(old.result.range.end).toBe(series[299]!.date);
  });

  it("replaces a bar saved while its day was still trading", async () => {
    const bar = { date: "2026-12-07", o: 680, h: 685, l: 679, c: 682, v: 12_900_000 };
    // 11:32 AM New York time, market open.
    await insertMissingBars(db, "QQQ", [bar], "test", new Date("2026-12-07T16:32:00Z"));
    await insertMissingBars(
      db,
      "QQQ",
      [{ ...bar, date: "2026-12-04" }],
      "test",
      new Date("2026-12-07T16:32:00Z"),
    );
    const removed = await deleteIncompleteBars(db, ["QQQ"]);
    expect(removed).toEqual([{ symbol: "QQQ", date: "2026-12-07" }]);
    const left = await loadBars(db, ["QQQ"], { to: "2030-01-01" }, new Date("2030-01-01"));
    expect(left.QQQ!.map((b) => b.date)).toEqual(["2026-12-04"]);
  });
});

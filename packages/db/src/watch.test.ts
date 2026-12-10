import { MongoMemoryServer } from "mongodb-memory-server";
import { MongoClient, type Db } from "mongodb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ensureCollections } from "./setup";
import { insertMissingBars } from "./market-data";
import {
  activeAlertSymbols,
  activeLiveAlerts,
  addAlert,
  addAlertEvent,
  alertEventsSince,
  describeAlert,
  fireLiveAlert,
  rearmAlert,
  addNote,
  alertHit,
  checkAlerts,
  listAlerts,
  listNotes,
  markAlertsSeen,
  unseenTriggeredAlerts,
} from "./watch";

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
  db = client.db(`strategy_lab_watch_test_${process.pid}`);
  await db.dropDatabase();
  await ensureCollections(db);
}, 120_000);

afterAll(async () => {
  await db?.dropDatabase();
  await client?.close();
  await mongod?.stop();
});

const bar = (date: string, c: number) => ({ date, o: c, h: c, l: c, c, v: 1000 });

describe("price alerts and notes", () => {
  it("knows which side of the price fires", () => {
    expect(alertHit("above", 100, 100)).toBe(true);
    expect(alertHit("above", 100, 99.99)).toBe(false);
    expect(alertHit("below", 100, 95)).toBe(true);
  });

  it("fires only on closes after the alert was set, once", async () => {
    const ingested = new Date("2026-01-01T00:00:00Z");
    await insertMissingBars(
      db,
      "ABC",
      [
        bar("2026-03-02", 90),
        bar("2026-03-03", 100),
        bar("2026-03-04", 104),
        bar("2026-03-05", 98),
      ],
      "test",
      ingested,
    );
    const now = new Date("2026-03-06T00:00:00Z");
    // Set after the 90 close: the old 90 must not count.
    await addAlert(
      db,
      { symbol: "ABC", direction: "below", price: 95, afterDate: "2026-03-02" },
      now,
    );
    await addAlert(
      db,
      { symbol: "ABC", direction: "above", price: 103, afterDate: "2026-03-02" },
      now,
    );
    await addAlert(
      db,
      { symbol: "ABC", direction: "above", price: 200, afterDate: "2026-03-02" },
      now,
    );
    expect(await activeAlertSymbols(db)).toEqual(["ABC"]);

    const fired = await checkAlerts(db, now);
    expect(fired.map((a) => [a.direction, a.price, a.triggeredDate])).toEqual([
      ["above", 103, "2026-03-04"],
    ]);
    expect(await checkAlerts(db, now)).toEqual([]);
    expect((await unseenTriggeredAlerts(db)).length).toBe(1);
    await markAlertsSeen(db, now);
    expect(await unseenTriggeredAlerts(db)).toEqual([]);
    expect((await listAlerts(db, "ABC")).filter((a) => a.status === "active")).toHaveLength(2);
  });

  it("stores notes by day", async () => {
    await addNote(db, { symbol: "ABC", date: "2026-03-04", text: "Earnings beat" });
    await addNote(db, { symbol: "ABC", date: "2026-03-02", text: "Bought 10" });
    expect((await listNotes(db, "ABC")).map((n) => n.text)).toEqual(["Bought 10", "Earnings beat"]);
  });
});

describe("live alerts and the pop-up feed", () => {
  it("fires a live alert once, adds one pop-up, and can be turned back on", async () => {
    const id = await addAlert(db, {
      symbol: "LIVE",
      kind: "move",
      direction: "below",
      price: 999,
      pct: 0.03,
      afterDate: "2026-12-09",
    });
    const before = new Date(Date.now() - 1000);
    const [a] = (await activeLiveAlerts(db)).filter((x) => x._id.equals(id));
    expect(a).toMatchObject({ kind: "move", when: "live", price: 0, pct: 0.03 });
    expect(describeAlert(a!)).toBe("LIVE is down 3.0% or more on the day");
    expect(await fireLiveAlert(db, a!, 96.5, "It was $96.50.")).toBe(true);
    expect(await fireLiveAlert(db, a!, 96.4, "again")).toBe(false);
    const events = (await alertEventsSince(db, before)).filter((e) => e.symbol === "LIVE");
    expect(events).toHaveLength(1);
    expect(events[0]!.body).toBe("It was $96.50.");

    await rearmAlert(db, id, "2026-12-10");
    const again = (await activeLiveAlerts(db)).find((x) => x._id.equals(id));
    expect(again?.triggeredAt).toBeUndefined();
  });

  it("nightly checks leave day-only alerts alone", async () => {
    await addAlert(db, {
      symbol: "VWAPX",
      kind: "vwap",
      direction: "above",
      price: 0,
      afterDate: "2026-01-01",
    });
    const fired = await checkAlerts(db);
    expect(fired.some((f) => f.symbol === "VWAPX")).toBe(false);
  });

  it("drops duplicate pop-ups by key", async () => {
    const e = { kind: "loss-limit" as const, title: "t", body: "b", dedupeKey: "loss:hit:x" };
    expect(await addAlertEvent(db, e)).toBe(true);
    expect(await addAlertEvent(db, e)).toBe(false);
  });
});

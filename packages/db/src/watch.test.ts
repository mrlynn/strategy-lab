import { MongoMemoryServer } from "mongodb-memory-server";
import { MongoClient, type Db } from "mongodb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ensureCollections } from "./setup";
import { insertMissingBars } from "./market-data";
import {
  activeAlertSymbols,
  addAlert,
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

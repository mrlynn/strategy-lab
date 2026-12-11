import { MongoMemoryServer } from "mongodb-memory-server";
import { MongoClient, type Db } from "mongodb";
import { DEFAULT_SETTINGS } from "@strategy-lab/shared";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { appStateCollection, jobsCollection } from "./collections";
import { clearOldJobs } from "./jobs";
import { followedNewsSymbols } from "./news";
import { getAppSettings, resetSettingsSection, saveSettingsSection } from "./settings";
import { ensureCollections } from "./setup";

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
  db = client.db(`strategy_lab_settings_test_${process.pid}`);
  await db.dropDatabase();
  await ensureCollections(db);
});

afterAll(async () => {
  await db?.dropDatabase();
  await client?.close();
  await mongod?.stop();
});

beforeEach(async () => {
  await appStateCollection(db).deleteMany({});
  await db.collection("my_stocks").deleteMany({});
  await jobsCollection(db).deleteMany({});
});

describe("app settings", () => {
  it("starts with the defaults", async () => {
    expect(await getAppSettings(db)).toEqual(DEFAULT_SETTINGS);
  });

  it("saves one section without touching the others, cleaned", async () => {
    await saveSettingsSection(db, "testing", { ...DEFAULT_SETTINGS.testing, benchmark: "qqq" });
    const s = await saveSettingsSection(db, "ai", { model: "qwen4:latest", think: "yes" });
    expect(s.testing.benchmark).toBe("QQQ");
    expect(s.ai).toEqual({
      model: "qwen4:latest",
      think: false,
      answerLength: "normal",
      quickTake: true,
      quickModel: null,
      briefing: true,
      cloud: { provider: "off", monthlyCap: 5, hideAmounts: true },
    });
    expect(s.news).toEqual(DEFAULT_SETTINGS.news);
  });

  it("resets a section", async () => {
    await saveSettingsSection(db, "politicians", { ...DEFAULT_SETTINGS.politicians, house: false });
    const s = await resetSettingsSection(db, "politicians");
    expect(s.politicians).toEqual(DEFAULT_SETTINGS.politicians);
  });
});

describe("news include switches", () => {
  it("leaves out groups that are switched off", async () => {
    await db.collection("my_stocks").insertMany([{ symbol: "AAPL" }, { symbol: "MSFT" }]);
    expect(await followedNewsSymbols(db)).toEqual(["AAPL", "MSFT"]);
    expect(
      await followedNewsSymbols(db, new Date(), {
        ...DEFAULT_SETTINGS.news.include,
        myStocks: false,
      }),
    ).toEqual([]);
  });
});

describe("clearOldJobs", () => {
  it("keeps the last week and anything still running", async () => {
    const now = new Date("2026-12-08T12:00:00Z");
    const old = new Date("2026-11-20T12:00:00Z");
    const recent = new Date("2026-12-06T12:00:00Z");
    const base = { type: "echo", payload: {}, attempts: 1, maxAttempts: 1, createdAt: old };
    await jobsCollection(db).insertMany([
      { ...base, status: "complete", finishedAt: old },
      { ...base, status: "failed", finishedAt: old },
      { ...base, status: "complete", finishedAt: recent },
      { ...base, status: "queued" },
    ] as never);
    expect(await clearOldJobs(db, now)).toBe(2);
    expect(await jobsCollection(db).countDocuments({})).toBe(2);
  });
});

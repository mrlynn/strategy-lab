import { MongoMemoryServer } from "mongodb-memory-server";
import { MongoClient, type Db } from "mongodb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createPairingCode,
  explainMessagesError,
  signOutPhones,
  redeemPairingCode,
} from "./notify";
import { getAppSettings } from "./settings";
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
  db = client.db(`strategy_lab_notify_test_${process.pid}`);
  await db.dropDatabase();
  await ensureCollections(db);
});

afterAll(async () => {
  await db?.dropDatabase();
  await client?.close();
  await mongod?.stop();
});

describe("pairing codes", () => {
  it("work once", async () => {
    const { code } = await createPairingCode(db, "Michael");
    expect(await redeemPairingCode(db, code)).toEqual({ name: "Michael" });
    expect(await redeemPairingCode(db, code)).toBeNull();
  });
  it("stop working after five minutes", async () => {
    const t = new Date("2026-12-14T12:00:00Z");
    const { code } = await createPairingCode(db, "Michael", t);
    expect(await redeemPairingCode(db, code, new Date(t.getTime() + 6 * 60_000))).toBeNull();
    // ...and are used up by the late try.
    expect(await redeemPairingCode(db, code, t)).toBeNull();
  });
  it("are replaced by a newer code, and wrong ones fail", async () => {
    const first = await createPairingCode(db, "Michael");
    const second = await createPairingCode(db, "Michael");
    expect(await redeemPairingCode(db, "x".repeat(32))).toBeNull();
    expect(await redeemPairingCode(db, first.code)).toBeNull();
    expect(await redeemPairingCode(db, second.code)).not.toBeNull();
  });
  it("only keeps a hash of the code", async () => {
    const { code } = await createPairingCode(db, "Michael");
    const raw = JSON.stringify(
      await db.collection("app_state").findOne({ _id: "phone-pairing" as never }),
    );
    expect(raw).not.toContain(code);
  });
});

describe("signOutPhones", () => {
  it("moves the phone sign-in number on", async () => {
    const before = (await getAppSettings(db)).phone.pairGen;
    expect(await signOutPhones(db)).toBe(before + 1);
    expect((await getAppSettings(db)).phone).toEqual({
      on: false,
      port: 3100,
      pairGen: before + 1,
    });
  });
});

describe("explainMessagesError", () => {
  it("says what to do about the Mac's permission prompt", () => {
    expect(
      explainMessagesError(
        "execution error: Not authorized to send Apple events to Messages. (-1743)",
      ),
    ).toMatch(/Privacy & Security > Automation/);
  });
});

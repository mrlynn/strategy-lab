import { MongoMemoryServer } from "mongodb-memory-server";
import { MongoClient, type Db } from "mongodb";
import {
  addAlertEvent,
  ensureCollections,
  getNotifyState,
  saveSettingsSection,
} from "@strategy-lab/db";
import { DEFAULT_NOTIFY, type NotifySettings } from "@strategy-lab/shared";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PhoneNotifier } from "./notify";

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
  db = client.db(`strategy_lab_notifier_test_${process.pid}`);
});

afterAll(async () => {
  await db?.dropDatabase();
  await client?.close();
  await mongod?.stop();
});

let sent: string[];
const notifier = () =>
  new PhoneNotifier(
    db,
    async (_n, text) => {
      sent.push(text);
      return [{ ok: true }];
    },
    () => {},
    false,
  );

const ON: NotifySettings = {
  ...DEFAULT_NOTIFY,
  on: true,
  ntfy: { on: true, server: "https://ntfy.sh", topic: "t" },
};
// Midday, so "quiet at night" never gets in the way unless a test wants it.
const at = (h: number, m = 0) => new Date(2026, 11, 14, h, m);

beforeEach(async () => {
  await db.dropDatabase();
  await ensureCollections(db);
  sent = [];
});

describe("PhoneNotifier", () => {
  it("sends nothing while switched off, and doesn't catch up later", async () => {
    const n = notifier();
    await n.tick(at(12));
    await addAlertEvent(db, {
      kind: "alert",
      title: "NVDA closed above $140.00",
      body: "",
      at: at(12, 1),
    });
    expect(await n.tick(at(12, 2))).toBe("off");
    await saveSettingsSection(db, "notify", ON);
    expect(await n.tick(at(12, 3))).toBe("nothing");
    expect(sent).toEqual([]);
  });

  it("sends each new alert once, as one line", async () => {
    await saveSettingsSection(db, "notify", ON);
    const n = notifier();
    await n.tick(at(12)); // first look: sets the bookmark
    await addAlertEvent(db, {
      kind: "alert",
      title: "NVDA closed above $140.00",
      body: "x",
      at: at(12, 1),
    });
    expect(await n.tick(at(12, 2))).toBe("sent");
    expect(await n.tick(at(12, 3))).toBe("nothing");
    expect(sent).toEqual(["Strategy Lab: NVDA closed above $140.00"]);
    expect((await getNotifyState(db)).lastError).toBeNull();
  });

  it("hides amounts, skips kinds that are off, and bundles a burst", async () => {
    await saveSettingsSection(db, "notify", {
      ...ON,
      hideAmounts: true,
      what: { ...ON.what, lossLimit: false },
    });
    const n = notifier();
    await n.tick(at(12));
    await addAlertEvent(db, {
      kind: "loss-limit",
      title: "Down $500 today",
      body: "",
      at: at(12, 1),
    });
    for (const s of ["A", "B", "C"])
      await addAlertEvent(db, {
        kind: "alert",
        title: `${s} closed above $1.00`,
        body: "",
        at: at(12, 1),
      });
    await n.tick(at(12, 2));
    expect(sent).toEqual([
      "Strategy Lab: 3 new alerts: A closed above $•••; B closed above $•••; C closed above $•••",
    ]);
  });

  it("holds messages at night and sends them in the morning", async () => {
    await saveSettingsSection(db, "notify", ON);
    const n = notifier();
    await n.tick(at(21));
    await addAlertEvent(db, {
      kind: "signal",
      title: '"Trend" says buy SPY at the next open',
      body: "",
      at: new Date(2026, 11, 14, 22, 30),
    });
    expect(await n.tick(new Date(2026, 11, 14, 23, 0))).toBe("quiet");
    expect(await n.tick(new Date(2026, 11, 15, 7, 1))).toBe("sent");
    expect(sent).toHaveLength(1);
  });

  it("keeps to the hourly limit", async () => {
    await saveSettingsSection(db, "notify", { ...ON, maxPerHour: 4 });
    const n = notifier();
    await n.tick(at(12));
    for (let i = 0; i < 6; i++) {
      await addAlertEvent(db, { kind: "alert", title: `X${i}`, body: "", at: at(12, 1 + i) });
      await n.tick(at(12, 1 + i));
    }
    expect(sent).toHaveLength(4);
    // An hour after the first ones, the held alerts go out.
    await n.tick(at(13, 5));
    expect(sent.slice(4)).toEqual(["Strategy Lab: X4", "Strategy Lab: X5"]);
  });
});

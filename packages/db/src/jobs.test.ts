import { MongoMemoryServer } from "mongodb-memory-server";
import { MongoClient, type Db } from "mongodb";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ensureCollections } from "./setup";
import {
  claimNextJob,
  completeJob,
  enqueueJob,
  failJob,
  recoverExpiredJobs,
  renewLease,
  retryFailedJob,
} from "./jobs";
import { jobsCollection } from "./collections";

let mongod: MongoMemoryServer | undefined;
let client: MongoClient;
let db: Db;

// Uses an in-memory mongod by default. Set MONGODB_TEST_URI to run against a
// server you already have (never point it at a database you care about).
beforeAll(async () => {
  let uri = process.env.MONGODB_TEST_URI;
  if (!uri) {
    mongod = await MongoMemoryServer.create();
    uri = mongod.getUri();
  }
  client = await MongoClient.connect(uri);
  db = client.db(`strategy_lab_test_${process.pid}`);
  await db.dropDatabase();
  await ensureCollections(db);
}, 120_000);

afterAll(async () => {
  await db?.dropDatabase();
  await client?.close();
  await mongod?.stop();
});

beforeEach(async () => {
  await jobsCollection(db).deleteMany({});
});

const echo = { steps: 1, stepMs: 1 };

describe("job queue", () => {
  it("creates every collection, with bars as a time series", async () => {
    const infos = await db.listCollections().toArray();
    const bars = infos.find((c) => c.name === "bars");
    expect(bars?.type).toBe("timeseries");
    const again = await ensureCollections(db);
    expect(again.created).toEqual([]);
  });

  it("claims the oldest job first and only once", async () => {
    const t0 = new Date("2026-01-01T00:00:00Z");
    const first = await enqueueJob(db, "echo", echo, { now: t0 });
    await enqueueJob(db, "echo", echo, { now: new Date(t0.getTime() + 1000) });

    const [a, b, c] = await Promise.all([
      claimNextJob(db, "w1"),
      claimNextJob(db, "w2"),
      claimNextJob(db, "w3"),
    ]);
    const claimed = [a, b, c].filter((j) => j !== null);
    expect(claimed).toHaveLength(2);
    expect(new Set(claimed.map((j) => j!._id.toHexString())).size).toBe(2);
    const oldest = claimed.find((j) => j!._id.equals(first.id));
    expect(oldest?.attempts).toBe(1);
  });

  it("dedupes scheduled jobs by key", async () => {
    const a = await enqueueJob(
      db,
      "refresh-bars",
      { tradingDate: "2026-12-07" },
      { dedupeKey: "refresh:2026-12-07" },
    );
    const b = await enqueueJob(
      db,
      "refresh-bars",
      { tradingDate: "2026-12-07" },
      { dedupeKey: "refresh:2026-12-07" },
    );
    expect(a.created).toBe(true);
    expect(b.created).toBe(false);
    expect(b.id.equals(a.id)).toBe(true);
  });

  it("only the owning worker can renew, complete or fail a job", async () => {
    await enqueueJob(db, "echo", echo);
    const job = (await claimNextJob(db, "w1"))!;
    expect(await renewLease(db, job._id, "w2")).toBe(false);
    expect(await failJob(db, job._id, "w2", "nope")).toBe(false);
    expect(await renewLease(db, job._id, "w1")).toBe(true);
    expect(await completeJob(db, job._id, "w1", { ok: true })).toBe(true);
    const done = await jobsCollection(db).findOne({ _id: job._id });
    expect(done?.status).toBe("complete");
    expect(done?.progress?.percent).toBe(100);
  });

  it("requeues expired leases, then fails after max attempts", async () => {
    await enqueueJob(db, "echo", echo, { maxAttempts: 2 });
    const t0 = new Date();
    const later = (ms: number) => new Date(t0.getTime() + ms);

    const first = (await claimNextJob(db, "w1", 1000, t0))!;
    expect(await recoverExpiredJobs(db, later(500))).toEqual({ requeued: 0, failed: 0 });
    expect(await recoverExpiredJobs(db, later(2000))).toEqual({ requeued: 1, failed: 0 });

    // The old worker lost the job and can no longer finish it.
    expect(await completeJob(db, first._id, "w1")).toBe(false);

    const second = (await claimNextJob(db, "w2", 1000, later(3000)))!;
    expect(second.attempts).toBe(2);
    expect(await recoverExpiredJobs(db, later(5000))).toEqual({ requeued: 0, failed: 1 });
    const final = await jobsCollection(db).findOne({ _id: first._id });
    expect(final?.status).toBe("failed");
  });

  it("tries a failed scheduled job again after a rest, up to a limit", async () => {
    const dedupeKey = "refresh-bars:2026-12-22";
    await enqueueJob(db, "refresh-bars", { tradingDate: "2026-12-22" }, { dedupeKey });
    const later = (min: number) => new Date(Date.now() + min * 60_000);
    expect(await retryFailedJob(db, dedupeKey, { now: later(60) })).toBe(false); // Still queued.

    const job = (await claimNextJob(db, "w1"))!;
    await failJob(db, job._id, "w1", "fetch failed");
    expect(await retryFailedJob(db, dedupeKey, { now: later(5) })).toBe(false); // Too soon.
    expect(await retryFailedJob(db, dedupeKey, { now: later(20) })).toBe(true);
    const again = (await claimNextJob(db, "w1"))!;
    expect(again._id.equals(job._id)).toBe(true);
    expect(again.attempts).toBe(2);
    expect(again.error).toBeUndefined();

    await failJob(db, job._id, "w1", "fetch failed");
    expect(await retryFailedJob(db, dedupeKey, { now: later(20), maxRuns: 2 })).toBe(false);
  });
});

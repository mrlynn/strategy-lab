import { ObjectId, type Db } from "mongodb";
import type { JobPayloads, JobType } from "@strategy-lab/shared";
import { jobsCollection, type JobDoc } from "./collections";

export const DEFAULT_LEASE_MS = 60_000;
export const DEFAULT_MAX_ATTEMPTS = 3;

export interface EnqueueOptions {
  maxAttempts?: number;
  dedupeKey?: string;
  now?: Date;
}

/**
 * Insert a queued job. With a dedupeKey, a second enqueue for the same key
 * returns the existing job instead of creating another.
 */
export async function enqueueJob<T extends JobType>(
  db: Db,
  type: T,
  payload: JobPayloads[T],
  opts: EnqueueOptions = {},
): Promise<{ id: ObjectId; created: boolean }> {
  const doc: JobDoc = {
    _id: new ObjectId(),
    type,
    status: "queued",
    payload,
    attempts: 0,
    maxAttempts: opts.maxAttempts ?? DEFAULT_MAX_ATTEMPTS,
    createdAt: opts.now ?? new Date(),
    ...(opts.dedupeKey ? { dedupeKey: opts.dedupeKey } : {}),
  };
  try {
    await jobsCollection(db).insertOne(doc);
    return { id: doc._id, created: true };
  } catch (err) {
    if (opts.dedupeKey && isDuplicateKey(err)) {
      const existing = await jobsCollection(db).findOne(
        { dedupeKey: opts.dedupeKey },
        { projection: { _id: 1 } },
      );
      if (existing) return { id: existing._id, created: false };
    }
    throw err;
  }
}

/**
 * Atomically claim the oldest queued job. Only one worker can win a given job
 * because the status check and the update happen in a single operation.
 */
export async function claimNextJob(
  db: Db,
  workerId: string,
  leaseMs: number = DEFAULT_LEASE_MS,
  now: Date = new Date(),
): Promise<JobDoc | null> {
  return jobsCollection(db).findOneAndUpdate(
    { status: "queued" },
    {
      $set: {
        status: "running",
        workerId,
        leaseUntil: new Date(now.getTime() + leaseMs),
        startedAt: now,
        progress: { percent: 0, message: "Started", updatedAt: now },
      },
      $inc: { attempts: 1 },
    },
    { sort: { createdAt: 1, _id: 1 }, returnDocument: "after" },
  );
}

/** Extend the lease. Returns false if this worker no longer owns the job. */
export async function renewLease(
  db: Db,
  jobId: ObjectId,
  workerId: string,
  leaseMs: number = DEFAULT_LEASE_MS,
  now: Date = new Date(),
): Promise<boolean> {
  const res = await jobsCollection(db).updateOne(
    { _id: jobId, status: "running", workerId },
    { $set: { leaseUntil: new Date(now.getTime() + leaseMs) } },
  );
  return res.matchedCount === 1;
}

export async function setProgress(
  db: Db,
  jobId: ObjectId,
  workerId: string,
  percent: number,
  message?: string,
): Promise<void> {
  const clamped = Math.max(0, Math.min(100, percent));
  await jobsCollection(db).updateOne(
    { _id: jobId, status: "running", workerId },
    { $set: { progress: { percent: clamped, message, updatedAt: new Date() } } },
  );
}

export async function completeJob(
  db: Db,
  jobId: ObjectId,
  workerId: string,
  result?: unknown,
): Promise<boolean> {
  const now = new Date();
  const res = await jobsCollection(db).updateOne(
    { _id: jobId, status: "running", workerId },
    {
      $set: {
        status: "complete",
        result: result ?? null,
        finishedAt: now,
        progress: { percent: 100, message: "Complete", updatedAt: now },
      },
      $unset: { leaseUntil: "" },
    },
  );
  return res.matchedCount === 1;
}

export async function failJob(
  db: Db,
  jobId: ObjectId,
  workerId: string,
  error: string,
): Promise<boolean> {
  const res = await jobsCollection(db).updateOne(
    { _id: jobId, status: "running", workerId },
    { $set: { status: "failed", error, finishedAt: new Date() }, $unset: { leaseUntil: "" } },
  );
  return res.matchedCount === 1;
}

/**
 * Jobs whose lease ran out (the worker died or hung) go back to the queue, or
 * fail once they have used up their attempts.
 */
export async function recoverExpiredJobs(
  db: Db,
  now: Date = new Date(),
): Promise<{ requeued: number; failed: number }> {
  const jobs = jobsCollection(db);
  const expired = { status: "running" as const, leaseUntil: { $lt: now } };
  const failed = await jobs.updateMany(
    { ...expired, $expr: { $gte: ["$attempts", "$maxAttempts"] } },
    {
      $set: { status: "failed", error: "Lease expired after final attempt", finishedAt: now },
      $unset: { leaseUntil: "", workerId: "" },
    },
  );
  const requeued = await jobs.updateMany(
    { ...expired, $expr: { $lt: ["$attempts", "$maxAttempts"] } },
    {
      $set: {
        status: "queued",
        progress: { percent: 0, message: "Requeued after lease expired", updatedAt: now },
      },
      $unset: { leaseUntil: "", workerId: "" },
    },
  );
  return { requeued: requeued.modifiedCount, failed: failed.modifiedCount };
}

/**
 * Puts a failed scheduled job back in the queue once it has rested a while, up
 * to a limit. Its dedupeKey would otherwise block another try for that day.
 */
export async function retryFailedJob(
  db: Db,
  dedupeKey: string,
  opts: { waitMs?: number; maxRuns?: number; now?: Date } = {},
): Promise<boolean> {
  const now = opts.now ?? new Date();
  const res = await jobsCollection(db).updateOne(
    {
      dedupeKey,
      status: "failed",
      attempts: { $lt: opts.maxRuns ?? 10 },
      finishedAt: { $lte: new Date(now.getTime() - (opts.waitMs ?? 15 * 60_000)) },
    },
    { $set: { status: "queued" }, $unset: { error: "", finishedAt: "", workerId: "" } },
  );
  return res.modifiedCount === 1;
}

export async function getJob(db: Db, id: string): Promise<JobDoc | null> {
  if (!ObjectId.isValid(id)) return null;
  return jobsCollection(db).findOne({ _id: new ObjectId(id) });
}

export async function listRecentJobs(db: Db, limit = 20): Promise<JobDoc[]> {
  return jobsCollection(db).find({}).sort({ createdAt: -1 }).limit(limit).toArray();
}

function isDuplicateKey(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { code?: unknown }).code === 11000;
}

/**
 * Delete finished and failed background jobs older than a week. Recent ones stay:
 * they stop the nightly jobs from running twice on the same day.
 */
export async function clearOldJobs(db: Db, now = new Date()): Promise<number> {
  const res = await jobsCollection(db).deleteMany({
    status: { $in: ["complete", "failed"] },
    finishedAt: { $lt: new Date(now.getTime() - 7 * 86_400_000) },
  });
  return res.deletedCount;
}

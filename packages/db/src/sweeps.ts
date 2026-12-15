import { ObjectId, type Db } from "mongodb";
import type { Knob, Sweep, SweepPayload, SweepResult } from "@strategy-lab/shared";
import { COLLECTIONS, type StrategyVersionDoc } from "./collections";
import { enqueueJob } from "./jobs";

export type SweepDoc = Omit<Sweep, "_id" | "strategyId" | "strategyVersionId" | "jobId"> & {
  _id: ObjectId;
  strategyId: ObjectId;
  strategyVersionId: ObjectId;
  jobId: ObjectId;
};

export function sweepsCollection(db: Db) {
  return db.collection<SweepDoc>(COLLECTIONS.sweeps);
}

/** Saves a queued settings grid and the worker job that will run it. */
export async function createSweep(
  db: Db,
  input: {
    version: StrategyVersionDoc;
    strategyName: string;
    request: Omit<SweepPayload, "sweepId" | "strategyVersionId">;
    xKnob: Knob;
    yKnob: Knob | null;
    now?: Date;
  },
): Promise<{ sweepId: ObjectId; jobId: ObjectId }> {
  const sweepId = new ObjectId();
  const { id: jobId } = await enqueueJob(
    db,
    "sweep",
    {
      sweepId: sweepId.toHexString(),
      strategyVersionId: input.version._id.toHexString(),
      ...input.request,
    },
    // The same grid would fail the same way again.
    { maxAttempts: 1, ...(input.now ? { now: input.now } : {}) },
  );
  await sweepsCollection(db).insertOne({
    _id: sweepId,
    strategyId: input.version.strategyId,
    strategyVersionId: input.version._id,
    strategyVersion: input.version.version,
    strategyName: input.strategyName,
    status: "queued",
    jobId,
    request: input.request,
    xKnob: input.xKnob,
    yKnob: input.yKnob,
    createdAt: input.now ?? new Date(),
  });
  return { sweepId, jobId };
}

export async function getSweep(db: Db, id: string): Promise<SweepDoc | null> {
  if (!ObjectId.isValid(id)) return null;
  return sweepsCollection(db).findOne({ _id: new ObjectId(id) });
}

/** Recent grids, newest first, without their results. */
export async function listSweeps(
  db: Db,
  opts: { strategyId?: string; limit?: number } = {},
): Promise<Omit<SweepDoc, "result">[]> {
  return sweepsCollection(db)
    .find(opts.strategyId ? { strategyId: new ObjectId(opts.strategyId) } : {}, {
      projection: { result: 0 },
    })
    .sort({ createdAt: -1 })
    .limit(opts.limit ?? 20)
    .toArray();
}

export async function markSweepRunning(db: Db, id: string): Promise<void> {
  await sweepsCollection(db).updateOne({ _id: new ObjectId(id) }, { $set: { status: "running" } });
}

export async function finishSweep(
  db: Db,
  id: string,
  outcome: { result: SweepResult } | { error: string },
  now = new Date(),
): Promise<void> {
  await sweepsCollection(db).updateOne(
    { _id: new ObjectId(id) },
    {
      $set:
        "result" in outcome
          ? { status: "complete", result: outcome.result, finishedAt: now }
          : { status: "failed", error: outcome.error, finishedAt: now },
    },
  );
}

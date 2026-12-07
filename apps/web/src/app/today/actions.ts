"use server";

import {
  enqueueJob,
  followVersion,
  getStrategyVersion,
  jobsCollection,
  setLongTerm,
  strategiesCollection,
  strategyVersionsCollection,
  unfollow,
} from "@strategy-lab/db";
import { ObjectId } from "mongodb";
import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/db";
import { requireSession } from "@/lib/session";

export type ActionOutcome = { ok: true } | { ok: false; error: string };

const fail = (e: unknown): ActionOutcome => ({
  ok: false,
  error: e instanceof Error ? e.message : String(e),
});

/** Follow an exact strategy version (from a backtest page). */
export async function followStrategyVersion(versionId: string): Promise<ActionOutcome> {
  await requireSession();
  try {
    const db = getDb();
    const version = await getStrategyVersion(db, versionId);
    if (!version) return { ok: false, error: "That strategy version no longer exists." };
    const { followId } = await followVersion(db, version);
    await enqueueJob(db, "daily-update", { followIds: [followId.toHexString()], potIds: [] });
    revalidatePath("/today");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** Follow the latest version of a saved strategy (from the Today page picker). */
export async function followStrategy(strategyId: string): Promise<ActionOutcome> {
  await requireSession();
  try {
    const db = getDb();
    const strategy = await strategiesCollection(db).findOne({ _id: new ObjectId(strategyId) });
    if (!strategy) return { ok: false, error: "That strategy no longer exists." };
    const version = await strategyVersionsCollection(db).findOne({
      strategyId: strategy._id,
      version: strategy.latestVersion,
    });
    if (!version) return { ok: false, error: "That strategy has no saved rules yet." };
    return followStrategyVersion(version._id.toHexString());
  } catch (e) {
    return fail(e);
  }
}

export async function unfollowRule(followId: string): Promise<ActionOutcome> {
  await requireSession();
  try {
    await unfollow(getDb(), followId);
    revalidatePath("/today");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** Recompute every followed rule and pot now, from the prices already stored. */
export async function updateNow(): Promise<ActionOutcome> {
  await requireSession();
  const db = getDb();
  const busy = await jobsCollection(db).countDocuments({
    type: "daily-update",
    status: { $in: ["queued", "running"] },
  });
  if (!busy) await enqueueJob(db, "daily-update", {});
  revalidatePath("/today");
  return { ok: true };
}

export async function markLongTerm(symbol: string, longTerm: boolean): Promise<ActionOutcome> {
  await requireSession();
  try {
    const db = getDb();
    await setLongTerm(db, symbol, longTerm);
    const busy = await jobsCollection(db).countDocuments({
      type: "daily-update",
      status: { $in: ["queued", "running"] },
    });
    if (!busy) await enqueueJob(db, "daily-update", { potIds: [] });
    revalidatePath("/stocks");
    revalidatePath("/today");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

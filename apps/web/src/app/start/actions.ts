"use server";

import {
  enqueueJob,
  followVersion,
  saveStrategyVersion,
  setOnboardingFlags,
  strategyVersionsCollection,
} from "@strategy-lab/db";
import { LEARNING_EXAMPLES } from "@strategy-lab/engine";
import { revalidatePath } from "next/cache";
import { createPotAction } from "@/app/pots/actions";
import { getDb } from "@/lib/db";
import { nyDate } from "@/lib/ny";
import { requireSession } from "@/lib/session";

export type StartOutcome = { ok: true } | { ok: false; error: string };

const fail = (e: unknown): StartOutcome => ({
  ok: false,
  error: e instanceof Error ? e.message : String(e),
});

function refresh() {
  for (const p of ["/start", "/", "/today", "/pots", "/stocks"]) revalidatePath(p);
}

/** Step 2: one click starts $10,000 of play money in "Ride the strongest sectors". */
export async function startStarterPot(): Promise<StartOutcome> {
  const r = await createPotAction({
    name: "My $10,000 practice pot",
    amount: 10_000,
    examples: ["momentum-rotation"],
    strategies: [],
    includeMyStocks: false,
  });
  refresh();
  return r.ok ? { ok: true } : r;
}

/** Step 3: one click follows the simplest rule (SPY's 200-day trend filter) on Today. */
export async function followStarterRule(): Promise<StartOutcome> {
  await requireSession();
  try {
    const db = getDb();
    const ex = LEARNING_EXAMPLES.find((e) => e.id === "trend-filter")!;
    const saved = await saveStrategyVersion(db, {
      name: ex.name,
      description: ex.tagline,
      spec: ex.spec,
    });
    const version = await strategyVersionsCollection(db).findOne({ _id: saved.versionId });
    if (!version) return { ok: false, error: "Couldn't save the rule. Try again." };
    const { followId } = await followVersion(db, version);
    await enqueueJob(db, "daily-update", { followIds: [followId.toHexString()], potIds: [] });
    // Also replay it over all stored history, so its track record is on the Backtests page.
    await enqueueJob(
      db,
      "backtest",
      {
        strategyVersionId: saved.versionId.toHexString(),
        range: { start: "2016-01-01", end: nyDate() },
      },
      { maxAttempts: 1 },
    );
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

async function setFlags(flags: Parameters<typeof setOnboardingFlags>[1]): Promise<StartOutcome> {
  await requireSession();
  try {
    await setOnboardingFlags(getDb(), flags);
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function setNoStocks(value: boolean): Promise<StartOutcome> {
  return setFlags({ noStocks: value });
}

export async function setSkippedFollow(value: boolean): Promise<StartOutcome> {
  return setFlags({ skippedFollow: value });
}

export async function markRoutineSeen(value: boolean): Promise<StartOutcome> {
  return setFlags({ routineSeenAt: value ? new Date() : undefined });
}

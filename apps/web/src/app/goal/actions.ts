"use server";

import { dataCoverage, enqueueJob, getGoal, saveGoal } from "@strategy-lab/db";
import {
  DEFAULT_GOAL,
  normalizeGoal,
  type GoalMixSettings,
  type GoalSettings,
} from "@strategy-lab/shared";
import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/db";
import { requireSession } from "@/lib/session";

const today = () => new Date().toISOString().slice(0, 10);

/** Saves the goal amounts and the list of tickers being researched. */
export async function saveGoalAction(input: Partial<GoalSettings>): Promise<GoalSettings> {
  await requireSession();
  const goal = await saveGoal(getDb(), input);
  // Any picked ticker without prices yet gets looked up, once a day at most.
  const have = new Set((await dataCoverage(getDb(), goal.candidates)).map((c) => c.symbol));
  const missing = goal.candidates.filter((s) => !have.has(s));
  if (missing.length) await fetchPrices(missing, false);
  revalidatePath("/goal");
  return goal;
}

/** Asks the worker to download prices for tickers the page is missing. */
export async function fetchPrices(symbols: string[], revalidate = true): Promise<void> {
  await requireSession();
  const db = getDb();
  for (const symbol of symbols.slice(0, 12)) {
    await enqueueJob(
      db,
      "look-up-stock",
      { symbol },
      { dedupeKey: `look-up:${symbol}:${today()}`, maxAttempts: 1 },
    );
  }
  if (revalidate) revalidatePath("/goal");
}

/** Saves the mix builder: your picks and the S&P 500 splits to compare. */
export async function saveMixAction(mix: GoalMixSettings): Promise<GoalSettings> {
  await requireSession();
  const db = getDb();
  const current = (await getGoal(db)) ?? normalizeGoal(DEFAULT_GOAL);
  const goal = await saveGoal(db, { ...current, mix });
  const picks = goal.mix?.picks ?? [];
  const have = new Set((await dataCoverage(db, picks)).map((c) => c.symbol));
  const missing = picks.filter((s) => !have.has(s));
  if (missing.length) await fetchPrices(missing, false);
  revalidatePath("/goal");
  return goal;
}

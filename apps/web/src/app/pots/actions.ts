"use server";

import {
  createPot,
  deletePot,
  enqueueJob,
  readyMyStockSymbols,
  saveStrategyVersion,
  stopPot,
  strategiesCollection,
  strategyVersionsCollection,
} from "@strategy-lab/db";
import { AGGRESSIVE_EXAMPLES, aggressiveSpec } from "@strategy-lab/engine";
import type { PotSleeve } from "@strategy-lab/shared";
import { ObjectId } from "mongodb";
import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/db";
import { nyDate } from "@/lib/ny";
import { requireSession } from "@/lib/session";

export interface NewPotInput {
  name: string;
  amount: number;
  /** Aggressive example ids. */
  examples: string[];
  /** Saved strategy ids (their latest version is used). */
  strategies: string[];
  /** Add your ready "My stocks" tickers to the examples' lists. */
  includeMyStocks: boolean;
}

export type NewPotOutcome = { ok: true; potId: string } | { ok: false; error: string };

/** Splits 100% evenly in whole percents; the first sleeves get any remainder. */
function evenWeights(n: number): number[] {
  const base = Math.floor(100 / n);
  return Array.from({ length: n }, (_, i) => base + (i < 100 - base * n ? 1 : 0));
}

export async function createPotAction(input: NewPotInput): Promise<NewPotOutcome> {
  await requireSession();
  const picks = input.examples.length + input.strategies.length;
  if (!picks) return { ok: false, error: "Pick at least one strategy for the pot." };
  if (picks > 4)
    return { ok: false, error: "Pick at most 4 strategies, so each gets a real share." };
  if (!Number.isFinite(input.amount) || input.amount < 100 || input.amount > 10_000_000)
    return { ok: false, error: "Enter an amount between $100 and $10,000,000." };
  const db = getDb();
  try {
    const weights = evenWeights(picks);
    const sleeves: PotSleeve[] = [];
    const extra = input.includeMyStocks ? await readyMyStockSymbols(db) : [];
    const today = nyDate();
    for (const id of input.examples) {
      const ex = AGGRESSIVE_EXAMPLES.find((e) => e.id === id);
      if (!ex) return { ok: false, error: `Unknown example "${id}".` };
      const name = extra.length ? `${ex.name} (with my stocks)` : ex.name;
      const saved = await saveStrategyVersion(db, {
        name,
        description: ex.tagline,
        spec: aggressiveSpec(id, { extraSymbols: extra }),
      });
      // A backtest over all stored history, so the pot page can show its track record.
      await enqueueJob(
        db,
        "backtest",
        {
          strategyVersionId: saved.versionId.toHexString(),
          range: { start: "2016-01-01", end: today },
        },
        { maxAttempts: 1 },
      );
      sleeves.push({
        strategyId: saved.strategyId.toHexString(),
        strategyVersionId: saved.versionId.toHexString(),
        strategyVersion: saved.version,
        name,
        weight: weights[sleeves.length]!,
        exampleId: id,
      });
    }
    for (const sid of input.strategies) {
      const strategy = await strategiesCollection(db).findOne({ _id: new ObjectId(sid) });
      const version =
        strategy &&
        (await strategyVersionsCollection(db).findOne({
          strategyId: strategy._id,
          version: strategy.latestVersion,
        }));
      if (!strategy || !version)
        return { ok: false, error: "One of the strategies no longer exists." };
      sleeves.push({
        strategyId: sid,
        strategyVersionId: version._id.toHexString(),
        strategyVersion: version.version,
        name: strategy.name,
        weight: weights[sleeves.length]!,
      });
    }
    const potId = await createPot(db, {
      name: input.name,
      amount: Math.round(input.amount * 100) / 100,
      startDate: today,
      sleeves,
    });
    await enqueueJob(db, "daily-update", { followIds: [], potIds: [potId.toHexString()] });
    revalidatePath("/pots");
    return { ok: true, potId: potId.toHexString() };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export async function stopPotAction(id: string): Promise<void> {
  await requireSession();
  await stopPot(getDb(), id);
  revalidatePath("/pots");
  revalidatePath(`/pots/${id}`);
}

export async function deletePotAction(id: string): Promise<void> {
  await requireSession();
  await deletePot(getDb(), id);
  revalidatePath("/pots");
}

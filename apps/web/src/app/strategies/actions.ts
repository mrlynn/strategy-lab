"use server";

import { enqueueJob, saveStrategyVersion } from "@strategy-lab/db";
import type { StrategySpec } from "@strategy-lab/shared";
import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/db";
import { requireSession } from "@/lib/session";

export interface SaveInput {
  strategyId?: string;
  name: string;
  description?: string;
  spec: StrategySpec;
  changeNote?: string;
}

export type SaveOutcome =
  | { ok: true; strategyId: string; versionId: string; version: number; created: boolean }
  | { ok: false; error: string };

/** Errors come back as values: Next hides thrown messages in production. */
async function save(input: SaveInput): Promise<SaveOutcome> {
  const name = input.name.trim();
  if (!name) return { ok: false, error: "Give the strategy a name first." };
  try {
    const r = await saveStrategyVersion(getDb(), {
      name,
      ...(input.description?.trim() ? { description: input.description.trim() } : {}),
      spec: input.spec,
      ...(input.changeNote?.trim() ? { changeNote: input.changeNote.trim() } : {}),
      ...(input.strategyId ? { strategyId: input.strategyId } : {}),
    });
    return {
      ok: true,
      strategyId: r.strategyId.toHexString(),
      versionId: r.versionId.toHexString(),
      version: r.version,
      created: r.created,
    };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/E11000/.test(msg))
      return {
        ok: false,
        error: `Another strategy is already called "${name}". Pick a different name.`,
      };
    return { ok: false, error: msg };
  }
}

export async function saveStrategy(input: SaveInput): Promise<SaveOutcome> {
  await requireSession();
  const r = await save(input);
  if (r.ok) revalidatePath("/strategies");
  return r;
}

export type RunOutcome = (SaveOutcome & { ok: true; jobId: string }) | { ok: false; error: string };

/** Save the rules as a version (if they changed) and queue a backtest of that version. */
export async function saveAndRunBacktest(
  input: SaveInput & { range: { start: string; end: string }; outOfSampleStart?: string },
): Promise<RunOutcome> {
  await requireSession();
  const { start, end } = input.range;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end))
    return { ok: false, error: "Pick a start and an end date." };
  if (start >= end) return { ok: false, error: "The start date has to be before the end date." };
  if (input.outOfSampleStart && (input.outOfSampleStart <= start || input.outOfSampleStart >= end))
    return { ok: false, error: "The test period has to start between the start and end dates." };
  const saved = await save(input);
  if (!saved.ok) return saved;
  const { id } = await enqueueJob(
    getDb(),
    "backtest",
    {
      strategyVersionId: saved.versionId,
      range: { start, end },
      ...(input.outOfSampleStart ? { outOfSampleStart: input.outOfSampleStart } : {}),
    },
    { maxAttempts: 1 },
  ); // A backtest that fails will fail the same way again.
  revalidatePath("/runs");
  revalidatePath("/strategies");
  return { ...saved, jobId: id.toHexString() };
}

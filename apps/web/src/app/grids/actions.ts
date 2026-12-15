"use server";

import {
  createSweep,
  getStrategy,
  getStrategyVersion,
  isObjectId,
  listStrategyVersions,
} from "@strategy-lab/db";
import { findKnobs } from "@strategy-lab/engine";
import {
  MAX_SWEEP_CELLS,
  MAX_SWEEP_VALUES,
  type SweepAxis,
  type WalkForwardPick,
} from "@strategy-lab/shared";
import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/db";
import { loadSettings } from "@/lib/settings";
import { requireSession } from "@/lib/session";

export interface StartGridInput {
  strategyId: string;
  /** Defaults to the latest saved version. */
  strategyVersionId?: string;
  range: { start: string; end: string };
  x: SweepAxis;
  y?: SweepAxis;
  trainYears: number;
  pickBy: WalkForwardPick;
}

export type StartGridOutcome = { ok: true; sweepId: string } | { ok: false; error: string };

const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
const cleanValues = (vs: readonly number[]) =>
  [...new Set(vs.filter((v) => Number.isFinite(v)))].sort((a, b) => a - b);

/** Queue a settings grid (and its walk-forward test) for the worker. */
export async function startGrid(input: StartGridInput): Promise<StartGridOutcome> {
  await requireSession();
  if (!isObjectId(input.strategyId)) return { ok: false, error: "Pick a strategy." };
  const { start, end } = input.range;
  if (!isDay(start) || !isDay(end)) return { ok: false, error: "Pick a start and an end date." };
  if (start >= end) return { ok: false, error: "The start date has to be before the end date." };

  const db = getDb();
  const strategy = await getStrategy(db, input.strategyId);
  if (!strategy) return { ok: false, error: "That strategy doesn't exist any more." };
  const version =
    input.strategyVersionId && isObjectId(input.strategyVersionId)
      ? await getStrategyVersion(db, input.strategyVersionId)
      : (await listStrategyVersions(db, input.strategyId))[0];
  if (!version) return { ok: false, error: "Save the strategy once before trying settings." };

  const knobs = new Map(findKnobs(version.spec).map((k) => [k.key, k]));
  const xKnob = knobs.get(input.x.key);
  if (!xKnob) return { ok: false, error: "Pick a number to try." };
  const yKnob = input.y ? knobs.get(input.y.key) : null;
  if (input.y && !yKnob) return { ok: false, error: "The second number isn't in this strategy." };
  if (yKnob && yKnob.key === xKnob.key)
    return { ok: false, error: "Pick two different numbers to try." };

  const x = { key: xKnob.key, values: cleanValues(input.x.values) };
  const y = yKnob && input.y ? { key: yKnob.key, values: cleanValues(input.y.values) } : undefined;
  for (const [axis, knob] of [[x, xKnob], ...(y && yKnob ? [[y, yKnob] as const] : [])] as const) {
    if (!axis.values.length)
      return { ok: false, error: `Give "${knob.label}" some values to try.` };
    if (axis.values.length > MAX_SWEEP_VALUES)
      return {
        ok: false,
        error: `"${knob.label}" has ${axis.values.length} values; the most is ${MAX_SWEEP_VALUES}. Use a bigger step.`,
      };
    if (axis.values.some((v) => v <= 0))
      return { ok: false, error: `"${knob.label}" needs values above zero.` };
    if (knob.integer && axis.values.some((v) => !Number.isInteger(v)))
      return { ok: false, error: `"${knob.label}" needs whole numbers.` };
  }
  const cells = x.values.length * (y?.values.length ?? 1);
  if (cells > MAX_SWEEP_CELLS)
    return { ok: false, error: `That's ${cells} combinations; the most is ${MAX_SWEEP_CELLS}.` };

  const settings = await loadSettings();
  const trainYears = Math.min(10, Math.max(1, Math.round(input.trainYears)));
  const { sweepId } = await createSweep(db, {
    version,
    strategyName: strategy.name,
    request: {
      range: { start, end },
      testShare: settings.testing.testPercent / 100,
      x,
      ...(y ? { y } : {}),
      walkForward: { trainYears, pickBy: input.pickBy === "steady" ? "steady" : "growth" },
    },
    xKnob,
    yKnob: yKnob ?? null,
  });
  revalidatePath("/grids");
  return { ok: true, sweepId: sweepId.toHexString() };
}

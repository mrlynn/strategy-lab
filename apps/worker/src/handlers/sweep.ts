import {
  finishSweep,
  getStrategyVersion,
  markSweepRunning,
  sweepsCollection,
} from "@strategy-lab/db";
import { findKnobs, settingsGridAsync } from "@strategy-lab/engine";
import { ObjectId } from "mongodb";
import { loadBacktestInput } from "../services";
import type { JobHandler } from "./types";

/**
 * Runs a settings grid (one backtest per square) and the walk-forward replay
 * built on it, then stores the result on the sweep document.
 */
export const sweepHandler: JobHandler<"sweep"> = async (job, ctx) => {
  const p = job.payload;
  try {
    const sweep = await sweepsCollection(ctx.db).findOne({ _id: new ObjectId(p.sweepId) });
    if (!sweep) throw new Error(`Settings grid ${p.sweepId} not found.`);
    const version = await getStrategyVersion(ctx.db, p.strategyVersionId);
    if (!version) throw new Error(`Strategy version ${p.strategyVersionId} not found.`);
    await markSweepRunning(ctx.db, p.sweepId);
    await ctx.progress(3, "Loading prices");
    const input = await loadBacktestInput(
      ctx.db,
      version,
      { range: p.range, ...(p.testShare ? { testShare: p.testShare } : {}) },
      new Date(),
    );
    // Knob labels and ranges as they are now (the stored ones are for display only).
    const knobs = new Map(findKnobs(version.spec).map((k) => [k.key, k]));
    const xKnob = knobs.get(p.x.key) ?? sweep.xKnob;
    const yKnob = p.y ? (knobs.get(p.y.key) ?? sweep.yKnob) : null;
    let last = 0;
    const result = await settingsGridAsync(
      {
        ...input,
        x: p.x,
        ...(p.y ? { y: p.y } : {}),
        xKnob,
        yKnob,
        walkForward: p.walkForward,
        onProgress: (done, total) => {
          const pct = 5 + (done / total) * 90;
          if (pct - last >= 2 || done === total) {
            last = pct;
            void ctx.progress(pct, `Backtest ${done} of ${total}`);
          }
        },
      },
      () => {
        if (ctx.signal.aborted) throw new Error("The worker stopped before the grid finished.");
        return new Promise<void>((resolve) => setImmediate(resolve));
      },
    );
    await ctx.progress(97, "Saving results");
    await finishSweep(ctx.db, p.sweepId, { result });
    return { sweepId: p.sweepId, runs: result.runs, ms: result.ms };
  } catch (e) {
    await finishSweep(ctx.db, p.sweepId, { error: e instanceof Error ? e.message : String(e) });
    throw e;
  }
};

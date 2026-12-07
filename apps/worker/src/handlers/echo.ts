import { setTimeout as sleep } from "node:timers/promises";
import type { JobHandler } from "./types";

/** Sleeps in steps to exercise progress, leases and recovery end to end. */
export const echo: JobHandler<"echo"> = async (job, ctx) => {
  const steps = Math.max(1, Math.min(job.payload.steps, 1000));
  const stepMs = Math.max(0, Math.min(job.payload.stepMs, 60_000));
  for (let i = 1; i <= steps; i++) {
    await sleep(stepMs, undefined, { signal: ctx.signal });
    await ctx.progress((i / steps) * 100, `Step ${i} of ${steps}`);
  }
  return { echoed: job.payload.message ?? "ok", steps };
};

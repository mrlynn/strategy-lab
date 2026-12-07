import { dailyUpdate } from "../daily";
import type { JobHandler } from "./types";

/** Recomputes the Today page signals and every active play-money pot. */
export const dailyUpdateHandler: JobHandler<"daily-update"> = async (job, ctx) => {
  const report = await dailyUpdate(ctx.db, {
    ...(job.payload.followIds ? { followIds: job.payload.followIds } : {}),
    ...(job.payload.potIds ? { potIds: job.payload.potIds } : {}),
    onProgress: (p, m) => ctx.progress(p, m),
  });
  return { tradingDate: job.payload.tradingDate, ...report };
};

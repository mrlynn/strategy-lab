import { AlpacaClient } from "../data/alpaca";
import { getWorkerEnv } from "../env";
import { refreshPoliticians } from "../politicians/refresh";
import { nyClock } from "../schedule";
import type { JobHandler } from "./types";

/** Nightly (and on demand): new congressional trade reports, then prices for their tickers. */
export const refreshPoliticiansHandler: JobHandler<"refresh-politicians"> = async (job, ctx) => {
  const env = getWorkerEnv();
  const tradingDate = nyClock(new Date()).date;
  return refreshPoliticians(ctx.db, {
    fromYear: job.payload.fromYear ?? Number(tradingDate.slice(0, 4)) - 1,
    ...(job.payload.reparse ? { reparse: true } : {}),
    ...(job.payload.memberKeys ? { memberKeys: job.payload.memberKeys } : {}),
    ...(env.alpaca ? { alpaca: new AlpacaClient(env.alpaca) } : {}),
    dataStart: env.dataStart,
    tradingDate,
    signal: ctx.signal,
    onProgress: (p, m) => ctx.progress(p, m),
  });
};

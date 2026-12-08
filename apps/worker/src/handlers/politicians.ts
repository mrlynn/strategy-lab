import { AlpacaClient } from "../data/alpaca";
import { getJobEnv } from "../env";
import { refreshPoliticians } from "../politicians/refresh";
import { nyClock } from "../schedule";
import type { JobHandler } from "./types";

/** Nightly (and on demand): new congressional trade reports, then prices for their tickers. */
export const refreshPoliticiansHandler: JobHandler<"refresh-politicians"> = async (job, ctx) => {
  const { env, settings } = await getJobEnv(ctx.db);
  const tradingDate = nyClock(new Date()).date;
  const { house, senate, yearsBack } = settings.politicians;
  return refreshPoliticians(ctx.db, {
    fromYear: job.payload.fromYear ?? Number(tradingDate.slice(0, 4)) - yearsBack,
    chambers: { house, senate },
    ...(job.payload.reparse ? { reparse: true } : {}),
    ...(job.payload.memberKeys ? { memberKeys: job.payload.memberKeys } : {}),
    ...(env.alpaca ? { alpaca: new AlpacaClient(env.alpaca) } : {}),
    ...(env.congressGovKey ? { congressGovKey: env.congressGovKey } : {}),
    dataStart: env.dataStart,
    tradingDate,
    signal: ctx.signal,
    onProgress: (p, m) => ctx.progress(p, m),
  });
};

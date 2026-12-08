import { hostname } from "node:os";
import { getAppSettings, getDbEnv, parseEnv } from "@strategy-lab/db";
import { dataStartFor, type AppSettings } from "@strategy-lab/shared";
import type { Db } from "mongodb";
import { DEFAULT_ETF_UNIVERSE } from "@strategy-lab/engine";
import { z } from "zod";

const workerEnvSchema = z.object({
  ALPACA_API_KEY_ID: z.string().optional(),
  ALPACA_API_SECRET_KEY: z.string().optional(),
  /** Accepted as another name for ALPACA_API_SECRET_KEY. */
  ALPACA_API_SECRET: z.string().optional(),
  TIINGO_API_TOKEN: z.string().optional(),
  /** The SEC asks every program to name a contact email in its requests. */
  SEC_CONTACT_EMAIL: z.string().optional(),
  /** Optional free key for more headlines (https://finnhub.io). */
  FINNHUB_API_KEY: z.string().optional(),
  /** Optional free key (api.data.gov) for member photos the first source lacks. */
  CONGRESS_GOV_API_KEY: z.string().optional(),
  DATA_UNIVERSE: z.string().optional(),
  DATA_START: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "DATA_START must look like 2016-01-01")
    .default("2016-01-01"),
  WORKER_ID: z.string().optional(),
  WORKER_POLL_MS: z.coerce.number().int().positive().default(5000),
});

export interface WorkerEnv {
  workerId: string;
  pollMs: number;
  alpaca?: { keyId: string; secretKey: string };
  tiingoToken?: string;
  /** User-Agent for SEC requests; missing until SEC_CONTACT_EMAIL is set. */
  secUserAgent?: string;
  finnhubKey?: string;
  congressGovKey?: string;
  /** Symbols the nightly refresh keeps up to date. */
  universe: string[];
  dataStart: string;
}

/** Validate everything the worker needs at startup, so it fails fast. */
export function getWorkerEnv(source: NodeJS.ProcessEnv = process.env, needDb = true): WorkerEnv {
  if (needDb) getDbEnv(source);
  const env = parseEnv(workerEnvSchema, source);
  const keyId = env.ALPACA_API_KEY_ID || undefined;
  const secretKey = env.ALPACA_API_SECRET_KEY || env.ALPACA_API_SECRET || undefined;
  if (Boolean(keyId) !== Boolean(secretKey)) {
    throw new Error("Set both ALPACA_API_KEY_ID and ALPACA_API_SECRET_KEY, or neither.");
  }
  const universe = env.DATA_UNIVERSE
    ? env.DATA_UNIVERSE.split(",")
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean)
    : [...DEFAULT_ETF_UNIVERSE];
  return {
    workerId: env.WORKER_ID || `${hostname()}:${process.pid}`,
    pollMs: env.WORKER_POLL_MS,
    ...(keyId && secretKey ? { alpaca: { keyId, secretKey } } : {}),
    ...(env.TIINGO_API_TOKEN ? { tiingoToken: env.TIINGO_API_TOKEN } : {}),
    ...(env.SEC_CONTACT_EMAIL?.includes("@")
      ? { secUserAgent: `StrategyLab ${env.SEC_CONTACT_EMAIL.trim()}` }
      : {}),
    ...(env.FINNHUB_API_KEY ? { finnhubKey: env.FINNHUB_API_KEY.trim() } : {}),
    ...(env.CONGRESS_GOV_API_KEY?.trim()
      ? { congressGovKey: env.CONGRESS_GOV_API_KEY.trim() }
      : {}),
    universe,
    dataStart: env.DATA_START,
  };
}

export const NO_ALPACA_KEYS =
  "No Alpaca keys yet. Create a free Alpaca paper trading account, generate API keys on its dashboard, and put them in .env.local as ALPACA_API_KEY_ID and ALPACA_API_SECRET_KEY. See README, 'Getting market data'.";

/**
 * The worker's environment with the Settings page applied on top: today that's
 * the first year to download for a new stock. Keys always come from .env.local.
 */
export async function getJobEnv(db: Db): Promise<{ env: WorkerEnv; settings: AppSettings }> {
  const env = getWorkerEnv();
  const settings = await getAppSettings(db);
  return { env: { ...env, dataStart: dataStartFor(settings.data, env.dataStart) }, settings };
}

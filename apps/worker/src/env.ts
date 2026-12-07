import { hostname } from "node:os";
import { getDbEnv, parseEnv } from "@strategy-lab/db";
import { z } from "zod";

const workerEnvSchema = z.object({
  MARKET_DATA_API_KEY: z.string().optional(),
  WORKER_ID: z.string().optional(),
  WORKER_POLL_MS: z.coerce.number().int().positive().default(5000),
});

export interface WorkerEnv {
  workerId: string;
  pollMs: number;
  marketDataApiKey?: string;
}

/** Validate everything the worker needs at startup, so it fails fast. */
export function getWorkerEnv(): WorkerEnv {
  getDbEnv();
  const env = parseEnv(workerEnvSchema);
  return {
    workerId: env.WORKER_ID || `${hostname()}:${process.pid}`,
    pollMs: env.WORKER_POLL_MS,
    marketDataApiKey: env.MARKET_DATA_API_KEY || undefined,
  };
}

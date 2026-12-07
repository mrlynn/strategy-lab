import type { Db, ObjectId } from "mongodb";
import {
  getStrategyVersion,
  lastBarDates,
  loadBars,
  loadCorporateActions,
  saveBacktestRun,
  type StrategyVersionDoc,
} from "@strategy-lab/db";
import { runBacktest, type BacktestInput } from "@strategy-lab/engine";
import type { BacktestPayload, BacktestResult } from "@strategy-lab/shared";
import { AlpacaClient } from "./data/alpaca";
import { ingestBars, type IngestReport } from "./data/ingest";
import { NO_ALPACA_KEYS, type WorkerEnv } from "./env";

/** "2024-06-30" means the end of that day (UTC); anything else is parsed as a time. */
export function parseSnapshot(s: string | undefined, now: Date): Date {
  if (!s) return now;
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T23:59:59.999Z`) : new Date(s);
  if (Number.isNaN(d.getTime())) throw new Error(`"${s}" isn't a valid snapshot date.`);
  return d;
}

/** Loads the data a strategy version needs, as known at the snapshot. */
export async function loadBacktestInput(
  db: Db,
  version: StrategyVersionDoc,
  payload: Omit<BacktestPayload, "strategyVersionId">,
  snapshotAsOf: Date,
): Promise<BacktestInput> {
  const spec = version.spec;
  if (spec.universe.type !== "symbols")
    throw new Error("Only symbol-list universes are supported.");
  const symbols = [...new Set([...spec.universe.symbols, spec.benchmark])];
  // Load everything up to the end date: earlier bars are warm-up history, never the future.
  const bars = await loadBars(db, symbols, { to: payload.range.end }, snapshotAsOf);
  const missing = symbols.filter((s) => !bars[s]?.length);
  if (missing.length === symbols.length)
    throw new Error(
      `No price data stored for ${symbols.join(", ")}. Run "npm run data:backfill" first.`,
    );
  const actions = await loadCorporateActions(db, symbols, snapshotAsOf);
  return {
    spec,
    ...(payload.parameters ? { parameters: payload.parameters } : {}),
    bars,
    actions,
    range: payload.range,
    ...(payload.outOfSampleStart ? { outOfSampleStart: payload.outOfSampleStart } : {}),
  };
}

export async function runStoredBacktest(
  db: Db,
  payload: BacktestPayload,
  opts: {
    jobId?: ObjectId;
    now?: Date;
    onProgress?: (p: number, m: string) => Promise<void> | void;
  } = {},
): Promise<{
  runId: ObjectId;
  result: BacktestResult;
  input: BacktestInput;
  version: StrategyVersionDoc;
}> {
  const now = opts.now ?? new Date();
  const version = await getStrategyVersion(db, payload.strategyVersionId);
  if (!version) throw new Error(`Strategy version ${payload.strategyVersionId} not found.`);
  const snapshotAsOf = parseSnapshot(payload.snapshotAsOf, now);
  await opts.onProgress?.(5, "Loading prices");
  const input = await loadBacktestInput(db, version, payload, snapshotAsOf);
  let last = 0;
  const result = runBacktest({
    ...input,
    onProgress: (p) => {
      if (p - last >= 10) {
        last = p;
        void opts.onProgress?.(10 + p * 0.8, "Simulating");
      }
    },
  });
  await opts.onProgress?.(95, "Saving results");
  const runId = await saveBacktestRun(db, version, result, {
    snapshotAsOf,
    ...(opts.jobId ? { jobId: opts.jobId } : {}),
    now,
  });
  return { runId, result, input, version };
}

/** Works out the date range to download, then ingests it. */
export async function refreshUniverse(
  db: Db,
  env: WorkerEnv,
  opts: {
    symbols?: string[];
    from?: string;
    to: string;
    now?: Date;
    onProgress?: (p: number, m: string) => Promise<void> | void;
  },
): Promise<IngestReport> {
  if (!env.alpaca) throw new Error(NO_ALPACA_KEYS);
  const symbols = opts.symbols?.length ? opts.symbols : env.universe;
  let from = opts.from;
  if (!from) {
    const last = await lastBarDates(db, symbols);
    const dates = Object.values(last);
    if (dates.some((d) => d === null)) from = env.dataStart;
    else {
      // Re-ask for the last week so a late or missed day gets filled in.
      const earliest = dates.sort()[0]!;
      from = new Date(Date.parse(earliest) - 7 * 86_400_000).toISOString().slice(0, 10);
    }
  }
  return ingestBars({
    db,
    alpaca: new AlpacaClient(env.alpaca),
    symbols,
    from,
    to: opts.to,
    ...(opts.now ? { now: opts.now } : {}),
    ...(opts.onProgress ? { onProgress: opts.onProgress } : {}),
  });
}

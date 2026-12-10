import type { Db, ObjectId } from "mongodb";
import {
  getStrategyVersion,
  lastBarDates,
  activeAlertSymbols,
  readyMyStockSymbols,
  retirementSymbols,
  savedTickerSymbols,
  syncMyStockCoverage,
  updateMyStock,
  loadBars,
  loadCorporateActions,
  saveBacktestRun,
  type StrategyVersionDoc,
} from "@strategy-lab/db";
import { runBacktest, type BacktestInput } from "@strategy-lab/engine";
import { MARKET_HUB_FUNDS, type BacktestPayload, type BacktestResult } from "@strategy-lab/shared";
import { AlpacaClient } from "./data/alpaca";
import { ingestBars, type IngestReport } from "./data/ingest";
import { NO_ALPACA_KEYS, type WorkerEnv } from "./env";
import { nyClock } from "./schedule";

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
    ...(payload.testShare ? { testShare: payload.testShare } : {}),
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
async function tickerSymbolsWithPrices(db: Db): Promise<string[]> {
  return withPrices(db, await savedTickerSymbols(db));
}

/** The symbols that already have some stored bars. */
async function withPrices(db: Db, symbols: readonly string[]): Promise<string[]> {
  if (!symbols.length) return [];
  const last = await lastBarDates(db, symbols);
  return symbols.filter((s) => last[s] != null);
}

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
  // The nightly refresh covers the ETF list plus everything on "My stocks".
  // Tickers with a price alert waiting are refreshed too, so the alert can fire.
  const mine = opts.symbols?.length ? [] : await readyMyStockSymbols(db);
  const watched = opts.symbols?.length ? [] : await activeAlertSymbols(db);
  // Ticker-strip symbols too, once their first download (look-up-stock) has happened,
  // so one brand-new ticker doesn't send the whole refresh back to 2016.
  const ticker = opts.symbols?.length ? [] : await tickerSymbolsWithPrices(db);
  // The market hub's funds, once refresh-market has done their first download.
  const hub = opts.symbols?.length ? [] : await withPrices(db, MARKET_HUB_FUNDS);
  // Funds inside retirement accounts and each annuity segment's index stand-in,
  // after their first download (the save queues a look-up for each).
  const retirement = opts.symbols?.length ? [] : await withPrices(db, await retirementSymbols(db));
  const symbols = opts.symbols?.length
    ? opts.symbols
    : [...new Set([...env.universe, ...mine, ...watched, ...ticker, ...hub, ...retirement])];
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
  const report = await ingestBars({
    db,
    alpaca: new AlpacaClient(env.alpaca),
    symbols,
    from,
    to: opts.to,
    ...(opts.now ? { now: opts.now } : {}),
    ...(opts.onProgress ? { onProgress: opts.onProgress } : {}),
  });
  await syncMyStockCoverage(db, mine);
  return report;
}

export interface AddStocksReport {
  ready: string[];
  notFound: string[];
  failed: string[];
  barsInserted: number;
  warnings: string[];
}

/**
 * Checks each ticker with Alpaca, then downloads full daily history for the
 * real ones and records the outcome on its "My stocks" entry.
 */
export async function addStocks(
  db: Db,
  symbols: readonly string[],
  opts: {
    alpaca: Pick<AlpacaClient, "asset" | "dailyBars" | "corporateActions">;
    dataStart: string;
    now?: Date;
    onProgress?: (p: number, m: string) => Promise<void> | void;
  },
): Promise<AddStocksReport> {
  const now = opts.now ?? new Date();
  const report: AddStocksReport = {
    ready: [],
    notFound: [],
    failed: [],
    barsInserted: 0,
    warnings: [],
  };
  const found: string[] = [];
  for (const [i, symbol] of symbols.entries()) {
    await opts.onProgress?.((10 * i) / symbols.length, `Looking up ${symbol}`);
    try {
      const asset = await opts.alpaca.asset(symbol);
      if (!asset) {
        report.notFound.push(symbol);
        await updateMyStock(db, symbol, {
          status: "not-found",
          message: "Alpaca doesn't know this ticker. Check the spelling.",
        });
        continue;
      }
      if (asset.class !== "us_equity") {
        report.notFound.push(symbol);
        await updateMyStock(db, symbol, {
          status: "not-found",
          name: asset.name,
          message: "The lab only handles US stocks and ETFs.",
        });
        continue;
      }
      found.push(symbol);
      await updateMyStock(db, symbol, {
        status: "downloading",
        name: asset.name,
        exchange: asset.exchange,
        ...(asset.status !== "active"
          ? { message: "Alpaca lists this as no longer trading. Old prices may still be there." }
          : {}),
      });
    } catch (e) {
      report.failed.push(symbol);
      await updateMyStock(db, symbol, {
        status: "failed",
        message: e instanceof Error ? e.message : String(e),
      });
    }
  }

  if (found.length) {
    try {
      const ingest = await ingestBars({
        db,
        alpaca: opts.alpaca as AlpacaClient,
        symbols: found,
        from: opts.dataStart,
        to: nyClock(now).date,
        now,
        onProgress: (p, m) => opts.onProgress?.(10 + p * 0.85, m),
      });
      report.barsInserted = ingest.barsInserted;
      report.warnings = ingest.warnings;
      await syncMyStockCoverage(db, found, now);
      for (const s of found) {
        const got = ingest.symbols.find((x) => x.symbol === s);
        if (got && got.fetched > 0) {
          report.ready.push(s);
          await updateMyStock(db, s, { status: "ready" }, now);
        } else {
          report.failed.push(s);
          await updateMyStock(
            db,
            s,
            { status: "failed", message: "Alpaca returned no daily prices for it." },
            now,
          );
        }
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      for (const s of found) {
        report.failed.push(s);
        await updateMyStock(db, s, { status: "failed", message }, now);
      }
    }
  }
  await opts.onProgress?.(
    100,
    `${report.ready.length} ready, ${report.notFound.length} not found, ${report.failed.length} failed`,
  );
  return report;
}

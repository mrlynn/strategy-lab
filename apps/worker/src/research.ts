import type { Db } from "mongodb";
import {
  barsCollection,
  getStockProfile,
  lastBarDates,
  loadBars,
  loadCorporateActions,
  replaceSymbolDirectory,
  saveStockProfile,
  saveStockStats,
  setScreenerState,
  getScreenerState,
} from "@strategy-lab/db";
import { adjustBars, computeStockStats, type AdjustedSeries } from "@strategy-lab/engine";
import { sp500Member, sp500Members, type StockStats, type SymbolInfo } from "@strategy-lab/shared";
import type { AlpacaClient } from "./data/alpaca";
import { ingestBars, type IngestReport } from "./data/ingest";
import type { TiingoClient } from "./data/tiingo";

type Progress = (p: number, m: string) => Promise<void> | void;

/** Downloads Alpaca's list of every active US stock and fund for the search box. */
export async function refreshSymbolDirectory(
  db: Db,
  alpaca: Pick<AlpacaClient, "assets">,
  now: Date = new Date(),
): Promise<number> {
  const assets = await alpaca.assets();
  const rows: SymbolInfo[] = assets
    .filter((a) => a.class === "us_equity" && a.status === "active" && a.name)
    .map((a) => {
      const symbol = a.symbol.replace("/", ".");
      const sector = sp500Member(symbol)?.sector;
      return {
        symbol,
        name: a.name,
        exchange: a.exchange,
        ...(sector ? { sector } : {}),
      };
    });
  return replaceSymbolDirectory(db, rows, now);
}

/**
 * Downloads prices for `symbols`: full history for new ones, the last week for
 * ones already stored (so a missed day gets filled in).
 */
export async function ingestSome(
  db: Db,
  alpaca: AlpacaClient,
  symbols: readonly string[],
  opts: { dataStart: string; to: string; now?: Date; onProgress?: Progress },
): Promise<IngestReport[]> {
  const last = await lastBarDates(db, symbols);
  const fresh = symbols.filter((s) => last[s] == null);
  const stored = symbols.filter((s) => last[s] != null);
  const reports: IngestReport[] = [];
  const total = symbols.length || 1;
  if (stored.length) {
    const earliest = stored.map((s) => last[s]!).sort()[0]!;
    const from = new Date(Date.parse(earliest) - 7 * 86_400_000).toISOString().slice(0, 10);
    reports.push(
      await ingestBars({
        db,
        alpaca,
        symbols: stored,
        from,
        to: opts.to,
        ...(opts.now ? { now: opts.now } : {}),
        onProgress: (p, m) => opts.onProgress?.((p * stored.length) / total, m),
      }),
    );
  }
  if (fresh.length) {
    reports.push(
      await ingestBars({
        db,
        alpaca,
        symbols: fresh,
        from: opts.dataStart,
        to: opts.to,
        ...(opts.now ? { now: opts.now } : {}),
        onProgress: (p, m) =>
          opts.onProgress?.(((stored.length + (p * fresh.length) / 100) / total) * 100, m),
      }),
    );
  }
  return reports;
}

/** Adjusted series for a batch of symbols, as known now. */
export async function loadAdjustedBatch(
  db: Db,
  symbols: readonly string[],
  now: Date,
): Promise<Map<string, AdjustedSeries>> {
  const to = now.toISOString().slice(0, 10);
  const [bars, actions] = await Promise.all([
    loadBars(db, symbols, { to }, now),
    loadCorporateActions(db, symbols, now),
  ]);
  const out = new Map<string, AdjustedSeries>();
  for (const s of symbols) {
    const list = bars[s] ?? [];
    if (list.length >= 2) out.set(s, adjustBars(s, list, actions));
  }
  return out;
}

/**
 * Works out the research numbers for each symbol with stored prices and saves them.
 * Runs in batches so memory stays small with 500+ stocks.
 */
export async function computeAndSaveStats(
  db: Db,
  symbols: readonly string[],
  opts: { now?: Date; onProgress?: Progress } = {},
): Promise<StockStats[]> {
  const now = opts.now ?? new Date();
  const spy = (await loadAdjustedBatch(db, ["SPY"], now)).get("SPY");
  const out: StockStats[] = [];
  const batch = 40;
  for (let k = 0; k < symbols.length; k += batch) {
    const group = symbols.slice(k, k + batch);
    await opts.onProgress?.((100 * k) / symbols.length, `Working out numbers for ${group[0]}…`);
    const series = await loadAdjustedBatch(db, group, now);
    const stats: StockStats[] = [];
    for (const s of group) {
      const ser = series.get(s);
      if (!ser) continue;
      const st = computeStockStats(ser, s === "SPY" ? undefined : spy);
      if (st) stats.push(st);
    }
    await saveStockStats(db, stats, now);
    out.push(...stats);
  }
  return out;
}

/** Every symbol with stored prices. */
export async function storedSymbols(db: Db): Promise<string[]> {
  return ((await barsCollection(db).distinct("meta.symbol")) as string[]).sort();
}

export interface ScreenerReport {
  downloaded: boolean;
  barsInserted: number;
  statsComputed: number;
  warnings: string[];
}

/**
 * The evening screener pass: if the screener is switched on, download new
 * prices for every S&P 500 member, then recompute the numbers for everything stored.
 */
export async function refreshScreener(
  db: Db,
  opts: {
    alpaca?: AlpacaClient;
    dataStart: string;
    tradingDate: string;
    now?: Date;
    onProgress?: Progress;
  },
): Promise<ScreenerReport> {
  const now = opts.now ?? new Date();
  const state = await getScreenerState(db);
  const report: ScreenerReport = {
    downloaded: false,
    barsInserted: 0,
    statsComputed: 0,
    warnings: [],
  };
  if (state.enabledAt && opts.alpaca) {
    const members = sp500Members().map((m) => m.symbol);
    const reports = await ingestSome(db, opts.alpaca, [...new Set(["SPY", ...members])], {
      dataStart: opts.dataStart,
      to: opts.tradingDate,
      now,
      onProgress: (p, m) => opts.onProgress?.(p * 0.8, m),
    });
    report.downloaded = true;
    report.barsInserted = reports.reduce((a, r) => a + r.barsInserted, 0);
    report.warnings = reports.flatMap((r) => r.warnings).slice(0, 50);
  }
  const symbols = await storedSymbols(db);
  const stats = await computeAndSaveStats(db, symbols, {
    now,
    onProgress: (p, m) => opts.onProgress?.((report.downloaded ? 80 : 0) + p * 0.2, m),
  });
  report.statsComputed = stats.length;
  const asOf =
    stats.find((s) => s.symbol === "SPY")?.asOf ??
    stats
      .map((s) => s.asOf)
      .sort()
      .at(-1);
  await setScreenerState(db, {
    computedAt: now,
    count: stats.length,
    ...(asOf ? { asOf } : {}),
  });
  await opts.onProgress?.(100, `Numbers ready for ${stats.length} tickers`);
  return report;
}

export interface LookUpReport {
  symbol: string;
  found: boolean;
  barsInserted: number;
  description: boolean;
  message?: string;
}

/**
 * Gets one ticker ready for its research page: checks it with Alpaca, downloads
 * its prices (or the latest days), fetches a description from Tiingo when a token
 * is set and none is stored yet, and works out its numbers.
 */
export async function lookUpStock(
  db: Db,
  symbol: string,
  opts: {
    alpaca: AlpacaClient;
    tiingo?: Pick<TiingoClient, "meta">;
    dataStart: string;
    tradingDate: string;
    now?: Date;
    onProgress?: Progress;
  },
): Promise<LookUpReport> {
  const now = opts.now ?? new Date();
  await opts.onProgress?.(5, `Looking up ${symbol}`);
  const asset = await opts.alpaca.asset(symbol);
  if (!asset || asset.class !== "us_equity") {
    await saveStockProfile(
      db,
      symbol,
      {
        notFound: true,
        error: asset
          ? "The lab only handles US stocks and funds."
          : "Alpaca doesn't know this ticker. Check the spelling.",
      },
      now,
    );
    return { symbol, found: false, barsInserted: 0, description: false };
  }
  await saveStockProfile(
    db,
    symbol,
    {
      name: asset.name,
      exchange: asset.exchange,
      status: asset.status,
      notFound: undefined,
      error: undefined,
    },
    now,
  );

  let description = false;
  const profile = await getStockProfile(db, symbol);
  if (opts.tiingo && !profile?.description) {
    try {
      const meta = await opts.tiingo.meta(symbol);
      if (meta?.description) {
        await saveStockProfile(db, symbol, { description: meta.description }, now);
        description = true;
      }
    } catch {
      // A description is a nice extra; prices matter more.
    }
  }

  await opts.onProgress?.(15, `Downloading ${symbol}'s prices`);
  const want = symbol === "SPY" ? [symbol] : [symbol, "SPY"];
  const reports = await ingestSome(db, opts.alpaca, want, {
    dataStart: opts.dataStart,
    to: opts.tradingDate,
    now,
    onProgress: (p, m) => opts.onProgress?.(15 + p * 0.75, m),
  });
  const barsInserted = reports.reduce((a, r) => a + r.barsInserted, 0);
  await computeAndSaveStats(db, want, { now });
  const got = (await lastBarDates(db, [symbol]))[symbol];
  await opts.onProgress?.(100, got ? `${symbol} is ready` : `No prices for ${symbol}`);
  if (!got) {
    await saveStockProfile(db, symbol, { error: "Alpaca returned no daily prices for it." }, now);
    return { symbol, found: true, barsInserted, description, message: "No prices." };
  }
  return { symbol, found: true, barsInserted, description };
}

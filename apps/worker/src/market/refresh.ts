import {
  followedNewsSymbols,
  lastBarDates,
  saveEarnings,
  saveMarketSeries,
  saveMarketStatus,
  upsertNewsItems,
} from "@strategy-lab/db";
import {
  CRYPTO_PAIRS,
  FRED_SERIES,
  MARKET_HUB_FUNDS,
  addDays,
  type AppSettings,
} from "@strategy-lab/shared";
import type { Db } from "mongodb";
import type { WorkerEnv } from "../env";
import { AlpacaNews } from "../news/sources";
import { nyClock } from "../schedule";
import { refreshUniverse } from "../services";
import { fetchCryptoCloses, fetchEarnings, fetchFredSeries } from "./sources";

/** Funds whose news counts as "market" news: they're tagged on macro stories. */
export const MARKET_NEWS_FUNDS = ["SPY", "QQQ", "DIA", "IWM"];

export interface MarketRefreshReport {
  fundsAdded: string[];
  fred: Record<string, number>;
  crypto: Record<string, number>;
  marketNews: number;
  earnings: number | null;
  problems: string[];
}

type FetchLike = typeof fetch;

/**
 * Everything the market hub shows that the nightly price refresh doesn't
 * already cover. Each source is independent: one failing is noted in plain
 * words on the hub and the rest still update.
 */
export async function refreshMarket(
  db: Db,
  env: WorkerEnv,
  settings: AppSettings,
  opts: {
    now?: Date;
    fetchImpl?: FetchLike;
    onProgress?: (p: number, m: string) => Promise<void> | void;
  } = {},
): Promise<MarketRefreshReport> {
  const now = opts.now ?? new Date();
  const today = nyClock(now).date;
  const fetchImpl = opts.fetchImpl ?? fetch;
  const progress = opts.onProgress ?? (() => {});
  const report: MarketRefreshReport = {
    fundsAdded: [],
    fred: {},
    crypto: {},
    marketNews: 0,
    earnings: null,
    problems: [],
  };
  const problem = (what: string, e: unknown) =>
    report.problems.push(`${what}: ${e instanceof Error ? e.message : String(e)}`);

  // 1. Funds the hub needs (sector funds, gold, oil, bonds, dollar) that were never downloaded.
  if (env.alpaca) {
    const last = await lastBarDates(db, MARKET_HUB_FUNDS);
    const missing = MARKET_HUB_FUNDS.filter((s) => !last[s]);
    if (missing.length) {
      await progress(5, `Downloading price history for ${missing.join(", ")}`);
      try {
        await refreshUniverse(db, env, { symbols: missing, to: today, now });
        report.fundsAdded = missing;
      } catch (e) {
        problem("Fund prices", e);
      }
    }
  } else report.problems.push("No Alpaca keys, so fund prices and Bitcoin can't update.");

  // 2. FRED: index levels, yields, VIX, oil, dollar. About 15 months, for the 1-month view and beyond.
  const from = addDays(today, -460);
  const ids = Object.keys(FRED_SERIES);
  for (const [i, id] of ids.entries()) {
    await progress(
      20 + (i / ids.length) * 40,
      `Reading ${FRED_SERIES[id as keyof typeof FRED_SERIES]} from FRED`,
    );
    try {
      const pts = await fetchFredSeries(id, from, fetchImpl);
      await saveMarketSeries(db, `fred:${id}`, pts, now);
      report.fred[id] = pts.length;
    } catch (e) {
      problem(`FRED ${id}`, e);
    }
  }

  // 3. Bitcoin.
  await progress(62, "Reading Bitcoin prices");
  for (const pair of CRYPTO_PAIRS) {
    try {
      const pts = await fetchCryptoCloses(pair, from, env.alpaca, fetchImpl);
      await saveMarketSeries(db, `crypto:${pair}`, pts, now);
      report.crypto[pair] = pts.length;
    } catch (e) {
      problem(pair, e);
    }
  }

  // 4. Market-wide headlines (stories tagged with the big index funds), for "Today's story".
  if (env.alpaca && settings.news.sources.alpaca) {
    await progress(72, "Reading market headlines");
    try {
      const items = await new AlpacaNews(env.alpaca, fetchImpl).news(
        MARKET_NEWS_FUNDS,
        new Date(now.getTime() - 4 * 86_400_000).toISOString(),
        undefined,
        80,
      );
      report.marketNews = await upsertNewsItems(db, items, now);
    } catch (e) {
      problem("Market headlines", e);
    }
  }

  // 5. Earnings dates for your stocks (optional free Finnhub key).
  if (env.finnhubKey) {
    await progress(80, "Looking up earnings dates for your stocks");
    try {
      const funds = new Set([...MARKET_HUB_FUNDS, ...MARKET_NEWS_FUNDS]);
      const symbols = (await followedNewsSymbols(db, now))
        .filter((s) => !funds.has(s))
        .slice(0, 60);
      const items = await fetchEarnings(
        env.finnhubKey,
        symbols,
        today,
        addDays(today, 35),
        fetchImpl,
      );
      await saveEarnings(db, items, symbols, now);
      report.earnings = items.length;
    } catch (e) {
      problem("Earnings dates", e);
    }
  }

  await saveMarketStatus(db, {
    at: now,
    problems: report.problems,
    earningsSource: env.finnhubKey ? "finnhub" : "none",
  });
  await progress(
    100,
    report.problems.length ? `Done, with ${report.problems.length} problem(s)` : "Done",
  );
  return report;
}

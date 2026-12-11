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
  // The hub shows these to you, so they're plain words. The technical detail
  // goes to the worker log for debugging.
  const problem = (plain: string, e: unknown) => {
    console.warn(`[market] ${plain}:`, e instanceof Error ? e.message : e);
    report.problems.push(plain);
  };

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
        problem("Price history for the sector, gold, oil and bond funds", e);
      }
    }
  } else
    report.problems.push("Fund prices and Bitcoin, because there are no Alpaca keys in .env.local");

  // 2. FRED: index levels, yields, VIX, oil, dollar. About 15 months, for the 1-month view and beyond.
  const from = addDays(today, -460);
  const ids = Object.keys(FRED_SERIES) as (keyof typeof FRED_SERIES)[];
  const fredMissed: string[] = [];
  for (const [i, id] of ids.entries()) {
    await progress(20 + (i / ids.length) * 40, `Reading ${FRED_SERIES[id]} from FRED`);
    try {
      const pts = await fetchFredSeries(id, from, fetchImpl);
      await saveMarketSeries(db, `fred:${id}`, pts, now);
      report.fred[id] = pts.length;
    } catch (e) {
      console.warn(`[market] FRED ${id}:`, e instanceof Error ? e.message : e);
      fredMissed.push(FRED_SERIES[id]);
    }
  }
  if (fredMissed.length)
    report.problems.push(
      fredMissed.length === ids.length
        ? "Index levels, interest rates, the VIX, oil and the dollar, because the Federal Reserve's data site didn't answer"
        : `${listInWords(fredMissed)}, because the Federal Reserve's data site didn't answer`,
    );

  // 3. Bitcoin.
  await progress(62, "Reading Bitcoin prices");
  for (const pair of CRYPTO_PAIRS) {
    try {
      const pts = await fetchCryptoCloses(pair, from, env.alpaca, fetchImpl);
      await saveMarketSeries(db, `crypto:${pair}`, pts, now);
      report.crypto[pair] = pts.length;
    } catch (e) {
      problem(pair === "BTC/USD" ? "Bitcoin" : pair, e);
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
      problem("Earnings dates for your stocks", e);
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

function listInWords(items: string[]): string {
  if (items.length <= 2) return items.join(" and ");
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

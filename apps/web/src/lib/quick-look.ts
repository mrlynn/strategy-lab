import "server-only";
import {
  enqueueJob,
  getMyStock,
  getStockProfile,
  getSymbolInfo,
  jobsCollection,
  listNews,
} from "@strategy-lab/db";
import { computeStockStats } from "@strategy-lab/engine";
import { positionOf, sp500Member, trendLabel, type TrendLabel } from "@strategy-lab/shared";
import { getDb } from "./db";
import { ETF_NAMES } from "./format";
import { loadPortfolio } from "./holdings";
import { loadAdjusted, round2 } from "./prices";

/** Everything the quick-look panel shows for one ticker. JSON-safe. */
export interface QuickLookData {
  symbol: string;
  /** ready: prices are here. fetching: the worker is downloading them. notFound: no such ticker. */
  status: "ready" | "fetching" | "notFound";
  message: string | null;
  name: string | null;
  exchange: string | null;
  sector: string | null;
  sp500: boolean;
  description: string | null;
  onMyStocks: boolean;
  price: {
    /** Last stored close as quoted that day (not adjusted). */
    lastClose: number;
    asOf: string;
    /** Change from the close before, as a fraction. */
    dayChangePct: number | null;
  } | null;
  /** Adjusted closes for up to five years, for the little chart. */
  chart: { dates: string[]; closes: number[] } | null;
  facts: {
    y1: number | null;
    m1: number | null;
    spy1y: number | null;
    fromHigh52: number;
    high52Date: string;
    maxDrawdown1y: number | null;
    trend: TrendLabel;
    above200: boolean | null;
  } | null;
  owned: {
    shares: number;
    value: number | null;
    gain: number | null;
    gainPct: number | null;
    weight: number | null;
  } | null;
  news: {
    id: string;
    headline: string;
    url: string;
    outlet: string;
    publishedAt: string;
    summary: string | null;
  }[];
}

const FIVE_YEARS = 5 * 252 + 5;
const todayUtc = () => new Date().toISOString().slice(0, 10);

export async function loadQuickLook(symbol: string): Promise<QuickLookData> {
  const db = getDb();
  const [adjusted, stock, profile, dirInfo, pf, newsDocs] = await Promise.all([
    loadAdjusted([symbol, "SPY"]),
    getMyStock(db, symbol),
    getStockProfile(db, symbol),
    getSymbolInfo(db, symbol),
    loadPortfolio(),
    listNews(db, { symbols: [symbol], aboutOnly: true, limit: 5 }),
  ]);
  const member = sp500Member(symbol);
  const series = adjusted.get(symbol);
  const pos = positionOf(pf, symbol);

  const base: QuickLookData = {
    symbol,
    status: "ready",
    message: null,
    name:
      stock?.name ?? profile?.name ?? dirInfo?.name ?? member?.name ?? ETF_NAMES[symbol] ?? null,
    exchange: stock?.exchange ?? profile?.exchange ?? dirInfo?.exchange ?? null,
    sector: member?.sector ?? null,
    sp500: Boolean(member),
    description: profile?.description ?? null,
    onMyStocks: Boolean(stock),
    price: null,
    chart: null,
    facts: null,
    owned: pos
      ? {
          shares: pos.shares,
          value: pos.value,
          gain: pos.gain,
          gainPct: pos.gainPct,
          weight: pos.weight,
        }
      : null,
    news: newsDocs.map((n) => ({
      id: n._id,
      headline: n.headline,
      url: n.url,
      outlet: n.outlet ?? (n.source === "sec" ? "SEC EDGAR" : "News"),
      publishedAt: n.publishedAt.toISOString(),
      summary: n.ai?.summary ?? n.plain ?? n.teaser ?? null,
    })),
  };

  if (!series) {
    if (profile?.notFound)
      return {
        ...base,
        status: "notFound",
        message: profile.error ?? "No prices for this ticker.",
      };
    // Same as opening the full page: ask the worker to download its prices.
    const job = await jobsCollection(db).findOne(
      { type: "look-up-stock", "payload.symbol": symbol },
      { sort: { createdAt: -1 } },
    );
    if (job && (job.status === "failed" || job.status === "complete"))
      return { ...base, status: "notFound", message: "Couldn't download prices for this ticker." };
    if (!job)
      await enqueueJob(
        db,
        "look-up-stock",
        { symbol },
        { dedupeKey: `look-up:${symbol}:${todayUtc()}`, maxAttempts: 1 },
      );
    return {
      ...base,
      status: "fetching",
      message: job?.status === "queued" ? "Waiting for the worker (is npm run dev running?)" : null,
    };
  }

  const n = series.dates.length;
  const adj = series.adj.c;
  const stats = computeStockStats(series, adjusted.get("SPY"));
  const from = Math.max(0, n - FIVE_YEARS);
  return {
    ...base,
    price: {
      lastClose: series.raw.c[n - 1]!,
      asOf: series.dates[n - 1]!,
      dayChangePct: n >= 2 ? adj[n - 1]! / adj[n - 2]! - 1 : null,
    },
    chart: { dates: series.dates.slice(from), closes: adj.slice(from).map(round2) },
    facts: stats
      ? {
          y1: stats.change.y1,
          m1: stats.change.m1,
          spy1y: stats.spy1y,
          fromHigh52: stats.fromHigh52,
          high52Date: stats.high52Date,
          maxDrawdown1y: stats.maxDrawdown1y,
          trend: trendLabel(stats),
          above200: stats.above200,
        }
      : null,
  };
}

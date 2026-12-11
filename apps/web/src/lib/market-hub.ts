import "server-only";
import {
  COLLECTIONS,
  activeAlertSymbols,
  jobsCollection,
  latestDailySignals,
  listNews,
  listPots,
  loadBars,
  loadCorporateActions,
  loadEarnings,
  loadMarketSeries,
  loadMarketStatus,
  politicianTradesCollection,
  savedTickerSymbols,
  unseenTriggeredAlerts,
  type NewsItemDoc,
  type PoliticianTradeDoc,
  type PriceAlertDoc,
} from "@strategy-lab/db";
import { adjustBars } from "@strategy-lab/engine";
import {
  CRYPTO_PAIRS,
  MARKET_HUB_FUNDS,
  PULSE,
  SECTORS,
  addDays,
  buildTile,
  pickLesson,
  upcomingCalendar,
  type CalendarItem,
  type Lesson,
  type Mover,
  type PulseTile,
  type SectorTile,
  type SeriesPoint,
  type SignalAction,
} from "@strategy-lab/shared";
import { getDb } from "./db";
import { latestPrices, loadPortfolio, type PortfolioView } from "./holdings";
import { nyDate } from "./ny";
import { loadAwards } from "./rsu";

/** Funds tagged on market-wide stories; their headlines are "the market's news". */
export const MARKET_NEWS_FUNDS = ["SPY", "QQQ", "DIA", "IWM"];

export interface HubSignal {
  strategy: string;
  symbol: string;
  action: SignalAction;
  isNew: boolean;
}

export interface NextVest {
  symbol: string;
  date: string;
  days: number;
  shares: number;
  value: number | null;
}

export interface MarketHub {
  today: string;
  /** The latest trading day in the hub's fund prices. */
  asOf: string | null;
  tiles: PulseTile[];
  sectors: SectorTile[];
  headlines: Pick<NewsItemDoc, "_id" | "headline" | "url" | "outlet" | "publishedAt" | "symbols">[];
  money: {
    portfolio: PortfolioView;
    spyDay: number | null;
    nextVest: NextVest | null;
    awardsUnvestedValue: number | null;
    awardCount: number;
  };
  signals: {
    following: number;
    actionable: HubSignal[];
    alerts: PriceAlertDoc[];
    pots: {
      id: string;
      name: string;
      value: number | null;
      totalReturn: number | null;
      benchmarkReturn: number | null;
      orders: number;
    }[];
  };
  movers: Mover[];
  congress: PoliticianTradeDoc[];
  calendar: CalendarItem[];
  econRunsOut: boolean;
  earningsSource: "finnhub" | "none";
  lesson: Lesson;
  status: { at: string | null; problems: string[]; busy: boolean };
}

/** Adjusted closes for the last ~15 months of each fund, as date/value points. */
async function fundPoints(symbols: readonly string[]): Promise<Map<string, SeriesPoint[]>> {
  const now = new Date();
  const db = getDb();
  const from = addDays(now.toISOString().slice(0, 10), -460);
  const [bars, actions] = await Promise.all([
    loadBars(db, symbols, { from, to: now.toISOString().slice(0, 10) }, now),
    loadCorporateActions(db, symbols, now),
  ]);
  const out = new Map<string, SeriesPoint[]>();
  for (const s of symbols) {
    const list = bars[s] ?? [];
    if (list.length < 2) continue;
    const a = adjustBars(s, list, actions);
    out.set(
      s,
      a.dates.map((date, i) => ({ date, value: a.adj.c[i]! })),
    );
  }
  return out;
}

const change = (pts: SeriesPoint[] | undefined, back: number): number | null => {
  if (!pts || pts.length <= back) return null;
  const a = pts.at(-1)!.value;
  const b = pts[pts.length - 1 - back]!.value;
  return b ? a / b - 1 : null;
};

export interface MarketPulse {
  today: string;
  asOf: string | null;
  tiles: PulseTile[];
  sectors: SectorTile[];
  headlines: MarketHub["headlines"];
  fundSeries: Map<string, SeriesPoint[]>;
}

/** The market part of the hub (pulse, sectors, headlines): also what Ask AI looks up. */
export async function loadMarketPulse(): Promise<MarketPulse> {
  const db = getDb();
  const today = nyDate();
  const funds = [
    ...new Set([
      ...PULSE.map((p) => p.fund).filter((s): s is string => Boolean(s)),
      ...SECTORS.map((s) => s.symbol),
    ]),
  ];
  const seriesIds = [
    ...PULSE.filter((p) => p.fred).map((p) => `fred:${p.fred}`),
    ...CRYPTO_PAIRS.map((c) => `crypto:${c}`),
  ];
  const [fundSeries, series, headlines] = await Promise.all([
    fundPoints(funds),
    loadMarketSeries(db, seriesIds),
    listNews(db, {
      symbols: MARKET_NEWS_FUNDS,
      kinds: ["article"],
      from: new Date(Date.now() - 4 * 86_400_000),
      limit: 6,
    }),
  ]);
  const tiles = PULSE.map((def) =>
    buildTile(def, {
      fred: def.crypto
        ? series.get(`crypto:${def.crypto}`)
        : def.fred
          ? series.get(`fred:${def.fred}`)
          : null,
      fund: def.fund ? fundSeries.get(def.fund) : null,
    }),
  );
  const sectors: SectorTile[] = SECTORS.map((s) => {
    const pts = fundSeries.get(s.symbol);
    return { ...s, day: change(pts, 1), month: change(pts, 21), asOf: pts?.at(-1)?.date ?? null };
  });
  return {
    today,
    asOf: fundSeries.get("SPY")?.at(-1)?.date ?? null,
    tiles,
    sectors,
    headlines: headlines.map(({ _id, headline, url, outlet, publishedAt, symbols }) => ({
      _id,
      headline,
      url,
      outlet,
      publishedAt,
      symbols,
    })),
    fundSeries,
  };
}

/** Everything on the market hub, in one go. */
export async function loadMarketHub(): Promise<MarketHub> {
  const db = getDb();
  const [pulse, portfolio, awards, readings, alerts, pots, earnings, status, busy] =
    await Promise.all([
      loadMarketPulse(),
      loadPortfolio(),
      loadAwards(),
      latestDailySignals(db),
      unseenTriggeredAlerts(db),
      listPots(db),
      loadEarnings(db),
      loadMarketStatus(db),
      jobsCollection(db).countDocuments({
        type: { $in: ["refresh-market", "refresh-bars"] },
        status: { $in: ["queued", "running"] },
      }),
    ]);
  const { today, asOf, tiles, sectors, headlines, fundSeries } = pulse;
  const spy = fundSeries.get("SPY");

  // 4. My money.
  let nextVest: NextVest | null = null;
  for (const g of awards.grants) {
    const n = g.summary.next;
    if (!n || g.summary.daysToNext == null) continue;
    if (!nextVest || n.date < nextVest.date)
      nextVest = {
        symbol: g.grant.symbol,
        date: n.date,
        days: g.summary.daysToNext,
        shares: n.shares,
        value: g.summary.price != null ? n.shares * g.summary.price : null,
      };
  }

  // 5. Signals and alerts.
  const actionable: HubSignal[] = [];
  for (const r of readings) {
    const prev = new Map((r.previous?.rows ?? []).map((x) => [x.symbol, x.action]));
    for (const row of r.latest?.rows ?? [])
      if ((row.action === "buy" || row.action === "sell") && !row.longTerm)
        actionable.push({
          strategy: r.follow.name,
          symbol: row.symbol,
          action: row.action,
          isNew: r.previous != null && prev.get(row.symbol) !== row.action,
        });
  }

  // 6. Movers among everything you own or follow.
  const owned = new Set(portfolio.rows.map((r) => r.holding.symbol));
  const awardSyms = new Set(awards.grants.map((g) => g.grant.symbol));
  const [mine, watched, ticker] = await Promise.all([
    db.collection<{ symbol: string }>(COLLECTIONS.myStocks).distinct("symbol", {}),
    activeAlertSymbols(db),
    savedTickerSymbols(db),
  ]);
  const myStocks = new Set(mine as string[]);
  const watchSet = new Set([...watched, ...ticker]);
  // Market funds are already in the pulse and heatmap; keep them here only if you own them.
  const hubFunds = new Set([...MARKET_HUB_FUNDS, ...MARKET_NEWS_FUNDS]);
  const followed = [...new Set([...owned, ...awardSyms, ...myStocks, ...watchSet])].filter(
    (s) => owned.has(s) || !hubFunds.has(s),
  );
  const prices = await latestPrices(followed);
  const dayGain = new Map(portfolio.rows.map((r) => [r.holding.symbol, r.dayGain]));
  const movers: Mover[] = [];
  for (const symbol of followed) {
    const p = prices.get(symbol);
    if (!p || p.dayChange == null) continue;
    // Only the latest trading day: a stale price would look like today's move.
    if (asOf && p.date < asOf) continue;
    const tags = [
      ...(owned.has(symbol) ? ["You own it"] : []),
      ...(awardSyms.has(symbol) ? ["Stock award"] : []),
      ...(myStocks.has(symbol) && !owned.has(symbol) ? ["My stocks"] : []),
      ...(watchSet.has(symbol) && !owned.has(symbol) && !myStocks.has(symbol) ? ["Watching"] : []),
    ];
    movers.push({
      symbol,
      dayChange: p.dayChange,
      close: p.close,
      date: p.date,
      tags,
      ...(owned.has(symbol) ? { dayGain: dayGain.get(symbol) ?? null } : {}),
    });
  }

  // Congress trades in things you own or follow, reported in the last three weeks.
  const mineOrOwned = [...new Set([...owned, ...awardSyms, ...myStocks])];
  const congress = mineOrOwned.length
    ? await politicianTradesCollection(db)
        .find({
          symbol: { $in: mineOrOwned },
          disclosedDate: { $gte: addDays(today, -21) },
        })
        .sort({ disclosedDate: -1, amountMin: -1 })
        .limit(6)
        .toArray()
    : [];

  // 7. Calendar.
  const { items: calendar, econRunsOut } = upcomingCalendar(today, earnings?.items ?? [], 14);

  // 8. Learn one thing.
  const lesson = pickLesson({ today, tiles, sectors, calendar });

  return {
    today,
    asOf,
    tiles,
    sectors,
    headlines,
    money: {
      portfolio,
      spyDay: change(spy, 1),
      nextVest,
      awardsUnvestedValue: awards.totals.unvestedValue,
      awardCount: awards.grants.length,
    },
    signals: {
      following: readings.length,
      actionable,
      alerts,
      pots: pots
        .filter((p) => p.status === "active")
        .map((p) => ({
          id: p._id.toHexString(),
          name: p.name,
          value: p.latest?.value ?? null,
          totalReturn: p.latest?.totalReturn ?? null,
          benchmarkReturn: p.latest?.benchmarkReturn ?? null,
          orders: p.latest?.orders.length ?? 0,
        })),
    },
    movers,
    congress,
    calendar,
    econRunsOut,
    earningsSource: status?.earningsSource ?? "none",
    lesson,
    status: {
      at: status?.at.toISOString() ?? null,
      problems: plainProblems(status?.problems ?? []),
      busy: busy > 0,
    },
  };
}

/**
 * Refreshes before the plain-words change saved raw notes like
 * "FRED SP500: fetch failed". Fold those into one readable line so an old
 * status doesn't show source codes.
 */
function plainProblems(problems: string[]): string[] {
  const raw = problems.filter((p) => /^FRED [A-Z0-9]+:/.test(p));
  const rest = problems.filter((p) => !raw.includes(p));
  return raw.length
    ? [
        "Some index levels and interest rates, because the Federal Reserve's data site didn't answer",
        ...rest,
      ]
    : rest;
}

import "server-only";
import {
  backtestRunsCollection,
  getRun,
  enqueueJob,
  getMyStock,
  getNewsRollup,
  listAlerts,
  listNotes,
  getStockProfile,
  latestDailySignals,
  listNews,
  listPoliticians,
  listPoliticianTrades,
  listPots,
  listStockStats,
  listStrategies,
  strategyVersionsCollection,
} from "@strategy-lab/db";
import { computeStockStats, sma, type AdjustedSeries } from "@strategy-lab/engine";
import {
  positionOf,
  SCORE_LABEL,
  SCREEN_PRESETS,
  screenPreset,
  sharesText,
  sortStats,
  sp500Member,
  sp500Members,
  sectorStory,
  upcomingCalendar,
  VIX_MOOD,
  type ChartDataset,
} from "@strategy-lab/shared";
import { z } from "zod";
import { loadBuyCheck } from "../buy-check";
import { getDb } from "../db";
import { ETF_NAMES, fixed, money, pct, signedPct } from "../format";
import { loadPortfolio } from "../holdings";
import { loadAdjusted } from "../prices";
import { searchSymbols } from "../research";
import { loadMarketPulse } from "../market-hub";
import { loadRetirement } from "../retirement";
import { loadAwards } from "../rsu";
import { dropEpisodes, indexOnOrAfter, lumpSum } from "../whatif";
import {
  compareChart,
  donutSlices,
  drawdownChart,
  equityChart,
  priceChart,
  thinLines as thin,
} from "./charts";
import { overviewFacts, runFacts, stockFacts } from "./facts";
import type { ToolDefinition } from "./ollama";
import { conditionSchema } from "./prompts";
import { factLines, type NewDataset, type Sheet } from "./sheet";
import { checkFacts, checkIdea } from "../idea-check";
import { ideaHref } from "../idea-link";

/**
 * The assistant's toolbox: read-only lookups over the app's own data. The
 * model asks for one by name, the app runs it and adds what it found to the
 * conversation's fact sheet, and the model reads those facts back. Nothing
 * here changes data, places orders or spends money.
 */

export interface AiTool<S extends z.ZodType = z.ZodType> {
  name: string;
  /** For the model: what it's for and when to use it. */
  description: string;
  schema: S;
  /** For the person, while it runs: "Getting NVDA's price history". */
  step: (args: z.infer<S>) => string;
  /** Adds facts to the sheet. May return a note for the model (e.g. "no prices yet"). */
  run: (args: z.infer<S>, sheet: Sheet) => Promise<string | void>;
}

/** A chart made elsewhere, ready to number on this sheet. */
function withoutId(d: ChartDataset): NewDataset {
  const copy: Partial<ChartDataset> = { ...d };
  delete copy.id;
  return copy as NewDataset;
}

const tool = <S extends z.ZodType>(t: AiTool<S>): AiTool<S> => t;

const ticker = z
  .string()
  .regex(/^[A-Za-z][A-Za-z.]{0,5}$/)
  .describe("Stock or fund ticker, like AAPL or SPY");

const up = (s: string) => s.trim().toUpperCase();

const todayUtc = () => new Date().toISOString().slice(0, 10);

/**
 * Starts a price download for tickers the app hasn't stored yet (the same job
 * a stock page starts), and says so for the model.
 */
async function missingPrices(symbols: readonly string[]): Promise<string> {
  const db = getDb();
  const started: string[] = [];
  const unknown: string[] = [];
  for (const symbol of symbols) {
    const profile = await getStockProfile(db, symbol);
    if (profile?.notFound) {
      unknown.push(symbol);
      continue;
    }
    await enqueueJob(
      db,
      "look-up-stock",
      { symbol },
      { dedupeKey: `look-up:${symbol}:${todayUtc()}`, maxAttempts: 1 },
    );
    started.push(symbol);
  }
  return [
    started.length
      ? `No stored prices for ${started.join(", ")} yet. The app has started downloading them, which takes about a minute; tell the person to ask again shortly.`
      : "",
    unknown.length ? `${unknown.join(", ")} couldn't be found by the data provider.` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

function correlation(a: readonly number[], b: readonly number[]): number | null {
  if (a.length < 40) return null;
  const ma = a.reduce((s, v) => s + v, 0) / a.length;
  const mb = b.reduce((s, v) => s + v, 0) / b.length;
  let cov = 0;
  let va = 0;
  let vb = 0;
  for (let k = 0; k < a.length; k++) {
    cov += (a[k]! - ma) * (b[k]! - mb);
    va += (a[k]! - ma) ** 2;
    vb += (b[k]! - mb) ** 2;
  }
  return va && vb ? cov / Math.sqrt(va * vb) : null;
}

/** Daily moves of each series over the last `days` dates they all share. */
function sharedMoves(series: AdjustedSeries[], days = 252): number[][] {
  const sets = series.map((s) => new Map(s.dates.map((d, i) => [d, s.adj.c[i]!])));
  const dates = series[0]!.dates.filter((d) => sets.every((m) => m.has(d))).slice(-(days + 1));
  return sets.map((m) => dates.slice(1).map((d, i) => m.get(d)! / m.get(dates[i]!)! - 1));
}

const PERIODS = { "1m": "m1", "3m": "m3", "6m": "m6", "1y": "y1", "3y": "y3", "5y": "y5" } as const;
const PERIOD_WORDS = {
  "1m": "1 month",
  "3m": "3 months",
  "6m": "6 months",
  "1y": "1 year",
  "3y": "3 years",
  "5y": "5 years",
} as const;

const MARKET_FUNDS = [
  "SPY",
  "QQQ",
  "DIA",
  "IWM",
  "XLK",
  "XLF",
  "XLV",
  "XLE",
  "XLY",
  "XLP",
  "XLI",
  "XLU",
  "XLB",
  "XLRE",
  "XLC",
];

/** "about 8 months" / "about 2.5 years" between two YYYY-MM-DD dates. */
export function spanText(from: string, to: string): string {
  const days = (Date.parse(to) - Date.parse(from)) / 86_400_000;
  if (days < 45) return `${Math.max(1, Math.round(days))} days`;
  const months = days / 30.44;
  if (months < 18) return `about ${Math.round(months)} months`;
  return `about ${(months / 12).toFixed(1)} years`;
}

export const TOOLS = [
  tool({
    name: "find_ticker",
    description:
      "Find the ticker for a company or fund by name (e.g. 'apple', 'nvidia', 'gold fund'). Use it when the person names a company without its ticker.",
    schema: z.object({ query: z.string().min(1).max(60).describe("Company or fund name") }),
    step: (a) => `Looking up the ticker for “${a.query}”`,
    async run(a, sheet) {
      const hits = await searchSymbols(a.query, 8);
      sheet.source = "Ticker list";
      sheet.add(
        `Tickers matching “${a.query}”`,
        hits.length
          ? hits
              .map((h) => `${h.symbol} (${h.name}${h.exchange ? `, ${h.exchange}` : ""})`)
              .join("; ")
          : "none found",
      );
    },
  }),

  tool({
    name: "stock_overview",
    description:
      "Everything the app knows about one stock or fund: price and changes over 1 month to 5 years, versus the S&P 500, distance from its 1-year high, trend (50/200-day averages), RSI, MACD, volatility, beta, worst drops, how common chart setups played out before versus any day, the person's own position in it, their backtests on it and price alerts. Start here for most questions about a single stock.",
    schema: z.object({ symbol: ticker }),
    step: (a) => `Reading ${up(a.symbol)}'s prices and setups`,
    async run(a, sheet) {
      const s = up(a.symbol);
      const before = sheet.facts.length;
      await stockFacts(s, sheet);
      if (sheet.facts.length === before) return missingPrices([s]);
      const ser = (await loadAdjusted([s])).get(s);
      if (ser)
        sheet.chart(priceChart(s, ser.dates, ser.adj.c, sma(ser.adj.c, 50), sma(ser.adj.c, 200)));
      sheet.step({
        kind: "link",
        label: `Open ${s}'s page`,
        href: `/stocks/${encodeURIComponent(s)}`,
      });
    },
  }),

  tool({
    name: "compare_stocks",
    description:
      "Compare 2 to 8 stocks or funds side by side over one period: change, versus the S&P 500, volatility, worst drop in the past year, beta, and how closely they move together (correlation). Use for 'X vs Y' questions and to see how spread out a group of holdings really is.",
    schema: z.object({
      symbols: z.array(ticker).min(2).max(8),
      period: z.enum(["1m", "3m", "6m", "1y", "3y", "5y"]).default("1y"),
    }),
    step: (a) => `Comparing ${a.symbols.map(up).join(", ")}`,
    async run(a, sheet) {
      const syms = [...new Set(a.symbols.map(up))];
      const series = await loadAdjusted([...syms, "SPY"]);
      const spy = series.get("SPY");
      const have = syms.filter((s) => series.has(s));
      const missing = syms.filter((s) => !series.has(s));
      const key = PERIODS[a.period];
      const words = PERIOD_WORDS[a.period];
      sheet.source = "Prices";
      const spyStats = spy ? computeStockStats(spy) : null;
      if (spyStats)
        sheet.add(`S&P 500 fund (SPY) change over ${words}`, signedPct(spyStats.change[key]));
      for (const s of have) {
        const st = computeStockStats(series.get(s)!, spy);
        if (!st) continue;
        sheet.add(
          `${s} over ${words}`,
          [
            `change ${signedPct(st.change[key])}`,
            `volatility ${pct(st.volatility1y, 0)} a year`,
            `worst drop in the past year ${pct(st.maxDrawdown1y)}`,
            `beta ${fixed(st.beta1y)}`,
            `${pct(-st.fromHigh52)} below its 1-year high`,
            st.above200 == null
              ? ""
              : st.above200
                ? "above its 200-day average"
                : "below its 200-day average",
          ]
            .filter(Boolean)
            .join("; "),
        );
      }
      if (have.length >= 2) {
        const moves = sharedMoves(have.map((s) => series.get(s)!));
        const pairs: string[] = [];
        for (let i = 0; i < have.length; i++)
          for (let j = i + 1; j < have.length; j++) {
            const c = correlation(moves[i]!, moves[j]!);
            if (c != null) pairs.push(`${have[i]}–${have[j]} ${fixed(c, 2)}`);
          }
        if (pairs.length)
          sheet.add(
            "How closely they moved together day to day over the past year (correlation, -1 to 1)",
            pairs.join("; "),
            "1 means they always moved together, 0 means no link. Pairs near 1 don't spread risk much.",
          );
      }
      if (have.length) {
        const days = { "1m": 21, "3m": 63, "6m": 126, "1y": 252, "3y": 756, "5y": 1260 }[a.period];
        const all = spy && !have.includes("SPY") ? [...have, "SPY"] : have;
        const sets = all.map(
          (s) => new Map(series.get(s)!.dates.map((d, i) => [d, series.get(s)!.adj.c[i]!])),
        );
        const dates = series
          .get(have[0]!)!
          .dates.filter((d) => sets.every((m) => m.has(d)))
          .slice(-(days + 1));
        if (dates.length > 1)
          sheet.chart(
            compareChart(
              `${all.join(", ")} over ${words}`,
              dates,
              all.map((s, k) => ({
                label: s,
                values: dates.map((d) => sets[k]!.get(d) ?? null),
                ...(s === "SPY" && !syms.includes("SPY") ? { muted: true } : {}),
              })),
            ),
          );
        sheet.step({
          kind: "link",
          label: "Open them in Compare",
          href: `/compare?symbols=${have.join(",")}`,
        });
      }
      if (missing.length) return missingPrices(missing);
    },
  }),

  tool({
    name: "big_drops",
    description:
      "Every big fall from a high in a stock's stored history (default 20% or more): when it started, how deep, when it bottomed, and how long it took to get back. Also what the worst fall would mean in dollars for the person's own position. Use for 'how bad could it get', crash and risk questions.",
    schema: z.object({
      symbol: ticker,
      minDropPercent: z.number().min(5).max(80).default(20),
    }),
    step: (a) => `Finding ${up(a.symbol)}'s biggest falls`,
    async run(a, sheet) {
      const s = up(a.symbol);
      const [series, pf] = await Promise.all([loadAdjusted([s]), loadPortfolio()]);
      const ser = series.get(s);
      if (!ser) return missingPrices([s]);
      const eps = dropEpisodes(ser.dates, ser.adj.c, a.minDropPercent / 100);
      sheet.source = "Prices";
      sheet.link = `/stocks/${encodeURIComponent(s)}`;
      sheet.add(
        `${s}: falls of ${a.minDropPercent}% or more since ${ser.dates[0]}`,
        eps.length ? `${eps.length}` : "none",
      );
      const worst = [...eps].sort((x, y) => x.drop - y.drop).slice(0, 6);
      for (const e of worst)
        sheet.add(
          `${s}: fall from the high of ${e.peakDate}`,
          `${pct(e.drop)} to the low on ${e.troughDate}; ${
            e.recoveredDate
              ? `back to the old high on ${e.recoveredDate} (${spanText(e.troughDate, e.recoveredDate)} after the low, ${spanText(e.peakDate, e.recoveredDate)} from high to high)`
              : `not back to that high yet (${spanText(e.peakDate, ser.dates.at(-1)!)} so far)`
          }`,
        );
      const c = ser.adj.c;
      sheet.chart(drawdownChart(s, ser.dates, c));
      sheet.step({
        kind: "link",
        label: `What-ifs on ${s}'s page`,
        href: `/stocks/${encodeURIComponent(s)}`,
      });
      const peak = Math.max(...c);
      sheet.add(`${s}: now below its all-time high close by`, pct(1 - c[c.length - 1]! / peak));
      const pos = positionOf(pf, s);
      if (pos?.value != null && worst[0]) {
        sheet.source = "What I own";
        sheet.add(
          `${s}: what the worst fall (${pct(worst[0].drop, 0)}) would mean for your position today`,
          `about ${money(pos.value * worst[0].drop, 0)} on ${money(pos.value, 0)}, leaving about ${money(pos.value * (1 - Math.abs(worst[0].drop)), 0)}${
            pos.weight != null
              ? `; that's ${pct(pos.weight * Math.abs(worst[0].drop), 1)} of everything you own in stocks and funds`
              : ""
          }`,
          "A what-if from the past, not a forecast.",
        );
      }
    },
  }),

  tool({
    name: "invest_what_if",
    description:
      "What an amount of money put into one stock or fund on a past date would be worth now (dividends reinvested), with the lowest it got along the way. Use for 'if I had invested $X in Y in 2020' questions.",
    schema: z.object({
      symbol: ticker,
      amount: z.number().min(1).max(100_000_000).default(10_000),
      startDate: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .describe("YYYY-MM-DD"),
    }),
    step: (a) => `Working out ${money(a.amount, 0)} in ${up(a.symbol)} from ${a.startDate}`,
    async run(a, sheet) {
      const s = up(a.symbol);
      const all = await loadAdjusted(s === "SPY" ? [s] : [s, "SPY"]);
      const ser = all.get(s);
      if (!ser) return missingPrices([s]);
      const i = indexOnOrAfter(ser.dates, a.startDate);
      if (i < 0) return `${s} has no prices on or after ${a.startDate}.`;
      const r = lumpSum(ser.dates, ser.adj.c, i, ser.dates.length - 1, a.amount);
      if (!r) return `Couldn't work that out for ${s}.`;
      sheet.source = "Prices";
      sheet.link = `/stocks/${encodeURIComponent(s)}`;
      sheet.add(
        `${money(a.amount, 0)} put into ${s} on ${r.startDate}, held to ${r.endDate}`,
        `worth ${money(r.final, 0)} (${signedPct(r.totalReturn)}${r.cagr != null ? `, ${signedPct(r.cagr)} a year` : ""}); lowest value ${money(r.lowestValue, 0)} on ${r.lowestDate}; worst fall along the way ${pct(r.worstDrop)} (${r.worstDropFrom} to ${r.worstDropTo})`,
        "Dividends counted as reinvested; no taxes or fees.",
      );
      sheet.add(
        `${s} what-if: gain or loss in dollars`,
        `${r.final >= a.amount ? "a gain of" : "a loss of"} ${money(Math.abs(r.final - a.amount), 0)}, ${(r.final / a.amount).toFixed(2)} times the money put in`,
      );
      const spy = all.get("SPY");
      const j = spy && s !== "SPY" ? indexOnOrAfter(spy.dates, r.startDate) : -1;
      const b =
        spy && j >= 0 ? lumpSum(spy.dates, spy.adj.c, j, spy.dates.length - 1, a.amount) : null;
      if (b)
        sheet.add(
          `The same ${money(a.amount, 0)} in SPY (S&P 500 fund) over the same dates`,
          `worth ${money(b.final, 0)} (${signedPct(b.totalReturn)}${b.cagr != null ? `, ${signedPct(b.cagr)} a year` : ""}); ${s} ended ${money(Math.abs(r.final - b.final), 0)} ${r.final >= b.final ? "ahead" : "behind"}`,
        );
      sheet.chart({
        kind: "lines",
        title: `${money(a.amount, 0)} put into ${s} on ${r.startDate}`,
        note: "What it would have been worth each day. The flat line is the amount put in.",
        unit: "money",
        baseline: a.amount,
        ...thin(ser.dates.slice(i, i + r.values.length), [{ label: "Value", values: r.values }], 0),
      });
    },
  }),

  tool({
    name: "thinking_of_buying",
    description:
      "The app's 'Thinking of buying?' check for a ticker and dollar amount: where the price sits versus its past year and 200-day average, what happened after past days that looked like today (versus any day), how it did against the S&P 500 over one-year stretches, and how the purchase would fit with what the person already owns and their stock awards. Use when the person is weighing a purchase.",
    schema: z.object({ symbol: ticker, amount: z.number().min(1).max(100_000_000).default(1000) }),
    step: (a) => `Running the “Thinking of buying?” check on ${up(a.symbol)}`,
    async run(a, sheet) {
      const s = up(a.symbol);
      const [v, series] = await Promise.all([loadBuyCheck(s, a.amount), loadAdjusted([s])]);
      if (!v) return missingPrices([s]);
      sheet.source = "Buy check";
      sheet.link = `/research/check?symbol=${encodeURIComponent(s)}&amount=${Math.round(a.amount)}`;
      const ser = series.get(s);
      const worst = ser
        ? dropEpisodes(ser.dates, ser.adj.c, 0.05).sort((x, y) => x.drop - y.drop)[0]
        : undefined;
      if (worst)
        sheet.add(
          `${s}: if its worst fall since ${ser!.dates[0]} (${pct(worst.drop, 0)}) happened again to ${money(a.amount, 0)}`,
          `it would drop to about ${money(a.amount * (1 - Math.abs(worst.drop)), 0)}, a paper loss of about ${money(a.amount * Math.abs(worst.drop), 0)}`,
          "A what-if from the past, not a forecast.",
        );
      for (const n of v.summary)
        sheet.add(`${s}: ${n.tone === "heads-up" ? "heads-up" : "fact"}`, n.text);
      const sim = v.check.similar;
      if (sim)
        sheet.add(
          `${s}: the year after ${sim.days.length} past days that looked like today`,
          `median ${signedPct(sim.after.y1.median)}, ended higher ${pct(sim.after.y1.upShare, 0)} of the time (any day: median ${signedPct(sim.anyDay.y1.median)}, higher ${pct(sim.anyDay.y1.upShare, 0)})`,
        );
      if (sim)
        sheet.chart({
          kind: "bars",
          title: `${s}: what happened after days like today, against any day`,
          note: "The middle result (median) over each stretch. A small sample, not a promise.",
          unit: "percent",
          categories: ["Next 3 months", "Next 6 months", "Next year"],
          series: [
            {
              label: "After days like today",
              values: [sim.after.m3.median, sim.after.m6.median, sim.after.y1.median],
            },
            {
              label: "Any day",
              values: [sim.anyDay.m3.median, sim.anyDay.m6.median, sim.anyDay.y1.median],
            },
          ],
        });
      sheet.step({
        kind: "link",
        label: `Full “Thinking of buying?” check on ${s}`,
        href: `/research/check?symbol=${encodeURIComponent(s)}&amount=${Math.round(a.amount)}`,
      });
      sheet.source = "What I own";
      for (const n of v.fitSummary) sheet.add(`${s}: fit with what you own`, n.text);
    },
  }),

  tool({
    name: "my_holdings",
    description:
      "The person's real holdings (imported from their broker or typed in): each stock or fund with shares, value, share of the total, price paid and gain, plus totals and cash. Use for any question about their portfolio, concentration or how they're doing.",
    schema: z.object({}),
    step: () => "Looking at what you own",
    async run(_a, sheet) {
      const pf = await loadPortfolio();
      sheet.source = "What I own";
      if (!pf.rows.length) {
        sheet.add("What you own", "nothing recorded yet (import it on What I own)");
        return;
      }
      const t = pf.totals;
      sheet.add(
        "Everything you own in stocks and funds",
        [
          `worth ${money(t.value, 0)}`,
          t.gainPct != null
            ? `gain ${signedPct(t.gainPct)} (${money(t.gain, 0)}) on ${money(t.cost, 0)} paid`
            : "",
          t.dayGainPct != null ? `latest day ${signedPct(t.dayGainPct, 2)}` : "",
          t.cash ? `plus ${money(t.cash, 0)} cash` : "",
          pf.asOf ? `prices as of ${pf.asOf}` : "",
        ]
          .filter(Boolean)
          .join("; "),
      );
      const symbols = [...new Set(pf.rows.map((r) => r.holding.symbol))];
      const rows = symbols
        .map((s) => ({ s, p: positionOf(pf, s)! }))
        .sort((x, y) => (y.p.value ?? 0) - (x.p.value ?? 0));
      for (const { s, p } of rows.slice(0, 25))
        sheet.add(
          `You own ${s}`,
          [
            `${sharesText(p.shares)} shares`,
            p.value != null ? `worth ${money(p.value, 0)}` : "no price",
            p.weight != null ? `${pct(p.weight, 1)} of the total` : "",
            p.costPerShare != null ? `paid ${money(p.costPerShare)} a share` : "",
            p.gainPct != null ? `gain ${signedPct(p.gainPct)}` : "",
          ]
            .filter(Boolean)
            .join("; "),
        );
      if (rows.length > 25) sheet.add("More holdings not listed", String(rows.length - 25));
      const weights = rows.map(({ p }) => p.weight ?? 0);
      if (rows.length > 1)
        sheet.add(
          "How concentrated it is",
          [
            `${rows.length} holdings`,
            `the biggest (${rows[0]!.s}) is ${pct(weights[0]!, 1)}`,
            rows.length > 3
              ? `the top 3 together are ${pct(weights[0]! + weights[1]! + weights[2]!, 1)}`
              : "",
            `the rest after the biggest are ${pct(1 - weights[0]!, 1)}`,
          ]
            .filter(Boolean)
            .join("; "),
        );
      const gains = rows.filter(({ p }) => p.gainPct != null && p.value != null);
      if (gains.length > 1) {
        const best = gains.reduce((x, y) => (y.p.gainPct! > x.p.gainPct! ? y : x));
        const worstH = gains.reduce((x, y) => (y.p.gainPct! < x.p.gainPct! ? y : x));
        sheet.add(
          "Best and worst since you bought",
          `best ${best.s} ${signedPct(best.p.gainPct!)}; worst ${worstH.s} ${signedPct(worstH.p.gainPct!)}`,
        );
      }
      sheet.chart({
        kind: "donut",
        title: "Where your money sits",
        note: "Share of what you own in stocks and funds, by today's value.",
        unit: "money",
        slices: donutSlices(
          rows.map(({ s, p }) => ({ label: s, value: Math.round(p.value ?? 0) })),
        ),
      });
      sheet.step({ kind: "link", label: "Open What I own", href: "/holdings" });
      if (pf.lastImport)
        sheet.add("Last imported", `${pf.lastImport.at.slice(0, 10)} from ${pf.lastImport.broker}`);
    },
  }),

  tool({
    name: "my_stock_awards",
    description:
      "The person's stock awards (RSUs): shares vested and still to vest, the next vest date, and today's value of unvested shares and of what vests in the next 12 months.",
    schema: z.object({}),
    step: () => "Looking at your stock awards",
    async run(_a, sheet) {
      const v = await loadAwards();
      sheet.source = "Stock awards";
      if (!v.grants.length) {
        sheet.add("Stock awards", "none recorded");
        return;
      }
      for (const { grant, summary: g } of v.grants)
        sheet.add(
          `Award: ${grant.symbol}${grant.name ? ` (${grant.name})` : ""}`,
          [
            `${g.total} shares in total, ${g.vested} vested, ${g.unvested} still to vest`,
            g.next ? `next: ${g.next.shares} shares on ${g.next.date}` : "nothing left to vest",
            g.unvestedValue != null
              ? `unvested worth about ${money(g.unvestedValue, 0)} at ${money(g.price)}`
              : "",
            g.nextYearValue != null
              ? `${g.nextYearShares} shares in the next 12 months, about ${money(g.nextYearValue, 0)}`
              : "",
          ]
            .filter(Boolean)
            .join("; "),
          "Values use today's price; the price on each vest day will differ.",
        );
      const upcoming = v.grants
        .flatMap((g) =>
          g.summary.schedule
            .filter((e) => e.status !== "vested")
            .map((e) => ({ ...e, symbol: g.grant.symbol, price: g.summary.price })),
        )
        .sort((x, y) => (x.date < y.date ? -1 : 1))
        .slice(0, 12);
      // Totals the model would otherwise add up itself (and sometimes get wrong).
      if (v.grants.length > 1 || v.totals.unvestedValue != null)
        sheet.add(
          "All your stock awards together",
          [
            `${v.totals.unvested} shares still to vest`,
            v.totals.unvestedValue != null
              ? `worth about ${money(v.totals.unvestedValue, 0)} at today's prices`
              : "",
            v.totals.nextYearValue != null
              ? `about ${money(v.totals.nextYearValue, 0)} of it vests in the next 12 months`
              : "",
          ]
            .filter(Boolean)
            .join("; "),
          "Today's prices; the price on each vest day will differ.",
        );
      for (const e of upcoming.slice(0, 6))
        sheet.add(
          `Vest on ${e.date}: ${e.symbol}`,
          `${e.shares} shares${e.price != null ? `, about ${money(e.shares * e.price, 0)} at today's price` : ""}`,
        );
      if (upcoming.length)
        sheet.chart({
          kind: "bars",
          title: "Shares still to vest, by date",
          unit: "number",
          categories: upcoming.map((e) => `${e.date} ${e.symbol}`),
          series: [{ label: "Shares", values: upcoming.map((e) => e.shares) }],
        });
      sheet.step({ kind: "link", label: "Open your vesting schedule", href: "/holdings/awards" });
    },
  }),

  tool({
    name: "my_play_money_pots",
    description:
      "The person's play-money pots (paper trading): each pot's strategies, value, return versus just holding SPY since it started, worst drop, trades and what it holds now.",
    schema: z.object({}),
    step: () => "Checking your play-money pots",
    async run(_a, sheet) {
      const pots = await listPots(getDb());
      sheet.source = "Play money";
      if (!pots.length) {
        sheet.add("Play-money pots", "none yet");
        return;
      }
      for (const p of pots) {
        const l = p.latest;
        sheet.add(
          `Pot “${p.name}”`,
          [
            `${p.status}, started ${p.startDate} with ${money(p.amount, 0)}`,
            `strategies: ${p.sleeves.map((s) => `${s.name} ${s.weight}%`).join(", ")}`,
            l
              ? `as of ${l.asOf} worth ${money(l.value, 0)} (${signedPct(l.totalReturn)}) vs SPY ${signedPct(l.benchmarkReturn)}; worst drop ${pct(l.maxDrawdown)} vs SPY ${pct(l.benchmarkMaxDrawdown)}; ${l.tradeCount} trades; holding ${l.positions.map((x) => x.symbol).join(", ") || "cash only"}`
              : "no results yet",
          ].join("; "),
        );
      }
      const shown =
        pots.find((p) => p.status === "active" && p.latest?.curve.length) ??
        pots.find((p) => p.latest?.curve.length);
      if (shown?.latest)
        sheet.chart(
          equityChart(
            `Pot “${shown.name}” against the same money in SPY`,
            shown.latest.curve,
            "SPY",
          ),
        );
      sheet.step({ kind: "link", label: "Open Play money", href: "/pots" });
    },
  }),

  tool({
    name: "my_backtests",
    description:
      "The person's most recent backtests (tests of trading rules on past prices): strategy name, dates, yearly return versus just holding, and the later test period (out-of-sample) result. Each has a runId for backtest_details.",
    schema: z.object({ limit: z.number().int().min(1).max(15).default(8) }),
    step: () => "Listing your recent backtests",
    async run(a, sheet) {
      const db = getDb();
      const [runs, strategies] = await Promise.all([
        backtestRunsCollection(db)
          .find({ status: "complete" }, { projection: { equity: 0, notes: 0 } })
          .sort({ createdAt: -1 })
          .limit(a.limit)
          .toArray(),
        listStrategies(db),
      ]);
      const names = new Map(strategies.map((x) => [x._id.toHexString(), x.name]));
      sheet.source = "Backtests";
      if (!runs.length) {
        sheet.add("Backtests", "none run yet");
        return;
      }
      for (const r of runs)
        sheet.add(
          `Backtest “${names.get(r.strategyId.toHexString()) ?? "strategy"}” v${r.strategyVersion} (runId ${r._id.toHexString()})`,
          [
            `${r.range.start} to ${r.range.end}`,
            `per year ${signedPct(r.metrics?.full.cagr)} vs holding ${r.benchmark?.symbol ?? ""} ${signedPct(r.benchmark?.metrics.full.cagr)}`,
            `later test part ${signedPct(r.metrics?.outOfSample?.cagr)} vs holding ${signedPct(r.benchmark?.metrics.outOfSample?.cagr)}`,
            r.verdict ? `verdict: ${r.verdict.headline}` : "",
          ]
            .filter(Boolean)
            .join("; "),
          undefined,
          `/runs/${r._id.toHexString()}`,
        );
      const tested = runs.filter((r) => r.metrics?.outOfSample);
      if (tested.length)
        sheet.chart({
          kind: "bars",
          title: "Your backtests in the later test period: per year, against just holding",
          note: "The later test period is the stretch the rules weren't tuned on.",
          unit: "percent",
          horizontal: true,
          categories: tested.map(
            (r) => `${names.get(r.strategyId.toHexString()) ?? "strategy"} v${r.strategyVersion}`,
          ),
          series: [
            { label: "Strategy", values: tested.map((r) => r.metrics?.outOfSample?.cagr ?? null) },
            {
              label: "Just holding",
              values: tested.map((r) => r.benchmark?.metrics.outOfSample?.cagr ?? null),
            },
          ],
        });
      sheet.step({ kind: "link", label: "Open Runs", href: "/runs" });
    },
  }),

  tool({
    name: "backtest_details",
    description:
      "Full detail of one backtest by runId: the rules in words, results for the whole period, the earlier part (in-sample) and the later test part (out-of-sample), each against just holding, plus how trades ended and the best and worst trades.",
    schema: z.object({ runId: z.string().regex(/^[a-f0-9]{24}$/) }),
    step: () => "Reading the backtest",
    async run(a, sheet) {
      const before = sheet.facts.length;
      await runFacts(a.runId, sheet);
      if (sheet.facts.length === before) return "No backtest with that runId.";
      const run = await getRun(getDb(), a.runId);
      if (run?.equity?.length)
        sheet.chart(
          equityChart(
            "The backtest's account value against just holding",
            run.equity,
            run.benchmark?.symbol ?? "the benchmark",
            run.split.outOfSampleStart,
          ),
        );
      sheet.step({ kind: "link", label: "Open the full result", href: `/runs/${a.runId}` });
    },
  }),

  tool({
    name: "test_rule",
    description:
      "Quickly test a buying and selling rule on years of past prices right now, with trading costs, and compare it with just holding, including the later test period it wasn't tuned on. Use it when the person has a hunch like 'buy when it dips 10%' or 'what if I sold on a death cross'. It also checks the result for overfitting (nearby settings, other tickers, one lucky year). The result isn't saved; the person can save it with the button under the answer.",
    schema: z.object({
      name: z
        .string()
        .min(1)
        .max(80)
        .describe("Short plain name, like 'Buy AAPL after a 10% drop'"),
      symbols: z.array(ticker).min(1).max(5),
      buyWhen: z.array(conditionSchema).min(1).max(4).describe("All must be true to buy"),
      sellWhen: z.array(conditionSchema).max(3).describe("Any one sells"),
      stopLossPercent: z.number().min(0.5).max(90).nullable().default(null),
      trailingStopPercent: z.number().min(0.5).max(90).nullable().default(null),
      takeProfitPercent: z.number().min(0.5).max(1000).nullable().default(null),
      maxDaysHeld: z.number().int().min(1).max(1000).nullable().default(null),
    }),
    step: (a) => `Testing “${a.name}” on past prices and checking it for overfitting`,
    async run(a, sheet) {
      const idea = {
        ...a,
        symbols: a.symbols.map(up),
        summary: "",
        assumptions: [],
        cannotTest: null,
      };
      const outcome = await checkIdea(idea);
      if (!outcome.ok)
        return outcome.missing?.length ? missingPrices(outcome.missing) : outcome.error;
      const c = outcome.check;
      sheet.source = "Quick test";
      sheet.link = ideaHref(idea);
      const label = `Quick test “${a.name}”`;
      for (const f of checkFacts(c)) sheet.add(`${label}: ${f.label}`, f.value, f.hint);
      sheet.chart(withoutId(c.chart));
      sheet.step({ kind: "link", label: "See the full overfitting check", href: ideaHref(idea) });
      sheet.step({
        kind: "save-idea",
        label: "Save this rule and run the full backtest",
        idea: { ...idea, summary: a.name },
      });
      return "Not saved yet: the person can save it with the button under the answer.";
    },
  }),

  tool({
    name: "politician_trades",
    description:
      "Stock trades disclosed by members of Congress (STOCK Act reports): by ticker, by member name, or the latest across everyone. Shows who bought or sold, the dollar range, the trade date and the (later) day it was made public. Use for any question about politicians' or Congress trading.",
    schema: z.object({
      symbol: ticker.optional(),
      member: z
        .string()
        .min(2)
        .max(60)
        .optional()
        .describe("Part of a member's name, like 'Pelosi'"),
      days: z
        .number()
        .int()
        .min(7)
        .max(1825)
        .default(365)
        .describe("How far back, by disclosure date"),
    }),
    step: (a) =>
      `Checking Congress trades${a.symbol ? ` in ${up(a.symbol)}` : ""}${a.member ? ` by ${a.member}` : ""}`,
    async run(a, sheet) {
      const db = getDb();
      const since = new Date(Date.now() - a.days * 86_400_000).toISOString().slice(0, 10);
      let memberKeys: string[] | undefined;
      if (a.member) {
        const people = await listPoliticians(db, { q: a.member });
        memberKeys = people.slice(0, 3).map((p) => p.memberKey);
        if (!memberKeys.length)
          return `No member of Congress matching “${a.member}” has trades stored.`;
      }
      const trades = await listPoliticianTrades(db, {
        ...(a.symbol ? { symbol: up(a.symbol) } : {}),
        ...(memberKeys ? { memberKeys } : {}),
        disclosedFrom: since,
        limit: 300,
      });
      sheet.source = "Congress trades";
      sheet.link = `/politicians${a.symbol ? `?q=${encodeURIComponent(up(a.symbol))}` : a.member ? `?q=${encodeURIComponent(a.member)}` : ""}`;
      const what =
        [a.symbol ? up(a.symbol) : "", a.member ? `by ${a.member}` : ""]
          .filter(Boolean)
          .join(" ") || "all members";
      const buys = trades.filter((t) => t.type === "buy").length;
      const sells = trades.filter((t) => t.type === "sell" || t.type === "partial-sell").length;
      sheet.add(
        `Congress trades disclosed since ${since} (${what})`,
        `${trades.length} trade lines: ${buys} buys, ${sells} sells`,
        "Members have up to 45 days to report; amounts are ranges, not exact.",
      );
      const people = new Map<string, number>();
      for (const t of trades) people.set(t.memberName, (people.get(t.memberName) ?? 0) + 1);
      if (people.size > 1)
        sheet.add(
          "Most active members in these trades",
          [...people]
            .sort((x, y) => y[1] - x[1])
            .slice(0, 6)
            .map(([n, c]) => `${n} (${c})`)
            .join(", "),
        );
      if (!a.symbol) {
        const syms = new Map<string, number>();
        for (const t of trades) if (t.symbol) syms.set(t.symbol, (syms.get(t.symbol) ?? 0) + 1);
        if (syms.size)
          sheet.add(
            "Most traded tickers in these trades",
            [...syms]
              .sort((x, y) => y[1] - x[1])
              .slice(0, 10)
              .map(([s, c]) => `${s} (${c})`)
              .join(", "),
          );
      }
      const counts = new Map<string, { buys: number; sells: number }>();
      for (const t of trades) {
        const k = a.symbol ? t.memberName : t.symbol;
        if (!k) continue;
        const e = counts.get(k) ?? { buys: 0, sells: 0 };
        if (t.type === "buy") e.buys++;
        else if (t.type === "sell" || t.type === "partial-sell") e.sells++;
        counts.set(k, e);
      }
      const top = [...counts]
        .sort((x, y) => y[1].buys + y[1].sells - (x[1].buys + x[1].sells))
        .slice(0, 10);
      if (top.length > 1)
        sheet.chart({
          kind: "bars",
          title: a.symbol
            ? `Who in Congress traded ${up(a.symbol)}`
            : "Most traded tickers in Congress",
          note: "Trade lines disclosed in the period, counted (amounts are ranges, so they aren't added up).",
          unit: "number",
          horizontal: true,
          categories: top.map(([k]) => k),
          series: [
            { label: "Buys", values: top.map(([, v]) => v.buys) },
            { label: "Sells", values: top.map(([, v]) => v.sells) },
          ],
        });
      sheet.step({
        kind: "link",
        label: "Open Congress trades",
        href: `/politicians${a.symbol ? `?q=${encodeURIComponent(up(a.symbol))}` : a.member ? `?q=${encodeURIComponent(a.member)}` : ""}`,
      });
      for (const t of trades.slice(0, 12))
        sheet.add(
          `Trade disclosed ${t.disclosedDate}`,
          `${t.memberName}${t.party ? ` (${t.party}${t.state ? `-${t.state}` : ""})` : ""} ${t.type} ${t.symbol ?? t.assetName}, ${t.amountText}, traded ${t.tradeDate} (${t.lateDays} days before it was made public)${t.owner !== "self" && t.owner !== "unknown" ? `, ${t.owner}'s account` : ""}`,
        );
    },
  }),

  tool({
    name: "stock_news",
    description:
      "Recent news and SEC filings (including insider trades) for one ticker, with the app's earlier AI reading of each (leaning positive, negative or mixed) and its roll-up: the case for, the case against, and what to watch for. Use for 'why did X move', 'what's going on with X' and news questions.",
    schema: z.object({ symbol: ticker }),
    step: (a) => `Reading the news on ${up(a.symbol)}`,
    async run(a, sheet) {
      const s = up(a.symbol);
      const db = getDb();
      const [rollup, items] = await Promise.all([
        getNewsRollup(db, s),
        listNews(db, { symbols: [s], limit: 10 }),
      ]);
      sheet.source = "News";
      sheet.link = `/stocks/${encodeURIComponent(s)}`;
      sheet.step({
        kind: "link",
        label: `News on ${s}'s page`,
        href: `/stocks/${encodeURIComponent(s)}`,
      });
      if (!rollup && !items.length) {
        sheet.add(
          `${s}: news`,
          "none stored yet (open the stock's page to fetch it; it's read overnight)",
        );
        return;
      }
      if (rollup) {
        sheet.add(
          `${s}: AI roll-up of ${rollup.itemCount} news items over ${rollup.days} days (made ${rollup.createdAt.toISOString().slice(0, 10)})`,
          `${SCORE_LABEL[rollup.score]} (${rollup.confidence} confidence). ${rollup.headline}`,
        );
        if (rollup.bullCase.length)
          sheet.add(`${s}: the case for, from the news`, rollup.bullCase.join(" | "));
        if (rollup.bearCase.length)
          sheet.add(`${s}: the case against, from the news`, rollup.bearCase.join(" | "));
        if (rollup.watchFor.length)
          sheet.add(`${s}: coming up that could move it`, rollup.watchFor.join(" | "));
        if (rollup.politicians)
          sheet.add(`${s}: news around politicians' trades`, rollup.politicians);
      }
      for (const it of items.slice(0, 8)) {
        const imp = it.ai?.impacts.find((x) => x.symbol === s);
        sheet.add(
          `${s} ${it.kind === "article" ? "news" : it.kind === "insider" ? "insider trade" : "filing"} on ${it.publishedAt.toISOString().slice(0, 10)}`,
          `${it.headline}${imp ? ` (AI reading: ${imp.leaning}, ${imp.strength})` : ""}${it.ai?.summary ? `. ${it.ai.summary}` : it.plain ? `. ${it.plain}` : ""}`,
          undefined,
          /^https?:\/\//.test(it.url) ? it.url : undefined,
        );
      }
    },
  }),

  tool({
    name: "market_today",
    description:
      "How the overall market and each sector did lately: the S&P 500, Nasdaq 100, Dow and small-cap funds plus the 11 sector funds, with the latest day's change, 1 month, 1 year, distance from the 1-year high and trend. Use for 'how's the market', sector and big-picture questions.",
    schema: z.object({}),
    step: () => "Checking the market and sectors",
    async run(_a, sheet) {
      const series = await loadAdjusted(MARKET_FUNDS);
      sheet.source = "Prices";
      sheet.link = "/market";
      for (const s of MARKET_FUNDS) {
        const ser = series.get(s);
        if (!ser) continue;
        const st = computeStockStats(ser);
        if (!st) continue;
        const c = ser.adj.c;
        const day = c.length > 1 ? c[c.length - 1]! / c[c.length - 2]! - 1 : null;
        sheet.add(
          `${s} (${ETF_NAMES[s] ?? s}) as of ${st.asOf}`,
          `latest day ${signedPct(day, 2)}; 1 month ${signedPct(st.change.m1)}; 1 year ${signedPct(st.change.y1)}; ${pct(-st.fromHigh52)} below its 1-year high; ${st.above200 ? "above" : "below"} its 200-day average`,
        );
      }
      if (!series.size) return "No market prices stored yet.";
      const funds = MARKET_FUNDS.filter((s) => series.has(s));
      const st = funds.map((s) => computeStockStats(series.get(s)!));
      sheet.chart({
        kind: "bars",
        title: "The market and its sectors: change over 1 month and 1 year",
        unit: "percent",
        horizontal: true,
        categories: funds.map((s) => `${s} ${ETF_NAMES[s]?.split(" (")[0] ?? ""}`.trim()),
        series: [
          { label: "1 month", values: st.map((x) => x?.change.m1 ?? null) },
          { label: "1 year", values: st.map((x) => x?.change.y1 ?? null) },
        ],
      });
    },
  }),

  tool({
    name: "market_pulse",
    description:
      "The big picture for the latest day: S&P 500, Nasdaq, Dow and small companies; the 10-year Treasury yield; the VIX fear gauge; oil, gold, the dollar and Bitcoin, each with the day's and month's change; which sectors led and lagged; upcoming Fed, inflation and jobs dates; and the latest market-wide headlines. Use it for 'why did the market move', rates, oil, gold, crypto, fear and 'what's coming up' questions.",
    schema: z.object({}),
    step: () => "Checking the market pulse and headlines",
    async run(_a, sheet) {
      const p = await loadMarketPulse();
      sheet.source = "Market hub";
      let any = false;
      for (const t of p.tiles) {
        if (t.value == null) continue;
        any = true;
        const value =
          t.unit === "yield"
            ? `${t.value.toFixed(2)}%`
            : t.unit === "level"
              ? t.value.toFixed(1)
              : t.unit === "usd"
                ? money(t.value)
                : t.value.toLocaleString("en-US", { maximumFractionDigits: 0 });
        const day =
          t.changePts != null
            ? `${t.changePts >= 0 ? "+" : ""}${t.changePts.toFixed(2)} percentage points on the day`
            : `${signedPct(t.change, 2)} on the day`;
        const month =
          t.changePts != null
            ? `${(t.monthChange ?? 0) >= 0 ? "+" : ""}${(t.monthChange ?? 0).toFixed(2)} points over a month`
            : `${signedPct(t.monthChange)} over a month`;
        sheet.add(
          `${t.label} as of ${t.asOf}`,
          `${value}; ${day}; ${month}${t.mood ? `; mood: ${VIX_MOOD[t.mood].label.toLowerCase()}` : ""}${t.standIn ? ` (${t.source})` : ""}`,
        );
      }
      const story = sectorStory(p.sectors);
      if (story) sheet.add("Sectors on the latest day", story);
      const { items } = upcomingCalendar(p.today, [], 7);
      for (const e of items)
        if (e.type === "econ") sheet.add(`Coming up ${e.date} ${e.time} New York time`, e.title);
      for (const h of p.headlines)
        sheet.add(
          `Market headline (${h.outlet ?? "news"}, ${h.publishedAt.toISOString().slice(0, 10)})`,
          h.headline,
        );
      if (!p.headlines.length) sheet.add("Market headlines", "None stored for the last few days.");
      if (!any) return "The market hub has no index, yield or commodity numbers yet.";
    },
  }),

  tool({
    name: "todays_signals",
    description:
      "Today's signals from the strategies the person follows on the Today page: which rules say buy, sell or hold for which tickers, and how much each rule has earned trust in its test period.",
    schema: z.object({}),
    step: () => "Reading today's rule signals",
    async run(_a, sheet) {
      const rows = await latestDailySignals(getDb());
      sheet.source = "Today";
      sheet.step({ kind: "link", label: "Open Today", href: "/today" });
      if (!rows.length) {
        sheet.add("Followed strategies", "none (follow one from a backtest result)");
        return;
      }
      for (const { follow, latest } of rows) {
        if (!latest) {
          sheet.add(`Rule “${follow.name}”`, "no signals worked out yet");
          continue;
        }
        const acts = latest.rows
          .filter((r) => r.action !== "hold" && r.action !== "wait")
          .map((r) => `${r.symbol}: ${r.headline}`);
        sheet.add(
          `Rule “${follow.name}” as of ${latest.asOf}`,
          `${acts.length ? acts.join("; ") : "nothing to do"}. Trust: ${latest.trust.headline}`,
        );
      }
    },
  }),

  tool({
    name: "my_stocks_overview",
    description:
      "All the stocks on the person's My stocks list (and any with price alerts) at once: price, changes, versus the S&P 500, trend, RSI, volatility, beta, setups happening now, and their position in each. Use for questions about their whole list.",
    schema: z.object({}),
    step: () => "Reading all your stocks",
    async run(_a, sheet) {
      await overviewFacts(sheet);
      sheet.step({ kind: "link", label: "Open My stocks", href: "/stocks" });
    },
  }),

  tool({
    name: "screen_sp500",
    description: `Find S&P 500 stocks matching one of the app's screens, best matches first. Screens: ${SCREEN_PRESETS.map((p) => `${p.id} = ${p.name}: ${p.tagline}`).join(" ")} Optional sector filter.`,
    schema: z.object({
      screen: z.enum(SCREEN_PRESETS.map((p) => p.id) as [string, ...string[]]),
      sector: z.string().max(40).optional(),
    }),
    step: (a) => `Screening the S&P 500 (${screenPreset(a.screen).name})`,
    async run(a, sheet) {
      const preset = screenPreset(a.screen);
      const members = sp500Members();
      const stats = await listStockStats(
        getDb(),
        members.map((m) => m.symbol),
      );
      if (!stats.length) return "The S&P 500 screener hasn't been set up yet (Research page).";
      const sector = a.sector?.toLowerCase();
      const hits = stats.filter(
        (s) =>
          preset.test(s) &&
          (!sector || sp500Member(s.symbol)?.sector.toLowerCase().includes(sector)),
      );
      const sorted = sortStats(hits, preset.sort.key, preset.sort.dir);
      sheet.source = "Screener";
      sheet.add(
        `Screen “${preset.name}”${a.sector ? ` in ${a.sector}` : ""}`,
        `${hits.length} of ${stats.length} S&P 500 stocks match. Rule: ${preset.rule}`,
        preset.caution,
      );
      if (sorted.length)
        sheet.chart({
          kind: "bars",
          title: `“${preset.name}”: top matches, change over 1 year`,
          unit: "percent",
          horizontal: true,
          categories: sorted.slice(0, 10).map((s) => s.symbol),
          series: [{ label: "1 year", values: sorted.slice(0, 10).map((s) => s.change.y1) }],
        });
      sheet.step({ kind: "link", label: "Open the screener", href: "/research" });
      for (const s of sorted.slice(0, 10)) {
        const m = sp500Member(s.symbol);
        sheet.add(
          `${s.symbol}${m ? ` (${m.name}, ${m.sector})` : ""}`,
          `1 year ${signedPct(s.change.y1)}; vs S&P 500 ${signedPct(s.vsSpy1y)}; ${pct(-s.fromHigh52)} below 1-year high; volatility ${pct(s.volatility1y, 0)}; RSI ${fixed(s.rsi14, 0)}`,
        );
      }
    },
  }),
  tool({
    name: "my_retirement",
    description:
      "The person's retirement accounts (IRA, 401(k), annuities) from the statements they imported: each account's value, how old the statement is, the funds inside and, for buffered annuities, each segment's index, cap, buffer, end date and what it would credit if it ended at today's index level.",
    schema: z.object({}),
    step: () => "Looking at your retirement accounts",
    async run(_a, sheet) {
      const rt = await loadRetirement();
      sheet.source = "Retirement";
      if (!rt.accounts.length) {
        sheet.add("Retirement accounts", "none imported yet (add a statement PDF on What I own)");
        return;
      }
      sheet.add(
        "All retirement accounts together",
        `${money(rt.total, 0)} across ${rt.accounts.length} account${rt.accounts.length > 1 ? "s" : ""}`,
        "Statement values, with funds that trade moved to the latest stored close.",
      );
      for (const a of rt.accounts) {
        const name = `${a.account.name}${a.account.numberMasked ? ` (${a.account.numberMasked})` : ""}`;
        sheet.add(
          `Retirement account: ${name}`,
          [
            a.account.accountType,
            a.account.product ? `product ${a.account.product}` : "",
            a.account.isAnnuity ? "an insurance annuity" : "",
            a.valueNow != null ? `worth ${money(a.valueNow, 0)}` : "no value yet",
            a.valueDate ? `as of ${a.valueDate}` : "",
            a.age != null ? `latest statement is ${a.age} days old` : "",
            a.statements.length > 1
              ? `first statement ${a.statements[0]!.asOf} worth ${money(a.statements[0]!.value, 0)}`
              : "",
          ]
            .filter(Boolean)
            .join("; "),
        );
        for (const s of a.segments.slice(0, 8))
          sheet.add(
            `${name}: segment on the ${s.segment.index}`,
            [
              `${money(s.position.value, 0)} on the statement`,
              s.segment.type,
              s.segment.cap != null ? `cap ${pct(s.segment.cap)}` : "",
              s.segment.buffer != null ? `buffer ${pct(s.segment.buffer)}` : "",
              s.segment.startDate ? `started ${s.segment.startDate}` : "",
              s.segment.maturity ? `ends ${s.segment.maturity}` : "",
              s.daysLeft != null ? `${s.daysLeft} days left` : "",
              s.standIn
                ? `the index (judged by ${s.standIn.symbol}) has moved ${signedPct(s.standIn.move)} since it started; if it ended at this level it would credit ${signedPct(s.standIn.ifEndedNow)}`
                : "",
            ]
              .filter(Boolean)
              .join("; "),
            "A segment's credit is only fixed on its end date; before that, this is what it would be at today's level.",
          );
        for (const f of a.funds.slice(0, 10))
          sheet.add(
            `${name}: fund ${f.position.symbol ?? f.position.name}`,
            `${money(f.valueNow ?? f.position.value, 0)}${f.priceDate ? ` at the ${f.priceDate} close` : " on the statement"}`,
          );
      }
      if (rt.accounts.length > 1)
        sheet.chart({
          kind: "donut",
          title: "Your retirement money, by account",
          unit: "money",
          slices: donutSlices(
            rt.accounts.map((a) => ({ label: a.account.name, value: Math.round(a.valueNow ?? 0) })),
          ),
        });
      if (rt.history.length > 1)
        sheet.chart({
          kind: "lines",
          title: "Retirement accounts over time, from each statement",
          unit: "money",
          x: rt.history.map((h) => h.date),
          series: [{ label: "All accounts", values: rt.history.map((h) => h.total) }],
        });
      sheet.step({
        kind: "link",
        label: "Open your retirement accounts",
        href: "/holdings/retirement",
      });
    },
  }),

  tool({
    name: "everything_i_own",
    description:
      "The whole picture of the person's money in one place: stocks and funds, cash, retirement accounts and stock awards still to vest, with the grand total, how it splits, and the biggest single-company bets across all of it. Use for 'what's my net worth', 'how is my money spread' or any question about everything together.",
    schema: z.object({}),
    step: () => "Adding up everything you own",
    async run(_a, sheet) {
      const [pf, awards, rt] = await Promise.all([loadPortfolio(), loadAwards(), loadRetirement()]);
      const stocks = pf.totals.value;
      const cash = pf.totals.cash ?? 0;
      const retirement = rt.total;
      const unvested = awards.totals.unvestedValue ?? 0;
      const total = stocks + cash + retirement;
      sheet.source = "What I own";
      if (!pf.rows.length && !rt.accounts.length && !awards.grants.length) {
        sheet.add("Everything you own", "nothing recorded yet (start on What I own)");
        return;
      }
      sheet.add(
        "Everything together (stocks, cash and retirement)",
        `${money(total, 0)}${pf.asOf ? `, stock prices as of ${pf.asOf}` : ""}`,
        "Stock awards that haven't vested aren't yours yet, so they're counted apart.",
      );
      const parts = [
        { label: "Stocks and funds", value: stocks },
        { label: "Cash at the broker", value: cash },
        { label: "Retirement accounts", value: retirement },
      ].filter((p) => p.value > 0);
      for (const p of parts)
        sheet.add(
          `${p.label}`,
          `${money(p.value, 0)}, ${pct(total ? p.value / total : 0, 1)} of everything`,
        );
      sheet.source = "Stock awards";
      if (unvested > 0)
        sheet.add(
          "Stock awards still to vest (counted apart)",
          `about ${money(unvested, 0)} at today's prices; with them the total would be ${money(total + unvested, 0)}`,
          "Unvested shares can still be lost if you leave the job, and their value moves with the stock.",
        );
      sheet.source = "What I own";
      // Biggest single-company bets, counting shares owned plus unvested awards.
      const bySymbol = new Map<string, { owned: number; awards: number }>();
      for (const s of new Set(pf.rows.map((r) => r.holding.symbol))) {
        const p = positionOf(pf, s);
        if (p?.value) bySymbol.set(s, { owned: p.value, awards: 0 });
      }
      for (const g of awards.grants) {
        const e = bySymbol.get(g.grant.symbol) ?? { owned: 0, awards: 0 };
        e.awards += g.summary.unvestedValue ?? 0;
        bySymbol.set(g.grant.symbol, e);
      }
      const funds = new Set(Object.keys(ETF_NAMES));
      const bets = [...bySymbol]
        .filter(([s]) => !funds.has(s))
        .map(([s, v]) => ({ s, ...v, all: v.owned + v.awards }))
        .sort((x, y) => y.all - x.all)
        .slice(0, 5);
      const base = total + unvested;
      for (const b of bets)
        sheet.add(
          `Single-company bet: ${b.s}`,
          [
            b.owned ? `${money(b.owned, 0)} owned` : "",
            b.awards ? `${money(b.awards, 0)} in unvested awards` : "",
            base ? `${pct(b.all / base, 1)} of everything including awards` : "",
          ]
            .filter(Boolean)
            .join("; "),
          "Index funds spread money over many companies, so they aren't counted as single bets.",
        );
      sheet.chart({
        kind: "donut",
        title: "Where all your money sits",
        note: "Stocks, cash and retirement accounts by today's value, with unvested awards as their own slice.",
        unit: "money",
        slices: donutSlices(
          [
            ...parts,
            ...(unvested > 0 ? [{ label: "Awards still to vest", value: unvested }] : []),
          ].map((p) => ({ label: p.label, value: Math.round(p.value) })),
        ),
      });
      sheet.step({ kind: "link", label: "Open What I own", href: "/holdings" });
    },
  }),

  tool({
    name: "everything_about_ticker",
    description:
      "Everything the app knows about one ticker in the person's own world: whether they own it (shares, value, gain), stock awards in it, whether it's on their list, price alerts and their own notes on it, play-money pots holding it, strategies and backtests that trade it, Congress trades in it and the latest news reading. Use for 'what do I have going on with X' or before answering anything personal about one stock.",
    schema: z.object({ symbol: ticker }),
    step: (a) => `Gathering everything about ${up(a.symbol)}`,
    async run(a, sheet) {
      const s = up(a.symbol);
      const db = getDb();
      const since = new Date(Date.now() - 365 * 86_400_000).toISOString().slice(0, 10);
      const [pf, awards, rt, mine, alerts, notes, pots, versions, trades, rollup] =
        await Promise.all([
          loadPortfolio(),
          loadAwards(s),
          loadRetirement(),
          getMyStock(db, s),
          listAlerts(db, s),
          listNotes(db, s),
          listPots(db),
          strategyVersionsCollection(db)
            .find({ "spec.universe.symbols": s }, { projection: { strategyId: 1, version: 1 } })
            .toArray(),
          listPoliticianTrades(db, { symbol: s, disclosedFrom: since, limit: 200 }),
          getNewsRollup(db, s),
        ]);
      const page = `/stocks/${encodeURIComponent(s)}`;

      sheet.source = "What I own";
      const p = positionOf(pf, s);
      sheet.add(
        `${s}: do you own it`,
        p
          ? [
              `yes, ${sharesText(p.shares)} shares`,
              p.value != null ? `worth ${money(p.value, 0)}` : "",
              p.weight != null ? `${pct(p.weight, 1)} of your stocks` : "",
              p.gainPct != null ? `gain ${signedPct(p.gainPct)} since you bought` : "",
            ]
              .filter(Boolean)
              .join("; ")
          : "no, not in your imported holdings",
      );
      const inRetirement = rt.accounts.flatMap((acc) =>
        acc.funds.filter((f) => f.position.symbol === s).map((f) => ({ acc, f })),
      );
      for (const { acc, f } of inRetirement)
        sheet.add(
          `${s}: in your retirement account ${acc.account.name}`,
          money(f.valueNow ?? f.position.value, 0),
          undefined,
          "/holdings/retirement",
        );

      sheet.source = "Stock awards";
      for (const { grant, summary: g } of awards.grants)
        sheet.add(
          `${s}: stock award`,
          `${g.vested} of ${g.total} shares vested, ${g.unvested} to go${g.next ? `, next ${g.next.shares} on ${g.next.date}` : ""}${g.unvestedValue != null ? `; unvested about ${money(g.unvestedValue, 0)} at today's price` : ""}`,
          grant.name ? `Grant: ${grant.name}` : undefined,
        );

      sheet.source = "My stocks";
      sheet.link = page;
      sheet.add(
        `${s}: on your list`,
        mine ? `yes (added ${mine.addedAt.toISOString().slice(0, 10)})` : "no",
      );
      if (alerts.length)
        sheet.add(
          `${s}: your price alerts`,
          alerts
            .slice(0, 5)
            .map((x) =>
              (x.kind ?? "price") === "price"
                ? `${x.direction} ${money(x.price)} (${x.status})`
                : `${x.kind} ${x.direction} (${x.status})`,
            )
            .join("; "),
        );
      if (notes.length)
        sheet.add(
          `${s}: your own notes`,
          notes
            .slice(-4)
            .map((n) => `${n.date}: ${n.text.slice(0, 200)}`)
            .join(" | "),
        );

      sheet.source = "Play money";
      const holding = pots.filter((x) => x.latest?.positions.some((q) => q.symbol === s));
      if (holding.length)
        sheet.add(`${s}: play-money pots holding it`, holding.map((x) => `“${x.name}”`).join(", "));

      sheet.source = "Backtests";
      if (versions.length) {
        const ids = [...new Set(versions.map((v) => v.strategyId.toHexString()))];
        const strategies = await listStrategies(db);
        const names = strategies
          .filter((x) => ids.includes(x._id.toHexString()))
          .map((x) => x.name);
        const runs = await backtestRunsCollection(db)
          .find(
            { strategyId: { $in: versions.map((v) => v.strategyId) }, status: "complete" },
            { projection: { equity: 0, notes: 0 } },
          )
          .sort({ createdAt: -1 })
          .limit(3)
          .toArray();
        sheet.add(
          `${s}: your strategies that trade it`,
          names.slice(0, 6).join(", ") || `${ids.length}`,
          undefined,
          "/strategies",
        );
        for (const r of runs)
          sheet.add(
            `${s}: backtest of ${r.range.start} to ${r.range.end}`,
            `per year ${signedPct(r.metrics?.full.cagr)}; later test part ${signedPct(r.metrics?.outOfSample?.cagr)} vs holding ${signedPct(r.benchmark?.metrics.outOfSample?.cagr)}${r.verdict ? `; ${r.verdict.headline}` : ""}`,
            undefined,
            `/runs/${r._id.toHexString()}`,
          );
      }

      sheet.source = "Congress trades";
      sheet.link = `/politicians?q=${encodeURIComponent(s)}`;
      if (trades.length) {
        const buys = trades.filter((t) => t.type === "buy").length;
        const latest = trades[0]!;
        sheet.add(
          `${s}: Congress trades disclosed in the last year`,
          `${trades.length} (${buys} buys); latest: ${latest.memberName} ${latest.type} ${latest.amountText}, traded ${latest.tradeDate}, disclosed ${latest.disclosedDate}`,
        );
      }

      sheet.source = "News";
      sheet.link = page;
      if (rollup)
        sheet.add(
          `${s}: AI reading of recent news (${rollup.createdAt.toISOString().slice(0, 10)})`,
          `${SCORE_LABEL[rollup.score]}. ${rollup.headline}`,
        );
      sheet.step({ kind: "link", label: `Open ${s}`, href: page });
    },
  }),
] as const satisfies readonly AiTool[];

export type ToolName = (typeof TOOLS)[number]["name"];

const BY_NAME = new Map<string, AiTool>(TOOLS.map((t) => [t.name, t as unknown as AiTool]));

export function findTool(name: string): AiTool | undefined {
  return BY_NAME.get(name);
}

/** A tool's inputs as plain JSON Schema (no $schema line), for Ollama and MCP clients. */
export function jsonSchema(schema: z.ZodType): object {
  const { $schema, ...rest } = z.toJSONSchema(schema, { io: "input" }) as Record<string, unknown>;
  void $schema;
  return rest;
}

/** The toolbox as Ollama wants it. */
export function toolDefinitions(): ToolDefinition[] {
  return TOOLS.map((t) => ({
    type: "function",
    function: { name: t.name, description: t.description, parameters: jsonSchema(t.schema) },
  }));
}

/** For the JSON-plan fallback: each tool and its inputs as one schema. */
export function planSchema(): object {
  return {
    type: "object",
    properties: {
      lookups: {
        type: "array",
        maxItems: 4,
        items: {
          anyOf: TOOLS.map((t) => ({
            type: "object",
            properties: { tool: { const: t.name }, arguments: jsonSchema(t.schema) },
            required: ["tool", "arguments"],
          })),
        },
      },
    },
    required: ["lookups"],
  };
}

export interface ToolOutcome {
  /** What the model reads back. */
  content: string;
  ok: boolean;
}

/** Runs one lookup the model asked for; never throws (errors go back to the model). */
export async function runTool(name: string, rawArgs: unknown, sheet: Sheet): Promise<ToolOutcome> {
  const t = findTool(name);
  if (!t) return { ok: false, content: `There is no lookup called ${name}.` };
  const parsed = t.schema.safeParse(rawArgs ?? {});
  if (!parsed.success)
    return {
      ok: false,
      content: `The inputs for ${name} weren't right: ${parsed.error.issues
        .slice(0, 3)
        .map((i) => `${i.path.join(".") || "input"} ${i.message}`)
        .join("; ")}. Try again with corrected inputs.`,
    };
  const from = sheet.facts.length;
  const fromCharts = sheet.datasets.length;
  try {
    const note = await t.run(parsed.data, sheet);
    const added = sheet.since(from);
    const charts = sheet.datasets
      .slice(fromCharts)
      .map(
        (d) =>
          `[${d.id}] Chart available: ${d.title}. To show it, put [chart ${d.id}] on its own line.`,
      );
    const lines = [factLines(added), ...charts].filter(Boolean).join("\n");
    return {
      ok: true,
      content: [lines, note ?? ""].filter(Boolean).join("\n") || "Nothing found.",
    };
  } catch (e) {
    return {
      ok: false,
      content: `${name} failed: ${e instanceof Error ? e.message : String(e)}`,
    };
  }
}

/** A short "doing X" line for the person, from the model's raw arguments. */
export function stepText(name: string, rawArgs: unknown): string {
  const t = findTool(name);
  if (!t) return `Trying ${name}`;
  const parsed = t.schema.safeParse(rawArgs ?? {});
  return parsed.success ? t.step(parsed.data) : `Looking something up (${name})`;
}

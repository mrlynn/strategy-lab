import "server-only";
import {
  backtestRunsCollection,
  getRun,
  getStrategy,
  getStrategyVersion,
  getSymbolInfo,
  listAlerts,
  listStrategies,
  listTrades,
  readyMyStockSymbols,
} from "@strategy-lab/db";
import {
  atr,
  bbands,
  computeStockStats,
  describeStrategy,
  macd,
  resolveParameters,
  setupReport,
  sma,
  type ForwardStats,
} from "@strategy-lab/engine";
import type { AssistantContext, Fact, FactSheet, RunMetrics } from "@strategy-lab/shared";
import { positionOf, sharesText, sp500Member } from "@strategy-lab/shared";
import { loadPortfolio, type PortfolioView } from "../holdings";
import { getDb } from "../db";
import { fixed, money, pct, signedPct } from "../format";
import { loadAdjusted } from "../prices";

/**
 * Fact sheets: every number the assistant may use, worked out by the app from
 * stored prices and backtests. The model gets these and nothing else, so
 * anything it says can be traced back to a line here.
 */

class Sheet {
  facts: Fact[] = [];
  add(label: string, value: string, hint?: string) {
    if (value === "—") return;
    this.facts.push({ id: `F${this.facts.length + 1}`, label, value, ...(hint ? { hint } : {}) });
  }
}

const yesNo = (v: boolean | null | undefined, yes: string, no: string) =>
  v == null ? "—" : v ? yes : no;

function lastCross(
  dates: readonly string[],
  a: readonly (number | null)[],
  b: readonly (number | null)[],
): { date: string; up: boolean } | null {
  for (let i = a.length - 1; i > 0; i--) {
    const [x, y, px, py] = [a[i], b[i], a[i - 1], b[i - 1]];
    if (x == null || y == null || px == null || py == null) return null;
    if (x > y && px <= py) return { date: dates[i]!, up: true };
    if (x < y && px >= py) return { date: dates[i]!, up: false };
  }
  return null;
}

function forwardText(f: ForwardStats): string {
  if (!f.count) return "—";
  return `${f.count} times; median ${signedPct(f.median)}; ended higher ${pct(f.upShare, 0)} of the time; worst ${signedPct(f.worst)}, best ${signedPct(f.best)}`;
}

/** "You own 40 shares worth $7,800 (25% of your holdings); paid $120.50 each; gain +$2,980 (+62%)". */
function positionText(pf: PortfolioView, symbol: string): string | null {
  const p = positionOf(pf, symbol);
  if (!p) return null;
  return [
    `${sharesText(p.shares)} shares`,
    p.value != null ? `worth ${money(p.value, 0)}` : "no price yet",
    p.weight != null ? `${pct(p.weight, 0)} of everything you own in stocks and funds` : "",
    p.costPerShare != null
      ? `paid ${money(p.costPerShare)} a share on average (${money(p.cost, 0)} in total)`
      : "price paid not known",
    p.gain != null
      ? `gain since bought ${p.gain >= 0 ? "+" : "−"}${money(Math.abs(p.gain), 0)} (${signedPct(p.gainPct)})`
      : "",
    p.dayGain != null
      ? `change at the latest close ${p.dayGain >= 0 ? "+" : "−"}${money(Math.abs(p.dayGain), 0)}`
      : "",
  ]
    .filter(Boolean)
    .join("; ");
}

export async function stockFacts(symbol: string): Promise<FactSheet> {
  const db = getDb();
  const s = symbol.toUpperCase();
  const [series, info, runs, alerts, strategies, pf] = await Promise.all([
    loadAdjusted([s, "SPY"]),
    getSymbolInfo(db, s),
    backtestRunsCollection(db)
      .find({ "benchmark.symbol": s, status: "complete" }, { projection: { equity: 0, notes: 0 } })
      .sort({ createdAt: -1 })
      .limit(5)
      .toArray(),
    listAlerts(db, s),
    listStrategies(db),
    loadPortfolio(),
  ]);
  const ser = series.get(s);
  const sheet = new Sheet();
  if (!ser) return { title: s, asOf: null, facts: [] };
  const stats = computeStockStats(ser, series.get("SPY"));
  const member = sp500Member(s);
  const name = member?.name ?? info?.name;
  if (name)
    sheet.add(
      "Company",
      `${name} (${s})${member ? `, ${member.sector} sector, in the S&P 500` : ""}`,
    );
  const mine = positionText(pf, s);
  sheet.add(
    "Your real position in it",
    mine ?? "you don't own it (according to What I own)",
    "From the holdings you imported or typed in. Gains don't count cash dividends.",
  );
  if (stats) {
    sheet.add("Last stored trading day", stats.asOf);
    sheet.add("Price history stored since", stats.firstDate);
    sheet.add("Last close (as traded)", money(stats.lastClose));
    sheet.add(
      "Change over 1 month",
      signedPct(stats.change.m1),
      "Dividends counted as reinvested.",
    );
    sheet.add("Change over 3 months", signedPct(stats.change.m3));
    sheet.add("Change over 6 months", signedPct(stats.change.m6));
    sheet.add("Change over 1 year", signedPct(stats.change.y1));
    sheet.add("Change over 3 years", signedPct(stats.change.y3));
    sheet.add("Change over 5 years", signedPct(stats.change.y5));
    sheet.add("Growth per year over 5 years (CAGR)", signedPct(stats.cagr5y));
    sheet.add("S&P 500 fund (SPY) over the same 1 year", signedPct(stats.spy1y));
    sheet.add("1-year change minus SPY's", signedPct(stats.vsSpy1y));
    sheet.add("1-year high close (adjusted)", `${money(stats.high52)} on ${stats.high52Date}`);
    sheet.add("Below its 1-year high by", pct(stats.fromHigh52));
    sheet.add("Above its 1-year low by", pct(stats.aboveLow52));
    sheet.add(
      "Price vs its 200-day average",
      yesNo(stats.above200, "above", "below"),
      "The 200-day average is the usual long-term trend line.",
    );
    sheet.add(
      "50-day average vs 200-day average",
      yesNo(stats.sma50Above200, "50-day is above", "50-day is below"),
    );
    sheet.add(
      "200-day average direction (vs a month ago)",
      yesNo(stats.sma200Rising, "rising", "falling"),
    );
    sheet.add(
      "Volatility (yearly)",
      pct(stats.volatility1y),
      "How much the price usually swings in a year. SPY is usually around 15-20%.",
    );
    sheet.add("Worst drop within the past year", pct(stats.maxDrawdown1y));
    sheet.add("Worst drop over all stored history", pct(stats.maxDrawdownAll));
    sheet.add(
      "Beta vs SPY (1 year)",
      fixed(stats.beta1y),
      "1 means it moves about as much as the market; 2 means about twice as much.",
    );
    sheet.add(
      "Steadiness of the past year (0 to 1)",
      fixed(stats.steadiness1y, 2),
      "How close the year's path was to a straight line. 1 is perfectly steady.",
    );
    sheet.add(
      "RSI (14-day)",
      fixed(stats.rsi14, 1),
      "0 to 100. Under 30: mostly down days lately. Over 70: mostly up days.",
    );
  }

  const c = ser.adj.c;
  const last = c.length - 1;
  const m = macd(c);
  if (m.macd[last] != null && m.signal[last] != null) {
    sheet.add(
      "MACD vs its signal line",
      m.macd[last]! > m.signal[last]! ? "above (momentum up)" : "below (momentum down)",
    );
    const mc = lastCross(ser.dates, m.macd, m.signal);
    if (mc)
      sheet.add("Last MACD crossing", `${mc.up ? "crossed above" : "crossed below"} on ${mc.date}`);
  }
  const bb = bbands(c);
  if (bb.percentB[last] != null)
    sheet.add(
      "Position in its 20-day Bollinger band (0 = bottom, 1 = top)",
      fixed(bb.percentB[last], 2),
      "Below 0 or above 1 means the price is outside its usual 20-day range.",
    );
  const a = atr(ser.adj.h, ser.adj.l, c);
  if (a[last] != null)
    sheet.add("Typical daily range (14-day ATR) as % of price", pct(a[last]! / c[last]!, 2));
  const a50 = sma(c, 50);
  const a200 = sma(c, 200);
  const gc = lastCross(ser.dates, a50, a200);
  if (gc)
    sheet.add(
      "Last time the 50-day average crossed the 200-day",
      `${gc.up ? "crossed above (golden cross)" : "crossed below (death cross)"} on ${gc.date}`,
    );

  const rep = setupReport(ser);
  if (rep) {
    if (rep.streak !== 0)
      sheet.add(
        "Closes in a row",
        `${Math.abs(rep.streak)} ${rep.streak > 0 ? "up" : "down"} days`,
      );
    sheet.add(
      "Baseline: any day in the stored history, the next month",
      forwardText(rep.baseline.m1),
      "What usually happened over the next 21 trading days, starting from any day. Compare each setup with this.",
    );
    for (const st of rep.setups) {
      if (!st.m1.count && !st.activeNow) continue;
      const now = st.activeNow ? "HAPPENING NOW. " : "";
      sheet.add(
        `Setup "${st.name}": the next month after it started in the past`,
        `${now}${forwardText(st.m1)}${st.lastStart ? `; last started ${st.lastStart}` : ""}`,
        st.meaning,
      );
      if (st.activeNow && st.m3.count)
        sheet.add(`Setup "${st.name}": the next 3 months after it started`, forwardText(st.m3));
    }
  }

  const names = new Map(strategies.map((x) => [x._id.toHexString(), x.name]));
  for (const r of runs) {
    const mm = r.metrics?.full;
    const bm = r.benchmark?.metrics.full;
    if (!mm || !bm) continue;
    sheet.add(
      `Backtest you ran: "${names.get(r.strategyId.toHexString()) ?? "strategy"}" v${r.strategyVersion} (${r.range.start} to ${r.range.end})`,
      `per year ${signedPct(mm.cagr)} vs holding ${signedPct(bm.cagr)}; worst drop ${pct(mm.maxDrawdown)} vs holding ${pct(bm.maxDrawdown)}; ${mm.tradeCount} trades`,
    );
  }
  for (const al of alerts.filter((x) => x.status === "active"))
    sheet.add("Your price alert", `when it closes ${al.direction} ${money(al.price)}`);

  return { title: name ? `${s}: ${name}` : s, asOf: stats?.asOf ?? null, facts: sheet.facts };
}

function metricsLine(m: RunMetrics | null | undefined): string {
  if (!m) return "—";
  return [
    `${m.startDate} to ${m.endDate}`,
    `total ${signedPct(m.totalReturn)}`,
    `per year (CAGR) ${signedPct(m.cagr)}`,
    `worst drop ${pct(m.maxDrawdown)}`,
    `Sharpe ${fixed(m.sharpe)}`,
    `win rate ${pct(m.winRate, 0)}`,
    `profit factor ${fixed(m.profitFactor)}`,
    `avg win ${signedPct(m.avgWin)}`,
    `avg loss ${signedPct(m.avgLoss)}`,
    `invested ${pct(m.exposure, 0)} of days`,
    `${m.tradeCount} trades`,
  ].join("; ");
}

export async function runFacts(runId: string): Promise<FactSheet> {
  const db = getDb();
  const run = await getRun(db, runId);
  if (!run) return { title: "Backtest", asOf: null, facts: [] };
  const [strategy, version, trades] = await Promise.all([
    getStrategy(db, run.strategyId),
    getStrategyVersion(db, run.strategyVersionId),
    listTrades(db, run._id),
  ]);
  const sheet = new Sheet();
  const title = `${strategy?.name ?? "Strategy"} v${run.strategyVersion}`;
  sheet.add("Strategy", title);
  if (version) {
    try {
      const lines = describeStrategy(version.spec, resolveParameters(version.spec));
      sheet.add("The rules, in words", lines.join(" "));
    } catch {
      /* rules shown elsewhere */
    }
  }
  sheet.add("Status", run.status);
  sheet.add("Dates tested", `${run.range.start} to ${run.range.end}`);
  sheet.add(
    "Test period (out-of-sample) starts",
    run.split.outOfSampleStart,
    "The rules are judged separately on this later stretch. If they were tuned on the earlier part, this is the honest check.",
  );
  const bsym = run.benchmark?.symbol ?? "benchmark";
  const M = run.metrics;
  const B = run.benchmark?.metrics;
  sheet.add("Strategy, whole period", metricsLine(M?.full));
  sheet.add(`Just holding ${bsym}, whole period`, metricsLine(B?.full));
  sheet.add("Strategy, earlier part (in-sample)", metricsLine(M?.inSample));
  sheet.add(`Just holding ${bsym}, earlier part`, metricsLine(B?.inSample));
  sheet.add("Strategy, later test part (out-of-sample)", metricsLine(M?.outOfSample));
  sheet.add(`Just holding ${bsym}, later test part`, metricsLine(B?.outOfSample));
  if (run.verdict)
    sheet.add("The app's verdict", `${run.verdict.headline} ${run.verdict.details.join(" ")}`);

  if (trades.length) {
    const byReason = new Map<string, number>();
    for (const t of trades) {
      const k = t.open ? "still open at the end" : (t.exit?.reason ?? "rule");
      byReason.set(k, (byReason.get(k) ?? 0) + 1);
    }
    sheet.add(
      "How trades ended",
      [...byReason].map(([k, v]) => `${v} by ${k}`).join(", "),
      "rule = a sell rule; stopLoss / trailingStop / takeProfit / timeStop = a stop; endOfData = still held when the data ran out.",
    );
    const sorted = [...trades].sort((a, b) => b.pnlPct - a.pnlPct);
    const best = sorted[0]!;
    const worst = sorted[sorted.length - 1]!;
    sheet.add("Best trade", `${best.symbol} bought ${best.entry.date}, ${signedPct(best.pnlPct)}`);
    sheet.add(
      "Worst trade",
      `${worst.symbol} bought ${worst.entry.date}, ${signedPct(worst.pnlPct)}`,
    );
    const held = trades.reduce((a, t) => a + t.barsHeld, 0) / trades.length;
    sheet.add("Average days held", fixed(held, 0));
    const syms = new Map<string, { n: number; pnl: number }>();
    for (const t of trades) {
      const e = syms.get(t.symbol) ?? { n: 0, pnl: 0 };
      e.n++;
      e.pnl += t.pnl;
      syms.set(t.symbol, e);
    }
    if (syms.size > 1)
      sheet.add(
        "Profit by ticker",
        [...syms].map(([k, v]) => `${k}: ${v.n} trades, ${money(v.pnl, 0)}`).join("; "),
      );
  }
  return { title, asOf: run.range.end, facts: sheet.facts };
}

export async function overviewFacts(): Promise<FactSheet> {
  const db = getDb();
  const [mine, pf] = await Promise.all([readyMyStockSymbols(db), loadPortfolio()]);
  const owned = [...new Set(pf.rows.map((r) => r.holding.symbol))];
  const alertSyms = (await listAlerts(db))
    .filter((a) => a.status === "active")
    .map((a) => a.symbol);
  const symbols = [...new Set([...owned, ...mine, ...alertSyms])].slice(0, 30);
  const series = await loadAdjusted([...symbols, "SPY"]);
  const spy = series.get("SPY");
  const sheet = new Sheet();
  sheet.add(
    "Stocks covered",
    symbols.length ? symbols.join(", ") : "none yet (add some on My stocks)",
  );
  if (pf.rows.length) {
    const t = pf.totals;
    sheet.add(
      "What you own in total",
      [
        `${owned.length} stocks and funds worth ${money(t.value, 0)}`,
        t.gainPct != null
          ? `gain since bought ${t.gain >= 0 ? "+" : "−"}${money(Math.abs(t.gain), 0)} (${signedPct(t.gainPct)}) on ${money(t.cost, 0)} paid`
          : "",
        t.dayGainPct != null
          ? `change at the latest close ${t.dayGain >= 0 ? "+" : "−"}${money(Math.abs(t.dayGain), 0)} (${signedPct(t.dayGainPct, 2)})`
          : "",
        t.cash ? `plus ${money(t.cash, 0)} cash` : "",
      ]
        .filter(Boolean)
        .join("; "),
      "The person's real holdings, imported from their broker or typed in.",
    );
    const top = pf.rows
      .filter((r) => r.weight != null)
      .slice(0, 3)
      .map((r) => `${r.holding.symbol} ${pct(r.weight, 0)}`);
    if (top.length) sheet.add("Biggest holdings by share of the total", top.join(", "));
    if (t.noCost) sheet.add("Holdings with no price paid recorded", String(t.noCost));
  } else {
    sheet.add("What you own", "not recorded yet (import it on What I own)");
  }
  if (spy) {
    const st = computeStockStats(spy);
    if (st) {
      sheet.add("Last stored trading day", st.asOf);
      sheet.add(
        "S&P 500 fund (SPY)",
        `1 month ${signedPct(st.change.m1)}; 1 year ${signedPct(st.change.y1)}; ${pct(-st.fromHigh52)} below its 1-year high; ${st.above200 ? "above" : "below"} its 200-day average; volatility ${pct(st.volatility1y)}`,
      );
    }
  }
  for (const s of symbols) {
    const ser = series.get(s);
    if (!ser) continue;
    const st = computeStockStats(ser, spy);
    if (!st) continue;
    const rep = setupReport(ser);
    const now = rep?.setups.filter((x) => x.activeNow).map((x) => x.name) ?? [];
    const pos = positionText(pf, s);
    if (pos) sheet.add(`${s}: your position`, pos);
    sheet.add(
      `${s}${owned.includes(s) || mine.includes(s) ? "" : " (price alert)"}`,
      [
        `close ${money(st.lastClose)}`,
        `1 month ${signedPct(st.change.m1)}`,
        `3 months ${signedPct(st.change.m3)}`,
        `1 year ${signedPct(st.change.y1)} (SPY difference ${signedPct(st.vsSpy1y)})`,
        `${pct(-st.fromHigh52)} below 1-year high`,
        `${st.above200 == null ? "" : st.above200 ? "above" : "below"} 200-day average`,
        `RSI ${fixed(st.rsi14, 0)}`,
        `volatility ${pct(st.volatility1y, 0)}`,
        `beta ${fixed(st.beta1y)}`,
        now.length ? `setups now: ${now.join(", ")}` : "no setups now",
      ].join("; "),
    );
  }
  return {
    title: "My stocks at a glance",
    asOf: spy ? spy.dates[spy.dates.length - 1]! : null,
    facts: sheet.facts,
  };
}

export async function factsFor(ctx: AssistantContext): Promise<FactSheet> {
  if (ctx.kind === "stock") return stockFacts(ctx.symbol);
  if (ctx.kind === "run") return runFacts(ctx.runId);
  return overviewFacts();
}

export function factsText(sheet: FactSheet): string {
  return [
    `FACT SHEET: ${sheet.title}${sheet.asOf ? ` (data through ${sheet.asOf})` : ""}`,
    ...sheet.facts.map((f) => `[${f.id}] ${f.label}: ${f.value}${f.hint ? ` (${f.hint})` : ""}`),
  ].join("\n");
}

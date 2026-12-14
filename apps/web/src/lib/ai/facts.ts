import "server-only";
import {
  backtestRunsCollection,
  getRun,
  getStrategy,
  getStrategyVersion,
  getSymbolInfo,
  listAlerts,
  listStrategies,
  listPots,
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
import type { AssistantContext, FactSheet, RunMetrics } from "@strategy-lab/shared";
import { positionOf, sharesText, sp500Member } from "@strategy-lab/shared";
import { loadPortfolio, type PortfolioView } from "../holdings";
import { getDb } from "../db";
import { fixed, money, pct, signedPct } from "../format";
import { loadAdjusted } from "../prices";
import { nyDate } from "../ny";
import { loadGoalView } from "../goal";
import { factLines, Sheet } from "./sheet";

/**
 * Fact sheets: every number the assistant may use, worked out by the app from
 * stored prices and backtests. The model gets these and nothing else, so
 * anything it says can be traced back to a line here.
 */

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

export async function stockFacts(symbol: string, sheet = new Sheet()): Promise<FactSheet> {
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
  if (!ser) return { title: s, asOf: null, facts: sheet.facts };
  // Several stocks can share one sheet, so every label names its ticker.
  const add = (label: string, value: string, hint?: string) =>
    sheet.add(`${s}: ${label}`, value, hint);
  sheet.source = "Prices";
  sheet.link = `/stocks/${encodeURIComponent(s)}`;
  const stats = computeStockStats(ser, series.get("SPY"));
  const member = sp500Member(s);
  const name = member?.name ?? info?.name;
  if (name)
    add("Company", `${name} (${s})${member ? `, ${member.sector} sector, in the S&P 500` : ""}`);
  const mine = positionText(pf, s);
  sheet.source = "What I own";
  add(
    "Your real position in it",
    mine ?? "you don't own it (according to What I own)",
    "From the holdings you imported or typed in. Gains don't count cash dividends.",
  );
  sheet.source = "Prices";
  sheet.link = `/stocks/${encodeURIComponent(s)}`;
  if (stats) {
    add("Last stored trading day", stats.asOf);
    add("Price history stored since", stats.firstDate);
    add("Last close (as traded)", money(stats.lastClose));
    add("Change over 1 month", signedPct(stats.change.m1), "Dividends counted as reinvested.");
    add("Change over 3 months", signedPct(stats.change.m3));
    add("Change over 6 months", signedPct(stats.change.m6));
    add("Change over 1 year", signedPct(stats.change.y1));
    add("Change over 3 years", signedPct(stats.change.y3));
    add("Change over 5 years", signedPct(stats.change.y5));
    add("Growth per year over 5 years (CAGR)", signedPct(stats.cagr5y));
    add("S&P 500 fund (SPY) over the same 1 year", signedPct(stats.spy1y));
    add("1-year change minus SPY's", signedPct(stats.vsSpy1y));
    add("1-year high close (adjusted)", `${money(stats.high52)} on ${stats.high52Date}`);
    add("Below its 1-year high by", pct(stats.fromHigh52));
    add("Above its 1-year low by", pct(stats.aboveLow52));
    add(
      "Price vs its 200-day average",
      yesNo(stats.above200, "above", "below"),
      "The 200-day average is the usual long-term trend line.",
    );
    add(
      "50-day average vs 200-day average",
      yesNo(stats.sma50Above200, "50-day is above", "50-day is below"),
    );
    add(
      "200-day average direction (vs a month ago)",
      yesNo(stats.sma200Rising, "rising", "falling"),
    );
    add(
      "Volatility (yearly)",
      pct(stats.volatility1y),
      "How much the price usually swings in a year. SPY is usually around 15-20%.",
    );
    add("Worst drop within the past year", pct(stats.maxDrawdown1y));
    add("Worst drop over all stored history", pct(stats.maxDrawdownAll));
    add(
      "Beta vs SPY (1 year)",
      fixed(stats.beta1y),
      "1 means it moves about as much as the market; 2 means about twice as much.",
    );
    add(
      "Steadiness of the past year (0 to 1)",
      fixed(stats.steadiness1y, 2),
      "How close the year's path was to a straight line. 1 is perfectly steady.",
    );
    add(
      "RSI (14-day)",
      fixed(stats.rsi14, 1),
      "0 to 100. Under 30: mostly down days lately. Over 70: mostly up days.",
    );
  }

  const c = ser.adj.c;
  const last = c.length - 1;
  const m = macd(c);
  if (m.macd[last] != null && m.signal[last] != null) {
    add(
      "MACD vs its signal line",
      m.macd[last]! > m.signal[last]! ? "above (momentum up)" : "below (momentum down)",
    );
    const mc = lastCross(ser.dates, m.macd, m.signal);
    if (mc) add("Last MACD crossing", `${mc.up ? "crossed above" : "crossed below"} on ${mc.date}`);
  }
  const bb = bbands(c);
  if (bb.percentB[last] != null)
    add(
      "Position in its 20-day Bollinger band (0 = bottom, 1 = top)",
      fixed(bb.percentB[last], 2),
      "Below 0 or above 1 means the price is outside its usual 20-day range.",
    );
  const a = atr(ser.adj.h, ser.adj.l, c);
  if (a[last] != null)
    add("Typical daily range (14-day ATR) as % of price", pct(a[last]! / c[last]!, 2));
  const a50 = sma(c, 50);
  const a200 = sma(c, 200);
  const gc = lastCross(ser.dates, a50, a200);
  if (gc)
    add(
      "Last time the 50-day average crossed the 200-day",
      `${gc.up ? "crossed above (golden cross)" : "crossed below (death cross)"} on ${gc.date}`,
    );

  const rep = setupReport(ser);
  if (rep) {
    if (rep.streak !== 0)
      add("Closes in a row", `${Math.abs(rep.streak)} ${rep.streak > 0 ? "up" : "down"} days`);
    add(
      "Baseline: any day in the stored history, the next month",
      forwardText(rep.baseline.m1),
      "What usually happened over the next 21 trading days, starting from any day. Compare each setup with this.",
    );
    for (const st of rep.setups) {
      if (!st.m1.count && !st.activeNow) continue;
      const now = st.activeNow ? "HAPPENING NOW. " : "";
      add(
        `Setup "${st.name}": the next month after it started in the past`,
        `${now}${forwardText(st.m1)}${st.lastStart ? `; last started ${st.lastStart}` : ""}`,
        st.meaning,
      );
      if (st.activeNow && st.m3.count)
        add(`Setup "${st.name}": the next 3 months after it started`, forwardText(st.m3));
    }
  }

  const names = new Map(strategies.map((x) => [x._id.toHexString(), x.name]));
  sheet.source = "Backtests";
  for (const r of runs) {
    const mm = r.metrics?.full;
    const bm = r.benchmark?.metrics.full;
    if (!mm || !bm) continue;
    add(
      `Backtest you ran: "${names.get(r.strategyId.toHexString()) ?? "strategy"}" v${r.strategyVersion} (${r.range.start} to ${r.range.end})`,
      `per year ${signedPct(mm.cagr)} vs holding ${signedPct(bm.cagr)}; worst drop ${pct(mm.maxDrawdown)} vs holding ${pct(bm.maxDrawdown)}; ${mm.tradeCount} trades`,
    );
  }
  sheet.source = "Alerts";
  for (const al of alerts.filter((x) => x.status === "active"))
    add("Your price alert", `when it closes ${al.direction} ${money(al.price)}`);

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

export async function runFacts(runId: string, sheet = new Sheet()): Promise<FactSheet> {
  const db = getDb();
  const run = await getRun(db, runId);
  if (!run) return { title: "Backtest", asOf: null, facts: sheet.facts };
  const [strategy, version, trades] = await Promise.all([
    getStrategy(db, run.strategyId),
    getStrategyVersion(db, run.strategyVersionId),
    listTrades(db, run._id),
  ]);
  const title = `${strategy?.name ?? "Strategy"} v${run.strategyVersion}`;
  sheet.source = "Backtests";
  sheet.link = `/runs/${run._id.toHexString()}`;
  // Several runs can share one sheet, so every label names the run.
  const add = (label: string, value: string, hint?: string) =>
    sheet.add(`Backtest "${title}" (run ${runId.slice(-6)}): ${label}`, value, hint);
  add("Strategy", title);
  if (version) {
    try {
      const lines = describeStrategy(version.spec, resolveParameters(version.spec));
      add("The rules, in words", lines.join(" "));
    } catch {
      /* rules shown elsewhere */
    }
  }
  add("Status", run.status);
  add("Dates tested", `${run.range.start} to ${run.range.end}`);
  add(
    "Test period (out-of-sample) starts",
    run.split.outOfSampleStart,
    "The rules are judged separately on this later stretch. If they were tuned on the earlier part, this is the honest check.",
  );
  const bsym = run.benchmark?.symbol ?? "benchmark";
  const M = run.metrics;
  const B = run.benchmark?.metrics;
  add("Strategy, whole period", metricsLine(M?.full));
  add(`Just holding ${bsym}, whole period`, metricsLine(B?.full));
  add("Strategy, earlier part (in-sample)", metricsLine(M?.inSample));
  add(`Just holding ${bsym}, earlier part`, metricsLine(B?.inSample));
  add("Strategy, later test part (out-of-sample)", metricsLine(M?.outOfSample));
  add(`Just holding ${bsym}, later test part`, metricsLine(B?.outOfSample));
  if (run.verdict)
    add("The app's verdict", `${run.verdict.headline} ${run.verdict.details.join(" ")}`);

  if (trades.length) {
    const byReason = new Map<string, number>();
    for (const t of trades) {
      const k = t.open ? "still open at the end" : (t.exit?.reason ?? "rule");
      byReason.set(k, (byReason.get(k) ?? 0) + 1);
    }
    add(
      "How trades ended",
      [...byReason].map(([k, v]) => `${v} by ${k}`).join(", "),
      "rule = a sell rule; stopLoss / trailingStop / takeProfit / timeStop = a stop; endOfData = still held when the data ran out.",
    );
    const sorted = [...trades].sort((a, b) => b.pnlPct - a.pnlPct);
    const best = sorted[0]!;
    const worst = sorted[sorted.length - 1]!;
    add("Best trade", `${best.symbol} bought ${best.entry.date}, ${signedPct(best.pnlPct)}`);
    add("Worst trade", `${worst.symbol} bought ${worst.entry.date}, ${signedPct(worst.pnlPct)}`);
    const held = trades.reduce((a, t) => a + t.barsHeld, 0) / trades.length;
    add("Average days held", fixed(held, 0));
    const syms = new Map<string, { n: number; pnl: number }>();
    for (const t of trades) {
      const e = syms.get(t.symbol) ?? { n: 0, pnl: 0 };
      e.n++;
      e.pnl += t.pnl;
      syms.set(t.symbol, e);
    }
    if (syms.size > 1)
      add(
        "Profit by ticker",
        [...syms].map(([k, v]) => `${k}: ${v.n} trades, ${money(v.pnl, 0)}`).join("; "),
      );
  }
  return { title, asOf: run.range.end, facts: sheet.facts };
}

export async function overviewFacts(sheet = new Sheet()): Promise<FactSheet> {
  const db = getDb();
  const [mine, pf] = await Promise.all([readyMyStockSymbols(db), loadPortfolio()]);
  const owned = [...new Set(pf.rows.map((r) => r.holding.symbol))];
  const alertSyms = (await listAlerts(db))
    .filter((a) => a.status === "active")
    .map((a) => a.symbol);
  const symbols = [...new Set([...owned, ...mine, ...alertSyms])].slice(0, 30);
  const series = await loadAdjusted([...symbols, "SPY"]);
  const spy = series.get("SPY");
  sheet.source = "My stocks";
  sheet.add(
    "Stocks covered",
    symbols.length ? symbols.join(", ") : "none yet (add some on My stocks)",
  );
  sheet.source = "What I own";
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
  sheet.source = "Prices";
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

export async function factsFor(ctx: AssistantContext, sheet = new Sheet()): Promise<FactSheet> {
  if (ctx.kind === "stock") return stockFacts(ctx.symbol, sheet);
  if (ctx.kind === "run") return runFacts(ctx.runId, sheet);
  if (ctx.kind === "general") return generalFacts(sheet);
  if (ctx.kind === "goal") return goalFacts(sheet);
  return overviewFacts(sheet);
}

export function factsText(sheet: FactSheet): string {
  return [
    `FACT SHEET: ${sheet.title}${sheet.asOf ? ` (data through ${sheet.asOf})` : ""}`,
    factLines(sheet.facts),
  ].join("\n");
}

/**
 * The small starting sheet for "Ask anything": what the app holds, so the
 * model knows which lookups are worth making. Everything else it looks up.
 */
export async function generalFacts(sheet = new Sheet()): Promise<FactSheet> {
  const db = getDb();
  const [mine, pf, spy, pots, strategies] = await Promise.all([
    readyMyStockSymbols(db),
    loadPortfolio(),
    loadAdjusted(["SPY"]),
    listPots(db),
    listStrategies(db),
  ]);
  const spySer = spy.get("SPY");
  const asOf = spySer ? spySer.dates[spySer.dates.length - 1]! : null;
  sheet.source = "Strategy Lab";
  sheet.add("Today's date", nyDate());
  if (asOf) sheet.add("Latest stored trading day (prices are daily closes)", asOf);
  sheet.add("Stocks on My stocks", mine.length ? mine.join(", ") : "none yet");
  sheet.source = "What I own";
  if (pf.rows.length) {
    const top = pf.rows
      .filter((r) => r.weight != null)
      .slice(0, 8)
      .map((r) => `${r.holding.symbol} ${pct(r.weight, 0)}`);
    sheet.add(
      "What you own (biggest first, share of the total)",
      `${top.join(", ")}${pf.rows.length > 8 ? `, and ${pf.rows.length - 8} more` : ""}; worth ${money(pf.totals.value, 0)} in total`,
    );
  } else sheet.add("What you own", "not recorded yet (import it on What I own)");
  sheet.source = "Strategy Lab";
  const active = pots.filter((p) => p.status === "active");
  if (active.length) sheet.add("Play-money pots running", active.map((p) => p.name).join(", "));
  sheet.add("Strategies saved", String(strategies.length));
  return { title: "Ask anything", asOf, facts: sheet.facts };
}

/** The "My goal" page as facts: the goal, each path and each researched ticker. */
export async function goalFacts(sheet = new Sheet()): Promise<FactSheet> {
  const v = await loadGoalView();
  const g = v.goal;
  const yrs = (y: number | null) => (y == null ? "not within the history" : `${fixed(y, 1)} years`);
  const share = (h: { byYear: { years: number; share: number | null }[] }, y: number) => {
    const s = h.byYear[y - 1]?.share;
    return s == null ? null : `${pct(s, 0)} by year ${y}`;
  };
  sheet.source = "My goal";
  sheet.add(
    "Goal",
    `turn ${money(g.start, 0)} into ${money(g.target, 0)}${g.monthly ? `, adding ${money(g.monthly, 0)} a month` : ", no monthly additions"}`,
  );
  sheet.add(
    "Yearly growth the goal needs",
    v.needed
      .map((n) => `${n.years} years: ${n.rate == null ? "out of reach" : pct(n.rate, 1)} a year`)
      .join("; "),
  );
  if (v.savingOnlyYears != null)
    sheet.add("With no growth at all (only the monthly additions)", yrs(v.savingOnlyYears));
  for (const p of v.paths) {
    const h = p.history;
    sheet.add(
      `Path: ${p.label} (${p.symbols.join(" + ")})`,
      h
        ? [
            `from every past starting day ${h.firstDate} to ${h.lastDate}, half had reached the goal by ${yrs(h.typicalYears)}, 9 in 10 by ${yrs(h.slowYears)}`,
            [3, 5, 7]
              .map((y) => share(h, y))
              .filter(Boolean)
              .join(", ") + " of starts got there",
            `worst fall ${pct(-h.worstDrop, 0)} (${money(g.start, 0)} would have dropped to ${money(g.start * (1 + h.worstDrop), 0)} at the low)`,
            `worst 12 months ${signedPct(h.worstYear, 0)}, average growth ${pct(h.cagr, 1)} a year`,
          ].join("; ")
        : `no stored prices; at an assumed long-run ${pct(p.assumed, 0)} a year it would take ${yrs(p.assumedYears)}`,
    );
  }
  for (const c of v.candidates) {
    const h = c.history;
    sheet.add(
      `Researching: ${c.symbol}${c.name ? ` (${c.name})` : ""}${c.why === "owned" ? ", already owned" : ""}`,
      h
        ? [
            `${fixed(h.historyYears, 1)} years of prices from ${h.firstDate}`,
            `half of past starts reached the goal by ${yrs(h.typicalYears)} (SPY over the same years: ${yrs(c.spySame?.typicalYears ?? null)})`,
            `${share(h, 5) ?? "no 5-year windows"} (SPY ${c.spySame ? (share(c.spySame, 5) ?? "—") : "—"})`,
            `worst fall ${pct(-h.worstDrop, 0)}, worst 12 months ${signedPct(h.worstYear, 0)}`,
            c.isFund ? "a fund" : "a single company",
          ].join("; ")
        : "no stored prices yet",
    );
  }
  const used = v.mix.picks.filter((p) => p.status === "used").map((p) => p.symbol);
  if (used.length || v.mix.picks.length)
    sheet.add(
      "Mix builder picks (share the non-S&P part equally; mix set back to its split once a year)",
      [
        used.length ? used.join(", ") : "none usable yet",
        ...v.mix.picks
          .filter((p) => p.status !== "used")
          .map((p) =>
            p.status === "short"
              ? `${p.symbol} left out (only ${fixed(p.years ?? 0, 1)} years of prices)`
              : `${p.symbol} left out (no prices yet)`,
          ),
        v.mix.window ? `all mixes replayed over ${v.mix.window.from} to ${v.mix.window.to}` : "",
      ]
        .filter(Boolean)
        .join("; "),
    );
  for (const r of v.mix.rows) {
    const h = r.history;
    if (!h) continue;
    sheet.add(
      `Mix: ${r.label}`,
      [
        `half of past starts reached the goal by ${yrs(h.typicalYears)}, 9 in 10 by ${yrs(h.slowYears)}`,
        `${share(h, 5) ?? "no 5-year windows"}`,
        `worst fall ${pct(-h.worstDrop, 0)} (${money(g.start, 0)} to ${money(g.start * (1 + h.worstDrop), 0)})`,
        `worst 12 months ${signedPct(h.worstYear, 0)}, average growth ${pct(h.cagr, 1)} a year`,
      ].join("; "),
    );
  }
  return { title: "My goal", asOf: v.asOf, facts: sheet.facts };
}

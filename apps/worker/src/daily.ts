import type { Db } from "mongodb";
import {
  checkAlerts,
  getStrategyVersion,
  listFollows,
  listPots,
  loadBars,
  loadCorporateActions,
  longTermSymbols,
  saveDailySignals,
  savePotSnapshot,
  type FollowDoc,
  type PotDoc,
} from "@strategy-lab/db";
import { ruleTrust, runBacktest, signalRows } from "@strategy-lab/engine";
import type {
  BacktestResult,
  PotOrder,
  PotPosition,
  PotSnapshot,
  PotTrade,
  StrategySpec,
} from "@strategy-lab/shared";
import { nyClock } from "./schedule";

const POT_BENCHMARK = "SPY";

async function loadFor(db: Db, spec: StrategySpec, now: Date, extra: string[] = []) {
  if (spec.universe.type !== "symbols")
    throw new Error("Only symbol-list universes are supported.");
  const symbols = [...new Set([...spec.universe.symbols, spec.benchmark, ...extra])];
  const bars = await loadBars(db, symbols, { to: nyClock(now).date }, now);
  const actions = await loadCorporateActions(db, symbols, now);
  let first: string | null = null;
  let last: string | null = null;
  for (const s of spec.universe.symbols) {
    const b = bars[s];
    if (!b?.length) continue;
    if (!first || b[0]!.date < first) first = b[0]!.date;
    if (!last || b.at(-1)!.date > last) last = b.at(-1)!.date;
  }
  return { bars, actions, first, last };
}

/**
 * Replays a followed strategy over all stored history up to the latest close
 * and saves what it says for each ticker now, plus its test-period record.
 */
export async function computeFollowSignals(db: Db, follow: FollowDoc, now: Date = new Date()) {
  const version = await getStrategyVersion(db, follow.strategyVersionId);
  if (!version) throw new Error("The followed strategy version no longer exists.");
  const spec = version.spec;
  const { bars, actions, first, last } = await loadFor(db, spec, now);
  if (!first || !last) throw new Error("No stored prices for this strategy's tickers yet.");
  const result = runBacktest({
    spec,
    bars,
    actions,
    range: { start: first, end: last },
    forward: true,
  });
  const rows = signalRows(spec, result, await longTermSymbols(db));
  await saveDailySignals(db, {
    followId: follow._id,
    strategyId: follow.strategyId,
    strategyVersionId: follow.strategyVersionId,
    strategyVersion: follow.strategyVersion,
    name: follow.name,
    asOf: result.endState!.asOf,
    computedAt: now,
    trust: ruleTrust(result),
    rows,
  });
  return { asOf: result.endState!.asOf, rows: rows.length };
}

/**
 * Runs each of the pot's strategies forward from the pot's start date (older
 * prices are only used to warm up indicators), then adds the sleeves together.
 * Because stored prices never change, the same evening always gives the same
 * answer, and earlier days are never rewritten by later ones.
 */
export async function computePot(
  db: Db,
  pot: PotDoc,
  now: Date = new Date(),
): Promise<PotSnapshot> {
  const results: { name: string; capital: number; result: BacktestResult | null }[] = [];
  const notes: string[] = [];
  for (const sleeve of pot.sleeves) {
    const capital = (pot.amount * sleeve.weight) / 100;
    const version = await getStrategyVersion(db, sleeve.strategyVersionId);
    if (!version) {
      notes.push(`${sleeve.name}: its strategy version was deleted, so it holds cash.`);
      results.push({ name: sleeve.name, capital, result: null });
      continue;
    }
    const spec: StrategySpec = {
      ...version.spec,
      portfolio: { ...version.spec.portfolio, initialCapital: capital },
      benchmark: POT_BENCHMARK,
    };
    const { bars, actions, last } = await loadFor(db, spec, now);
    if (!last || last < pot.startDate) {
      results.push({ name: sleeve.name, capital, result: null });
      continue;
    }
    const result = runBacktest({
      spec,
      bars,
      actions,
      range: { start: pot.startDate, end: last },
      forward: true,
    });
    results.push({ name: sleeve.name, capital, result });
  }

  // Add the sleeves up day by day. A sleeve with no data yet counts as cash.
  const dates = [
    ...new Set(results.flatMap((r) => r.result?.equity.map((e) => e.date) ?? [])),
  ].sort();
  const curve = dates.map((date) => {
    let equity = 0;
    let benchmark = 0;
    for (const r of results) {
      const pts = r.result?.equity ?? [];
      const p = [...pts].reverse().find((e) => e.date <= date);
      equity += p ? p.equity : r.capital;
      benchmark += p ? p.benchmark : r.capital;
    }
    return { date, equity, benchmark };
  });
  const dd = (xs: number[]) => {
    let peak = -Infinity;
    let worst = 0;
    for (const x of xs) {
      peak = Math.max(peak, x);
      worst = Math.min(worst, x / peak - 1);
    }
    return worst;
  };

  const positions: PotPosition[] = [];
  const orders: PotOrder[] = [];
  const trades: PotTrade[] = [];
  let cash = 0;
  let costs = 0;
  let tradeCount = 0;
  for (const r of results) {
    const end = r.result?.endState;
    cash += end ? end.cash : r.capital;
    if (!r.result || !end) continue;
    positions.push(...end.positions.map((p) => ({ ...p, sleeve: r.name })));
    orders.push(...end.orders.map((o) => ({ ...o, sleeve: r.name })));
    for (const t of r.result.trades) {
      costs +=
        t.entry.commission + t.entry.slippage + (t.exit ? t.exit.commission + t.exit.slippage : 0);
      if (!t.exit) continue;
      tradeCount++;
      trades.push({
        sleeve: r.name,
        symbol: t.symbol,
        entryDate: t.entry.date,
        entryPrice: t.entry.price,
        exitDate: t.exit.date,
        exitPrice: t.exit.price,
        reason: t.exit.reason,
        pnl: t.pnl,
        pnlPct: t.pnlPct,
      });
    }
    for (const n of r.result.notes)
      if (n.kind === "orderCut" || n.kind === "orderCancelled")
        notes.push(`${r.name}: ${n.message}`);
  }
  trades.sort((a, b) => (a.exitDate < b.exitDate ? 1 : -1));
  const lastPoint = curve.at(-1);
  const value = lastPoint?.equity ?? pot.amount;
  const benchmarkValue = lastPoint?.benchmark ?? pot.amount;
  return {
    asOf: lastPoint?.date ?? pot.startDate,
    computedAt: now,
    firstDay: curve[0]?.date ?? null,
    value,
    cash,
    benchmarkValue,
    totalReturn: value / pot.amount - 1,
    benchmarkReturn: benchmarkValue / pot.amount - 1,
    maxDrawdown: dd([pot.amount, ...curve.map((c) => c.equity)]),
    benchmarkMaxDrawdown: dd([pot.amount, ...curve.map((c) => c.benchmark)]),
    costsPaid: costs,
    tradeCount,
    positions,
    orders,
    recentTrades: trades.slice(0, 50),
    curve,
    sleeves: results.map((r) => ({
      name: r.name,
      start: r.capital,
      value: r.result?.equity.at(-1)?.equity ?? r.capital,
    })),
    notes: notes.slice(-20),
  };
}

export interface DailyUpdateReport {
  follows: { name: string; asOf?: string; error?: string }[];
  pots: { name: string; asOf?: string; error?: string }[];
  /** Price alerts set off by the latest closes. */
  alerts?: { symbol: string; direction: string; price: number; date?: string }[];
}

/** Refreshes the Today page and every active pot. One failure doesn't stop the rest. */
export async function dailyUpdate(
  db: Db,
  opts: {
    followIds?: string[];
    potIds?: string[];
    now?: Date;
    onProgress?: (p: number, m: string) => Promise<void> | void;
  } = {},
): Promise<DailyUpdateReport> {
  const now = opts.now ?? new Date();
  const only = (ids?: string[]) => (ids ? new Set(ids) : null);
  const fIds = only(opts.followIds);
  const pIds = only(opts.potIds);
  const follows = (await listFollows(db)).filter((f) => !fIds || fIds.has(f._id.toHexString()));
  const pots = (await listPots(db)).filter(
    (p) => p.status === "active" && (!pIds || pIds.has(p._id.toHexString())),
  );
  const total = follows.length + pots.length || 1;
  let done = 0;
  const report: DailyUpdateReport = { follows: [], pots: [] };
  for (const f of follows) {
    await opts.onProgress?.((100 * done++) / total, `Reading ${f.name}`);
    try {
      const r = await computeFollowSignals(db, f, now);
      report.follows.push({ name: f.name, asOf: r.asOf });
    } catch (e) {
      report.follows.push({ name: f.name, error: e instanceof Error ? e.message : String(e) });
    }
  }
  for (const p of pots) {
    await opts.onProgress?.((100 * done++) / total, `Updating pot ${p.name}`);
    try {
      const snap = await computePot(db, p, now);
      await savePotSnapshot(db, p._id, snap);
      report.pots.push({ name: p.name, asOf: snap.asOf });
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      await savePotSnapshot(db, p._id, null, message);
      report.pots.push({ name: p.name, error: message });
    }
  }
  const fired = await checkAlerts(db, now);
  if (fired.length)
    report.alerts = fired.map((a) => ({
      symbol: a.symbol,
      direction: a.direction,
      price: a.price,
      ...(a.triggeredDate ? { date: a.triggeredDate } : {}),
    }));
  await opts.onProgress?.(100, `${follows.length} rules, ${pots.length} pots updated`);
  return report;
}

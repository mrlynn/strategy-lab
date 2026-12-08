import type {
  BacktestResult,
  Condition,
  EndState,
  EquityPoint,
  ExitReason,
  Fill,
  Period,
  RunNote,
  StrategySpec,
  TradeRecord,
} from "@strategy-lab/shared";
import { adjustBars } from "./adjust";
import { BarView, computeIndicators, type IndicatorValues, type PositionView } from "./evaluate";
import { judge, splitMetrics } from "./metrics";
import { describeCondition } from "./spec/describe";
import { num, resolveParameters, validateStrategy } from "./spec/validate";
import type { AdjustedSeries, CorporateAction, RawBar } from "./types";

export const ENGINE_VERSION = "1.0.0";

export interface BacktestInput {
  spec: StrategySpec;
  /** Parameter overrides; defaults come from spec.parameters. */
  parameters?: Record<string, number>;
  /**
   * Raw daily bars per symbol, sorted by date. Include history before
   * range.start so indicators can warm up, and the benchmark symbol.
   */
  bars: Record<string, readonly RawBar[]>;
  /** Splits and dividends known at the data snapshot. */
  actions: readonly CorporateAction[];
  range: { start: string; end: string };
  /** Defaults to 70% of the way through the tradable days (see testShare). */
  outOfSampleStart?: string;
  /** Share of the tradable days kept back as the test period when outOfSampleStart isn't given. Default 0.3. */
  testShare?: number;
  /** Called now and then with 0..100. */
  onProgress?: (percent: number) => void;
  /**
   * Forward mode, for daily signals and paper portfolios: the rules also run
   * at the last close, and the result's endState lists the orders for the
   * next open (instead of noting them as never filled), the positions held,
   * and why each other symbol isn't a buy.
   */
  forward?: boolean;
}

interface SymbolState {
  series: AdjustedSeries;
  ind: IndicatorValues;
  index: Map<string, number>;
}

interface Position {
  symbol: string;
  shares: number;
  entry: Fill & { why: string };
  entryCost: number;
  entryAdj: number;
  barsHeld: number;
  highestClose: number;
  highestHigh: number;
  lowestClose: number;
  stopLoss?: number;
  takeProfit?: number;
  trail?: number;
  dividends: number;
  lastRawClose: number;
  period: Period;
}

interface Order {
  side: "buy" | "sell";
  symbol: string;
  signalDate: string;
  signalCal: number;
  shares: number;
  why: string;
  reason?: ExitReason;
  stopLevel?: number;
  rank: number;
}

const money = (x: number) =>
  `${x < 0 ? "-" : ""}$${Math.abs(x).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * Runs a strategy over daily bars. Deterministic: same inputs, same output.
 *
 * The daily loop (spec section 12.1), for each trading day t:
 *  1. Splits and dividends with ex-date t adjust held shares and cash.
 *  2. At t's open: fill orders decided at t-1's close, sells first.
 *  3. Intrabar stops, if configured.
 *  4. At t's close: update trackers, check stops then exit rules, queue sells.
 *  5. Mark to market.
 *  6. Check entry rules on flat symbols, rank, size, queue buys for t+1.
 *
 * Decisions only read bars up to t (BarView refuses anything later), and every
 * fill happens on a later day than its signal (asserted below).
 */
export function runBacktest(input: BacktestInput): BacktestResult {
  const check = validateStrategy(input.spec);
  if (!check.ok) {
    throw new Error(
      `The strategy has problems:\n${check.errors.map((e) => `  - ${e.path}: ${e.message}`).join("\n")}`,
    );
  }
  const spec = input.spec;
  const params = resolveParameters(spec, input.parameters);
  const { start, end } = input.range;
  if (!(start <= end)) throw new Error(`The start date ${start} is after the end date ${end}.`);
  if (spec.universe.type !== "symbols")
    throw new Error("Only symbol-list universes are supported.");

  const universe = [...new Set(spec.universe.symbols)].sort();
  const notes: RunNote[] = [];
  const slip = spec.costs.slippageBps / 10_000;
  const comm = spec.costs.commission;
  const commission = (shares: number, price: number) =>
    Math.max(
      comm.min ?? 0,
      (comm.perTrade ?? 0) +
        (comm.perShare ?? 0) * shares +
        ((comm.percent ?? 0) / 100) * shares * price,
    );
  const fractional = spec.sizing.rounding === "fractional";
  const roundShares = (x: number) =>
    fractional ? Math.max(0, Math.floor(x * 1e6) / 1e6) : Math.max(0, Math.floor(x + 1e-9));

  // Prepare each symbol: adjust, compute indicators, index by date.
  const states = new Map<string, SymbolState>();
  const prepare = (sym: string): SymbolState | undefined => {
    const bars = (input.bars[sym] ?? []).filter((b) => b.date <= end);
    if (!bars.length) return undefined;
    const series = adjustBars(sym, bars, input.actions);
    const ind = computeIndicators(series, spec.indicators, params);
    return { series, ind, index: new Map(series.dates.map((d, i) => [d, i])) };
  };
  for (const sym of universe) {
    const st = prepare(sym);
    if (st) states.set(sym, st);
    else
      notes.push({
        date: start,
        symbol: sym,
        kind: "missingBar",
        message: `No price data for ${sym}, so it was left out.`,
      });
  }
  if (!states.size)
    throw new Error(
      "None of the strategy's symbols have price data in this range. Download data first.",
    );
  const bench = states.get(spec.benchmark) ?? prepare(spec.benchmark);
  if (!bench)
    throw new Error(`No price data for the benchmark ${spec.benchmark}. Download it first.`);

  // Trading calendar: every date in range on which any symbol traded.
  const dateSet = new Set<string>();
  for (const st of [...states.values(), bench])
    for (const d of st.series.dates) if (d >= start && d <= end) dateSet.add(d);
  const calendar = [...dateSet].sort();
  if (!calendar.length) throw new Error(`No trading days between ${start} and ${end}.`);

  // First day any symbol has a full warm-up.
  let firstTradable: string | null = null;
  for (const st of states.values()) {
    const d = st.series.dates[check.maxLookback - 1];
    if (d && (!firstTradable || d < firstTradable)) firstTradable = d;
  }
  if (firstTradable && firstTradable < calendar[0]!) firstTradable = calendar[0]!;
  if (firstTradable && firstTradable > calendar.at(-1)!) firstTradable = null;

  const oosStart =
    input.outOfSampleStart ?? defaultOutOfSampleStart(calendar, firstTradable, input.testShare);
  const periodOf = (date: string): Period => (date < oosStart ? "inSample" : "outOfSample");

  let cash = spec.portfolio.initialCapital;
  const positions = new Map<string, Position>();
  let pending: Order[] = [];
  const waiting = new Map<string, EndState["waiting"][number]>();
  const trades: TradeRecord[] = [];
  const equity: EquityPoint[] = [];

  // Benchmark: buy at the first open in range (with slippage), hold, reinvest dividends.
  const b0 = calendar.map((d) => bench.index.get(d)).find((i) => i !== undefined);
  const benchStartAdj = b0 === undefined ? undefined : bench.series.adj.o[b0]! * (1 + slip);
  let benchValue = spec.portfolio.initialCapital;

  const positionView = (p: Position, st: SymbolState, i: number): PositionView => ({
    entryPrice: p.entryAdj,
    barsHeld: p.barsHeld,
    highestCloseSinceEntry: p.highestClose,
    lowestCloseSinceEntry: p.lowestClose,
    unrealizedPct: (st.series.adj.c[i]! / p.entryAdj - 1) * 100,
  });

  const closeTrade = (
    p: Position,
    fill: Fill,
    reason: ExitReason,
    why: string,
    stopLevel?: number,
  ) => {
    const proceeds = p.shares * fill.price - fill.commission;
    cash += proceeds;
    const pnl = proceeds - p.entryCost + p.dividends;
    trades.push({
      symbol: p.symbol,
      side: "long",
      shares: p.shares,
      entry: p.entry,
      exit: { ...fill, reason, why, ...(stopLevel !== undefined ? { stopLevel } : {}) },
      dividends: p.dividends,
      pnl,
      pnlPct: pnl / p.entryCost,
      barsHeld: p.barsHeld,
      period: p.period,
      open: false,
    });
    positions.delete(p.symbol);
  };

  const distance = (
    d: { type: "percent"; value: unknown } | { type: "atr"; ref: string; multiple: unknown },
    st: SymbolState,
    i: number,
    anchor: number,
    dir: 1 | -1,
  ): number | undefined => {
    if (d.type === "percent") return anchor * (1 + (dir * num(d.value as never, params)) / 100);
    const a = st.ind[d.ref]?.value?.[i];
    if (a == null) return undefined;
    return anchor + dir * num(d.multiple as never, params) * a;
  };

  for (let t = 0; t < calendar.length; t++) {
    const date = calendar[t]!;
    const exitedToday = new Set<string>();

    // 1. Corporate actions on held positions.
    for (const p of positions.values()) {
      const st = states.get(p.symbol)!;
      for (const a of st.series.actionsByDate.get(date) ?? []) {
        if (!st.index.has(date)) continue;
        if (a.type === "split" && a.ratio) {
          const before = p.shares;
          p.shares = fractional ? p.shares * a.ratio : Math.floor(p.shares * a.ratio + 1e-9);
          notes.push({
            date,
            symbol: p.symbol,
            kind: "split",
            message: `${p.symbol} split ${a.ratio}-for-1: ${before} shares became ${p.shares}.`,
          });
        } else if (a.type === "dividend" && a.amount) {
          const cashIn = p.shares * a.amount;
          cash += cashIn;
          p.dividends += cashIn;
          notes.push({
            date,
            symbol: p.symbol,
            kind: "dividend",
            message: `${p.symbol} paid a ${money(a.amount)}/share dividend: ${money(cashIn)} added to cash.`,
          });
        }
      }
    }

    // 2. Fills at the open: sells first (frees cash), then buys in rank order.
    const carry: Order[] = [];
    const orders = [...pending].sort((a, b) =>
      a.side === b.side ? a.rank - b.rank : a.side === "sell" ? -1 : 1,
    );
    for (const o of orders) {
      const st = states.get(o.symbol)!;
      const i = st.index.get(date);
      if (i === undefined) {
        if (o.side === "sell") carry.push(o);
        else
          notes.push({
            date,
            symbol: o.symbol,
            kind: "orderCancelled",
            message: `Buy of ${o.symbol} cancelled: no price for it on ${date}.`,
          });
        continue;
      }
      if (!(t > o.signalCal))
        throw new Error("Engine bug: an order tried to fill on or before its signal day.");
      const open = st.series.raw.o[i]!;
      const factor = st.series.factor[i]!;
      if (o.side === "sell") {
        const p = positions.get(o.symbol);
        if (!p) continue;
        const price = open * (1 - slip);
        const fill: Fill = {
          signalDate: o.signalDate,
          date,
          price,
          adjPrice: price * factor,
          open,
          slippage: (open - price) * p.shares,
          commission: commission(p.shares, price),
        };
        closeTrade(p, fill, o.reason!, o.why, o.stopLevel);
        exitedToday.add(o.symbol);
      } else {
        const price = open * (1 + slip);
        let shares = o.shares;
        let cost = shares * price + commission(shares, price);
        if (cost > cash) {
          const per = price * (1 + (comm.percent ?? 0) / 100) + (comm.perShare ?? 0);
          shares = roundShares((cash - (comm.perTrade ?? 0)) / per);
          while (shares > 0 && shares * price + commission(shares, price) > cash)
            shares = fractional ? shares * 0.999 : shares - 1;
          shares = roundShares(shares);
          cost = shares * price + commission(shares, price);
          if (shares <= 0) {
            notes.push({
              date,
              symbol: o.symbol,
              kind: "orderCancelled",
              message: `Buy of ${o.symbol} cancelled: not enough cash (${money(cash)}) for even one share at ${money(price)}.`,
            });
            continue;
          }
          notes.push({
            date,
            symbol: o.symbol,
            kind: "orderCut",
            message: `Buy of ${o.symbol} cut from ${o.shares} to ${shares} shares: only ${money(cash)} cash was free.`,
          });
        }
        cash -= cost;
        const adj = price * factor;
        const p: Position = {
          symbol: o.symbol,
          shares,
          entry: {
            signalDate: o.signalDate,
            date,
            price,
            adjPrice: adj,
            open,
            slippage: (price - open) * shares,
            commission: commission(shares, price),
            why: o.why,
          },
          entryCost: cost,
          entryAdj: adj,
          barsHeld: 0,
          highestClose: adj,
          highestHigh: adj,
          lowestClose: adj,
          dividends: 0,
          lastRawClose: st.series.raw.c[i]!,
          period: periodOf(date),
        };
        // Stop levels start from the fill price; ATR distances use the signal day's ATR.
        const stops = spec.stops ?? {};
        const sigIdx = st.index.get(o.signalDate) ?? i - 1;
        if (stops.stopLoss) p.stopLoss = distance(stops.stopLoss, st, sigIdx, adj, -1);
        if (stops.takeProfit) p.takeProfit = distance(stops.takeProfit, st, sigIdx, adj, 1);
        if (stops.trailingStop) p.trail = distance(stops.trailingStop, st, sigIdx, adj, -1);
        positions.set(o.symbol, p);
      }
    }
    pending = carry;

    // 3. Intrabar stops: a resting order hit during the day, using levels set before today.
    if (spec.execution.stopTrigger === "intrabar") {
      for (const p of [...positions.values()].sort((a, b) => (a.symbol < b.symbol ? -1 : 1))) {
        const st = states.get(p.symbol)!;
        const i = st.index.get(date);
        if (i === undefined || pending.some((o) => o.symbol === p.symbol)) continue;
        const { o: ao, h: ah, l: al } = st.series.adj;
        const factor = st.series.factor[i]!;
        const down = [p.stopLoss, p.trail].filter((x): x is number => x !== undefined);
        const level = down.length ? Math.max(...down) : undefined;
        let hit: { level: number; adjFill: number; reason: ExitReason } | undefined;
        if (level !== undefined && al[i]! <= level)
          hit = {
            level,
            adjFill: Math.min(ao[i]!, level),
            reason: level === p.trail && p.trail !== p.stopLoss ? "trailingStop" : "stopLoss",
          };
        else if (p.takeProfit !== undefined && ah[i]! >= p.takeProfit)
          hit = {
            level: p.takeProfit,
            adjFill: Math.max(ao[i]!, p.takeProfit),
            reason: "takeProfit",
          };
        if (!hit) continue;
        const rawLevel = hit.adjFill / factor;
        const price = rawLevel * (1 - slip);
        const fill: Fill = {
          signalDate: date,
          date,
          price,
          adjPrice: price * factor,
          open: st.series.raw.o[i]!,
          slippage: (rawLevel - price) * p.shares,
          commission: commission(p.shares, price),
        };
        closeTrade(
          p,
          fill,
          hit.reason,
          `${hit.reason === "takeProfit" ? "Take profit" : hit.reason === "trailingStop" ? "Trailing stop" : "Stop loss"} order hit during the day at ${money(hit.level)} (adjusted). Gaps past the level fill at the open instead.`,
          hit.level,
        );
        exitedToday.add(p.symbol);
      }
    }

    // 4. At the close: update trackers, then stops, then exit rules.
    for (const p of [...positions.values()].sort((a, b) => (a.symbol < b.symbol ? -1 : 1))) {
      const st = states.get(p.symbol)!;
      const i = st.index.get(date);
      if (i === undefined) continue;
      const c = st.series.adj.c[i]!;
      p.lastRawClose = st.series.raw.c[i]!;
      p.barsHeld++;
      p.highestClose = Math.max(p.highestClose, c);
      p.highestHigh = Math.max(p.highestHigh, st.series.adj.h[i]!);
      p.lowestClose = Math.min(p.lowestClose, c);
      const ts = spec.stops?.trailingStop;
      if (ts) {
        const anchor = ts.anchor === "highestHigh" ? p.highestHigh : p.highestClose;
        const lvl = distance(ts, st, i, anchor, -1);
        if (lvl !== undefined) p.trail = Math.max(p.trail ?? -Infinity, lvl);
      }
      if (pending.some((o) => o.symbol === p.symbol)) continue;
      let exit: { reason: ExitReason; why: string; stopLevel?: number } | undefined;
      const closeMode = spec.execution.stopTrigger === "close";
      if (closeMode && p.stopLoss !== undefined && c <= p.stopLoss)
        exit = {
          reason: "stopLoss",
          stopLevel: p.stopLoss,
          why: `Stop loss: the close (${money(c)}) fell to or below the stop at ${money(p.stopLoss)}, set from the price paid (${money(p.entryAdj)}).`,
        };
      else if (closeMode && p.trail !== undefined && c <= p.trail)
        exit = {
          reason: "trailingStop",
          stopLevel: p.trail,
          why: `Trailing stop: the close (${money(c)}) fell to or below the stop at ${money(p.trail)}, which trails the best ${spec.stops?.trailingStop?.anchor === "highestHigh" ? "high" : "close"} since buying (${money(spec.stops?.trailingStop?.anchor === "highestHigh" ? p.highestHigh : p.highestClose)}).`,
        };
      else if (closeMode && p.takeProfit !== undefined && c >= p.takeProfit)
        exit = {
          reason: "takeProfit",
          stopLevel: p.takeProfit,
          why: `Take profit: the close (${money(c)}) reached the target of ${money(p.takeProfit)}.`,
        };
      else if (spec.stops?.timeStop && p.barsHeld >= num(spec.stops.timeStop.maxBars, params))
        exit = {
          reason: "timeStop",
          why: `Time stop: held for ${p.barsHeld} trading days, the most this strategy allows.`,
        };
      else if (spec.rules.exit.length) {
        const view = new BarView(st.series, st.ind, spec, params, i, positionView(p, st, i));
        const hits = spec.rules.exit.filter((r) => view.test(r) === true);
        if (hits.length)
          exit = {
            reason: "rule",
            why: `Sell signal on ${date}: ${hits.map((h) => describeCondition(h, spec, params)).join("; and ")}.`,
          };
      }
      if (exit)
        pending.push({
          side: "sell",
          symbol: p.symbol,
          signalDate: date,
          signalCal: t,
          shares: p.shares,
          why: exit.why,
          reason: exit.reason,
          stopLevel: exit.stopLevel,
          rank: 0,
        });
    }

    // 5. Mark to market at the close.
    let value = cash;
    for (const p of positions.values()) value += p.shares * p.lastRawClose;
    const bi = bench.index.get(date);
    if (bi !== undefined && benchStartAdj !== undefined)
      benchValue = (spec.portfolio.initialCapital * bench.series.adj.c[bi]!) / benchStartAdj;
    equity.push({ date, equity: value, cash, positions: positions.size, benchmark: benchValue });

    // 6. Entry rules on flat symbols. Orders fill at the next open.
    const lastDay = t === calendar.length - 1;
    if (lastDay && !input.forward) break;
    const candidates: {
      symbol: string;
      rankValue: number | undefined;
      view: BarView;
      st: SymbolState;
      i: number;
    }[] = [];
    for (const [sym, st] of states) {
      const i = st.index.get(date);
      if (positions.has(sym)) continue;
      if (i === undefined || exitedToday.has(sym)) {
        if (lastDay)
          waiting.set(sym, {
            symbol: sym,
            blockedBy: [],
            ...(i === undefined ? { noData: true } : { justSold: true }),
          });
        continue;
      }
      const view = new BarView(st.series, st.ind, spec, params, i);
      if (!spec.rules.entry.every((r: Condition) => view.test(r) === true)) {
        if (lastDay)
          waiting.set(sym, {
            symbol: sym,
            lastDate: date,
            lastClose: st.series.raw.c[i]!,
            blockedBy: spec.rules.entry
              .map((r) => ({ r, ok: view.test(r) }))
              .filter((x) => x.ok !== true)
              .map(
                (x) =>
                  describeCondition(x.r, spec, params) +
                  (x.ok === undefined ? " (not enough history yet)" : ""),
              ),
          });
        continue;
      }
      const rankValue = spec.portfolio.rankBy ? view.value(spec.portfolio.rankBy.value) : undefined;
      candidates.push({ symbol: sym, rankValue, view, st, i });
    }
    if (!candidates.length) continue;
    const rb = spec.portfolio.rankBy;
    candidates.sort((a, b) => {
      if (rb) {
        const av = a.rankValue;
        const bv = b.rankValue;
        if (av !== bv) {
          if (av === undefined) return 1;
          if (bv === undefined) return -1;
          return rb.order === "asc" ? av - bv : bv - av;
        }
      }
      return a.symbol < b.symbol ? -1 : 1;
    });
    const leaving = pending.filter((o) => o.side === "sell").length;
    let slots = spec.portfolio.maxPositions - (positions.size - leaving);
    let rank = 0;
    for (const c of candidates) {
      if (slots <= 0) {
        if (lastDay)
          waiting.set(c.symbol, {
            symbol: c.symbol,
            lastDate: date,
            lastClose: c.st.series.raw.c[c.i]!,
            blockedBy: [],
            noRoom: true,
          });
        notes.push({
          date,
          symbol: c.symbol,
          kind: "info",
          message: `Buy signal for ${c.symbol} skipped: already at the limit of ${spec.portfolio.maxPositions} positions.`,
        });
        continue;
      }
      const rawClose = c.st.series.raw.c[c.i]!;
      const factor = c.st.series.factor[c.i]!;
      const sz = spec.sizing;
      const v = num(sz.value, params);
      let shares: number;
      let sizeWhy: string;
      if (sz.type === "percentEquity") {
        shares = roundShares((value * v) / 100 / rawClose);
        sizeWhy = `${v}% of the account (${money(value)}) at the ${money(rawClose)} close = ${shares} shares`;
      } else if (sz.type === "fixedNotional") {
        shares = roundShares(v / rawClose);
        sizeWhy = `${money(v)} at the ${money(rawClose)} close = ${shares} shares`;
      } else if (sz.type === "fixedShares") {
        shares = roundShares(v);
        sizeWhy = `a fixed ${shares} shares`;
      } else {
        const dist = c.view.value(sz.stopDistance);
        if (dist === undefined || dist <= 0) continue;
        const rawDist = dist / factor;
        shares = roundShares((value * v) / 100 / rawDist);
        sizeWhy = `risking ${v}% of ${money(value)} with a ${money(rawDist)}/share stop distance = ${shares} shares`;
      }
      if (shares <= 0) {
        notes.push({
          date,
          symbol: c.symbol,
          kind: "orderCancelled",
          message: `Buy signal for ${c.symbol} skipped: the position size worked out to 0 shares.`,
        });
        continue;
      }
      const why = `Buy signal on ${date}: ${spec.rules.entry.map((r) => describeCondition(r, spec, params)).join(", and ")}. Size: ${sizeWhy}.`;
      pending.push({
        side: "buy",
        symbol: c.symbol,
        signalDate: date,
        signalCal: t,
        shares,
        why,
        rank: rank++,
      });
      slots--;
    }

    if (input.onProgress && t % 250 === 0) input.onProgress((t / calendar.length) * 100);
  }

  // End of data: unfilled orders are cancelled; open positions are marked, not closed.
  const last = calendar.at(-1)!;
  const endState = input.forward
    ? buildEndState(last, cash, equity.at(-1)?.equity ?? cash, positions, pending, waiting, states)
    : undefined;
  for (const o of input.forward ? [] : pending)
    notes.push({
      date: last,
      symbol: o.symbol,
      kind: "orderCancelled",
      message: `${o.side === "buy" ? "Buy" : "Sell"} of ${o.symbol} decided on ${o.signalDate} was never filled: the test ended before the next open.`,
    });
  for (const p of [...positions.values()].sort((a, b) => (a.symbol < b.symbol ? -1 : 1))) {
    const marked = p.shares * p.lastRawClose;
    const pnl = marked - p.entryCost + p.dividends;
    trades.push({
      symbol: p.symbol,
      side: "long",
      shares: p.shares,
      entry: p.entry,
      dividends: p.dividends,
      pnl,
      pnlPct: pnl / p.entryCost,
      barsHeld: p.barsHeld,
      period: p.period,
      open: true,
    });
  }
  trades.sort((a, b) =>
    a.entry.date === b.entry.date
      ? a.symbol < b.symbol
        ? -1
        : 1
      : a.entry.date < b.entry.date
        ? -1
        : 1,
  );
  input.onProgress?.(100);

  const initial = spec.portfolio.initialCapital;
  const metrics = splitMetrics(
    equity,
    initial,
    trades,
    oosStart,
    (p) => p.equity,
    (p) => p.positions > 0,
  );
  const benchMetrics = splitMetrics(
    equity,
    initial,
    [],
    oosStart,
    (p) => p.benchmark,
    () => true,
  );
  return {
    engineVersion: ENGINE_VERSION,
    range: { start: calendar[0]!, end: last },
    outOfSampleStart: oosStart,
    firstTradableDate: firstTradable,
    initialCapital: initial,
    metrics,
    benchmark: { symbol: spec.benchmark, metrics: benchMetrics },
    verdict: judge(metrics, benchMetrics, spec.benchmark),
    trades,
    equity,
    notes,
    ...(endState ? { endState } : {}),
  };
}

function buildEndState(
  asOf: string,
  cash: number,
  equity: number,
  positions: Map<string, Position>,
  pending: Order[],
  waiting: Map<string, EndState["waiting"][number]>,
  states: Map<string, SymbolState>,
): EndState {
  const held = [...positions.values()]
    .sort((a, b) => (a.symbol < b.symbol ? -1 : 1))
    .map((p) => {
      const st = states.get(p.symbol)!;
      // Last day this symbol has a bar (normally asOf).
      let i = st.index.get(asOf);
      if (i === undefined) i = st.series.dates.length - 1;
      const factor = st.series.factor[i]!;
      const value = p.shares * p.lastRawClose;
      const pnl = value - p.entryCost + p.dividends;
      const stops = [
        p.stopLoss !== undefined ? { level: p.stopLoss, kind: "stopLoss" as const } : null,
        p.trail !== undefined ? { level: p.trail, kind: "trailingStop" as const } : null,
      ].filter((x) => x !== null);
      const nearest = stops.sort((a, b) => b.level - a.level)[0];
      return {
        symbol: p.symbol,
        shares: p.shares,
        entryDate: p.entry.date,
        entryPrice: p.entry.price,
        lastDate: st.series.dates[i]!,
        lastClose: p.lastRawClose,
        value,
        pnl,
        pnlPct: pnl / p.entryCost,
        barsHeld: p.barsHeld,
        ...(nearest ? { stopLevel: nearest.level / factor, stopKind: nearest.kind } : {}),
      };
    });
  return {
    asOf,
    cash,
    equity,
    positions: held,
    orders: pending
      .slice()
      .sort((a, b) => (a.side === b.side ? a.rank - b.rank : a.side === "sell" ? -1 : 1))
      .map((o) => ({
        side: o.side,
        symbol: o.symbol,
        signalDate: o.signalDate,
        shares: o.shares,
        why: o.why,
        ...(o.reason ? { reason: o.reason } : {}),
      })),
    waiting: [...waiting.values()].sort((a, b) => (a.symbol < b.symbol ? -1 : 1)),
  };
}

/** The last 30% (or testShare) of the days on which the strategy could trade. */
export function defaultOutOfSampleStart(
  calendar: readonly string[],
  firstTradable: string | null,
  testShare = 0.3,
): string {
  const share = Number.isFinite(testShare) ? Math.min(0.9, Math.max(0.05, testShare)) : 0.3;
  const from = firstTradable ? Math.max(0, calendar.indexOf(firstTradable)) : 0;
  const k = from + Math.floor((calendar.length - from) * (1 - share));
  return calendar[Math.min(k, calendar.length - 1)]!;
}

import type { BacktestResult, RuleTrust, SignalRow, StrategySpec } from "@strategy-lab/shared";

const money = (x: number) =>
  `$${x.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
/** "2026-03-25" -> "Mar 25, 2026". */
const day = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });

/** Strips the engine's "Buy signal on 2026-12-04: " prefix and the sizing tail for a short reason. */
function reasonOnly(why: string): string {
  return why
    .replace(/^(Buy|Sell) signal on \d{4}-\d{2}-\d{2}: /, "")
    .replace(/\. Size: .*$/, "")
    .replace(/\.$/, "");
}

/**
 * Turns a forward-mode backtest into one row per ticker: what the rules say
 * after the last close (buy, sell, keep holding, or stay out) and why.
 * "If you had followed these rules all along" is the frame: a hold means the
 * rules would own it today.
 */
export function signalRows(
  spec: StrategySpec,
  result: BacktestResult,
  longTerm: ReadonlySet<string> = new Set(),
): SignalRow[] {
  const end = result.endState;
  if (!end) throw new Error("signalRows needs a forward-mode result (forward: true).");
  if (spec.universe.type !== "symbols") return [];
  const rows: SignalRow[] = [];
  for (const symbol of [...new Set(spec.universe.symbols)].sort()) {
    const lt = longTerm.has(symbol) ? { longTerm: true } : {};
    const order = end.orders.find((o) => o.symbol === symbol);
    const held = end.positions.find((p) => p.symbol === symbol);
    const wait = end.waiting.find((w) => w.symbol === symbol);
    if (order?.side === "sell") {
      const pos = held!;
      rows.push({
        symbol,
        action: "sell",
        headline: "Sell at the next open",
        why: `${capitalize(reasonOnly(order.why))}. The rules bought on ${day(pos.entryDate)} at ${money(pos.entryPrice)}; that trade is ${pos.pnl >= 0 ? "up" : "down"} ${pct(Math.abs(pos.pnlPct))}.`,
        lastDate: pos.lastDate,
        lastClose: pos.lastClose,
        ...lt,
      });
    } else if (order?.side === "buy") {
      rows.push({
        symbol,
        action: "buy",
        headline: "Buy at the next open",
        why: `Every buy condition was true at the ${day(end.asOf)} close: ${reasonOnly(order.why)}.`,
        lastDate: end.asOf,
        ...lt,
      });
    } else if (held) {
      const stop =
        held.stopLevel !== undefined
          ? ` It would sell if a close falls to ${money(held.stopLevel)} (${pct(1 - held.stopLevel / held.lastClose)} below the last close), ${held.stopKind === "trailingStop" ? "a level that rises as the price makes new highs" : "set from the price paid"}.`
          : "";
      rows.push({
        symbol,
        action: "hold",
        headline: "Keep holding",
        why: `The rules bought on ${day(held.entryDate)} at ${money(held.entryPrice)} and are ${held.pnl >= 0 ? "up" : "down"} ${pct(Math.abs(held.pnlPct))}. None of the sell conditions are true.${stop}`,
        lastDate: held.lastDate,
        lastClose: held.lastClose,
        ...(held.stopLevel !== undefined ? { stopLevel: held.stopLevel } : {}),
        ...lt,
      });
    } else {
      let why: string;
      if (!wait || wait.noData)
        why = `No price for ${symbol} on ${day(end.asOf)}, so the rules can't say.`;
      else if (wait.justSold)
        why = "The rules sold it at the last open and don't buy back on the same day.";
      else if (wait.noRoom)
        why = `Every buy condition is true, but the strategy already holds its limit of ${spec.portfolio.maxPositions} positions.`;
      else
        why = `Not a buy: ${wait.blockedBy.length === 1 ? "this condition isn't" : "these conditions aren't"} true yet: ${wait.blockedBy.join("; ")}.`;
      rows.push({
        symbol,
        action: "wait",
        headline: "Stay out",
        why,
        ...(wait?.lastDate ? { lastDate: wait.lastDate } : {}),
        ...(wait?.lastClose !== undefined ? { lastClose: wait.lastClose } : {}),
        ...lt,
      });
    }
  }
  return rows;
}

/** The test-period evidence behind a rule, next to just holding the benchmark. */
export function ruleTrust(result: BacktestResult): RuleTrust {
  const oos = result.metrics.outOfSample;
  const boos = result.benchmark.metrics.outOfSample;
  return {
    level: result.verdict.level,
    headline: result.verdict.headline,
    benchmark: result.benchmark.symbol,
    testStart: result.outOfSampleStart,
    testCagr: oos?.cagr ?? null,
    benchTestCagr: boos?.cagr ?? null,
    testMaxDrawdown: oos?.maxDrawdown ?? null,
    benchTestMaxDrawdown: boos?.maxDrawdown ?? null,
    testTrades: oos?.tradeCount ?? 0,
    totalTrades: result.metrics.full.tradeCount,
  };
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

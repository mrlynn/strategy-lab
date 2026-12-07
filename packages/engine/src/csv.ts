import type { BacktestResult } from "@strategy-lab/shared";
import { adjustBars } from "./adjust";
import type { BacktestInput } from "./backtest";
import { computeIndicators } from "./evaluate";
import { resolveParameters } from "./spec/validate";

function cell(v: unknown): string {
  if (v === undefined || v === null) return "";
  if (typeof v === "number") return Number.isInteger(v) ? String(v) : v.toFixed(6);
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function toCsv(header: string[], rows: unknown[][]): string {
  return [header.join(","), ...rows.map((r) => r.map(cell).join(","))].join("\n") + "\n";
}

/** One row per trade, with every number needed to recompute its profit by hand. */
export function tradesCsv(result: BacktestResult): string {
  return toCsv(
    [
      "symbol",
      "period",
      "status",
      "shares",
      "entry_signal_date",
      "entry_date",
      "entry_open_raw",
      "entry_price_raw",
      "entry_commission",
      "entry_cost",
      "exit_signal_date",
      "exit_date",
      "exit_open_raw",
      "exit_price_raw",
      "exit_commission",
      "exit_reason",
      "stop_level_adj",
      "dividends",
      "pnl",
      "pnl_pct",
      "days_held",
      "entry_why",
      "exit_why",
    ],
    result.trades.map((t) => [
      t.symbol,
      t.period,
      t.open ? "open" : "closed",
      t.shares,
      t.entry.signalDate,
      t.entry.date,
      t.entry.open,
      t.entry.price,
      t.entry.commission,
      t.shares * t.entry.price + t.entry.commission,
      t.exit?.signalDate,
      t.exit?.date,
      t.exit?.open,
      t.exit?.price,
      t.exit?.commission,
      t.exit?.reason,
      t.exit?.stopLevel,
      t.dividends,
      t.pnl,
      t.pnlPct,
      t.barsHeld,
      t.entry.why,
      t.exit?.why,
    ]),
  );
}

/**
 * One row per trading day for one symbol: raw prices, the adjustment factor,
 * adjusted prices, every indicator, and the account. Open it in a spreadsheet
 * and recompute the averages and crossovers yourself.
 */
export function dailyTraceCsv(
  input: BacktestInput,
  result: BacktestResult,
  symbol: string,
): string {
  const bars = (input.bars[symbol] ?? []).filter((b) => b.date <= result.range.end);
  const s = adjustBars(symbol, bars, input.actions);
  const params = resolveParameters(input.spec, input.parameters);
  const ind = computeIndicators(s, input.spec.indicators, params);
  const lines: string[] = [];
  for (const [name, outs] of Object.entries(ind))
    for (const out of Object.keys(outs)) lines.push(out === "value" ? name : `${name}.${out}`);
  const eq = new Map(result.equity.map((e) => [e.date, e]));
  const buys = new Map(
    result.trades.filter((t) => t.symbol === symbol).map((t) => [t.entry.signalDate, t]),
  );
  const sells = new Map(
    result.trades.filter((t) => t.symbol === symbol && t.exit).map((t) => [t.exit!.signalDate, t]),
  );
  const rows = s.dates.map((d, i) => {
    const e = eq.get(d);
    const signal = buys.has(d)
      ? "BUY next open"
      : sells.has(d)
        ? `SELL next open (${sells.get(d)!.exit!.reason})`
        : "";
    return [
      d,
      s.raw.o[i],
      s.raw.h[i],
      s.raw.l[i],
      s.raw.c[i],
      s.raw.v[i],
      s.factor[i],
      s.adj.o[i],
      s.adj.c[i],
      ...Object.values(ind).flatMap((outs) => Object.values(outs).map((series) => series[i])),
      signal,
      e?.positions,
      e?.cash,
      e?.equity,
      e?.benchmark,
      d < result.range.start
        ? "warm-up (before start)"
        : d < result.outOfSampleStart
          ? "inSample"
          : "outOfSample",
    ];
  });
  return toCsv(
    [
      "date",
      "open_raw",
      "high_raw",
      "low_raw",
      "close_raw",
      "volume",
      "adj_factor",
      "open_adj",
      "close_adj",
      ...lines,
      "signal",
      "positions",
      "cash",
      "equity",
      `benchmark_${input.spec.benchmark}`,
      "period",
    ],
    rows,
  );
}

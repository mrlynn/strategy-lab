import { describeStrategy, resolveParameters } from "@strategy-lab/engine";
import {
  CONCEPT_GLOSSARY,
  EXIT_REASON_GLOSSARY,
  METRIC_GLOSSARY,
  type BacktestResult,
  type MetricKey,
  type RunMetrics,
  type StrategySpec,
} from "@strategy-lab/shared";

const pct = (x: number | null | undefined) => (x == null ? "n/a" : `${(x * 100).toFixed(1)}%`);
const fix = (x: number | null | undefined) => (x == null ? "n/a" : x.toFixed(2));
const usd = (x: number) =>
  `${x < 0 ? "-" : ""}$${Math.abs(x).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;

const ROWS: { key: MetricKey; fmt: (m: RunMetrics) => string }[] = [
  { key: "totalReturn", fmt: (m) => pct(m.totalReturn) },
  { key: "cagr", fmt: (m) => pct(m.cagr) },
  { key: "maxDrawdown", fmt: (m) => pct(m.maxDrawdown) },
  { key: "longestDrawdownDays", fmt: (m) => `${m.longestDrawdownDays} days` },
  { key: "sharpe", fmt: (m) => fix(m.sharpe) },
  { key: "sortino", fmt: (m) => fix(m.sortino) },
  { key: "winRate", fmt: (m) => pct(m.winRate) },
  { key: "profitFactor", fmt: (m) => fix(m.profitFactor) },
  { key: "avgWin", fmt: (m) => pct(m.avgWin) },
  { key: "avgLoss", fmt: (m) => pct(m.avgLoss) },
  { key: "exposure", fmt: (m) => pct(m.exposure) },
  { key: "tradeCount", fmt: (m) => String(m.tradeCount) },
];

/** A Markdown report written for someone learning: every number comes with what it means. */
export function formatReport(
  name: string,
  spec: StrategySpec,
  result: BacktestResult,
  parameters?: Record<string, number>,
): string {
  const params = resolveParameters(spec, parameters);
  const m = result.metrics;
  const b = result.benchmark.metrics;
  const sym = result.benchmark.symbol;
  const lines: string[] = [];
  const icon = { good: "✅", caution: "⚠️", warning: "🚩", info: "ℹ️" }[result.verdict.level];

  lines.push(`# ${name}`, "");
  lines.push(`${icon} **${result.verdict.headline}**`, "");
  for (const d of result.verdict.details) lines.push(`- ${d}`);
  lines.push("", "## What the strategy does", "");
  for (const l of describeStrategy(spec, params)) lines.push(`- ${l}`);

  lines.push("", "## How the test was split", "");
  lines.push(
    `- Prices from ${result.range.start} to ${result.range.end}. Starting money ${usd(result.initialCapital)}.`,
    `- First day the indicators had enough history to give a signal: ${result.firstTradableDate ?? "never (the range is shorter than the warm-up)"}. ${CONCEPT_GLOSSARY.warmUp.short}`,
    `- **Training period (in-sample)**: ${result.range.start} to the day before ${result.outOfSampleStart}. ${CONCEPT_GLOSSARY.inSample.short}`,
    `- **Test period (out-of-sample)**: ${result.outOfSampleStart} to ${result.range.end}. ${CONCEPT_GLOSSARY.outOfSample.short}`,
    `- **Benchmark**: ${CONCEPT_GLOSSARY.benchmark.short.replace("SPY", sym)}`,
  );

  lines.push("", "## Results", "");
  lines.push(
    `| Measure | Training | Test | Whole run | Just holding ${sym} (whole run) | What it means |`,
  );
  lines.push("|---|---|---|---|---|---|");
  for (const r of ROWS) {
    const g = METRIC_GLOSSARY[r.key];
    const cell = (x: RunMetrics | null) => (x ? r.fmt(x) : "n/a");
    const benchCell = [
      "winRate",
      "profitFactor",
      "avgWin",
      "avgLoss",
      "tradeCount",
      "exposure",
    ].includes(r.key)
      ? "–"
      : cell(b.full);
    lines.push(
      `| ${g.term} | ${cell(m.inSample)} | ${cell(m.outOfSample)} | ${cell(m.full)} | ${benchCell} | ${g.short}${"goodBad" in g ? ` ${g.goodBad}` : ""} |`,
    );
  }

  lines.push("", `## Trades (${result.trades.length})`, "");
  lines.push(
    "Prices are what you'd actually have paid or received, after slippage. Signals are decided after the close and filled at the next open.",
    "",
  );
  lines.push("| # | Symbol | Period | Bought | Price | Sold | Price | Why it sold | Profit |");
  lines.push("|---|---|---|---|---|---|---|---|---|");
  result.trades.forEach((t, i) => {
    const reason = t.exit ? EXIT_REASON_GLOSSARY[t.exit.reason].term : "Still open";
    lines.push(
      `| ${i + 1} | ${t.symbol} | ${t.period === "inSample" ? "training" : "test"} | ${t.entry.date} | ${t.entry.price.toFixed(2)} | ${t.exit?.date ?? "–"} | ${t.exit?.price.toFixed(2) ?? "–"} | ${reason} | ${usd(t.pnl)} (${pct(t.pnlPct)}) |`,
    );
  });
  const reasons = new Set(result.trades.map((t) => t.exit?.reason ?? "endOfData"));
  if (reasons.size) {
    lines.push("", "Exit reasons:", "");
    for (const r of reasons)
      lines.push(`- **${EXIT_REASON_GLOSSARY[r].term}**: ${EXIT_REASON_GLOSSARY[r].long}`);
  }

  const notable = result.notes.filter((n) => n.kind !== "dividend");
  const dividends = result.notes.filter((n) => n.kind === "dividend");
  if (notable.length || dividends.length) {
    lines.push("", "## Things worth knowing about this run", "");
    if (dividends.length)
      lines.push(`- ${dividends.length} dividend payments were added to cash while holding.`);
    for (const n of notable.slice(0, 30)) lines.push(`- ${n.date}: ${n.message}`);
    if (notable.length > 30) lines.push(`- …and ${notable.length - 30} more.`);
  }

  lines.push(
    "",
    "## Costs included",
    "",
    `- ${CONCEPT_GLOSSARY.slippage.long}`,
    `- ${CONCEPT_GLOSSARY.commission.long}`,
    `- ${CONCEPT_GLOSSARY.adjustedPrice.long}`,
  );
  lines.push(
    "",
    `_Engine ${result.engineVersion}. Same rules and same data snapshot always give the same trades._`,
    "",
  );
  return lines.join("\n");
}

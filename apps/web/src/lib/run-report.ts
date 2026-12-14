import "server-only";
import type { BacktestRunDoc, StrategyDoc, StrategyVersionDoc } from "@strategy-lab/db";
import { day, pct, signedPct } from "./format";
import { describeCosts, fingerprint, labChecks, runLabel, sealed } from "./lab-report";
import { sparkPaths } from "./result-card";
import type { ResultCardData } from "@/components/run/ResultCardArt";

/**
 * Everything the lab report and the shareable image print about one run, built
 * in one place so the page and the picture can never disagree.
 */
export function runReport(
  run: BacktestRunDoc,
  number: number,
  strategy: StrategyDoc | null,
  version: StrategyVersionDoc | null,
) {
  const label = runLabel(number);
  const checks = labChecks({
    status: run.status,
    engineVersion: run.engineVersion,
    execution: version?.spec.execution,
    costs: version?.spec.costs,
    range: run.range,
    outOfSampleStart: run.split.outOfSampleStart,
  });
  const isSealed = sealed(checks);
  const title = strategy?.name ?? "Deleted strategy";
  const bench = run.benchmark?.symbol ?? "SPY";
  const costs = describeCosts(version?.spec.costs);
  const filed = (run.finishedAt ?? run.createdAt).toISOString();
  return {
    label,
    checks,
    sealed: isSealed,
    title,
    bench,
    costs,
    signedBy: `Strategy Lab engine ${run.engineVersion}`,
    signedOn: `${day(filed)} · ${filed.slice(11, 16)} UTC`,
    fields: [
      { label: "Specimen", value: `${title} · v${run.strategyVersion}` },
      { label: "Period", value: `${day(run.range.start)} → ${day(run.range.end)}` },
      {
        label: "Test period from",
        value: day(run.split.outOfSampleStart),
        hint: "Everything from this day on was kept aside while the rules were set up, then used to check them.",
      },
      {
        label: "Data as of",
        value: day(run.snapshotAsOf),
        hint: "Only prices stored by this day were used, so rerunning gives the same trades.",
      },
      {
        label: "Rules fingerprint",
        value: fingerprint(run.contentHash),
        hint: "A short code computed from the exact rules. Same rules, same fingerprint.",
      },
      { label: "Benchmark", value: `Holding ${bench}` },
    ],
  };
}

export function resultCardData(
  run: BacktestRunDoc,
  report: ReturnType<typeof runReport>,
  dark: boolean,
): ResultCardData {
  const full = run.metrics?.full;
  const bFull = run.benchmark?.metrics.full;
  const oos = run.metrics?.outOfSample;
  const bOos = run.benchmark?.metrics.outOfSample;
  const tone = (x: number | null | undefined) =>
    x == null ? null : x > 0 ? "gain" : x < 0 ? "loss" : null;
  const figures: ResultCardData["figures"] = [
    {
      label: "Whole run",
      value: signedPct(full?.totalReturn),
      vs: `${report.bench} ${signedPct(bFull?.totalReturn)}`,
      tone: tone(full?.totalReturn),
    },
  ];
  if (oos) {
    figures.push({
      label: "Test period",
      value: signedPct(oos.totalReturn),
      vs: `${report.bench} ${signedPct(bOos?.totalReturn)}`,
      tone: tone(oos.totalReturn),
    });
  }
  figures.push({
    label: "Worst drop",
    value: pct(full?.maxDrawdown),
    vs: `${report.bench} ${pct(bFull?.maxDrawdown)}`,
  });
  const footer = [
    "Next-day-open fills",
    report.costs ?? "no costs set",
    `rules ${fingerprint(run.contentHash)}`,
  ].join(" · ");
  return {
    dark,
    runLabel: report.label,
    title: report.title,
    subtitle: `v${run.strategyVersion} · ${day(run.range.start)} to ${day(run.range.end)} · ${full?.tradeCount ?? 0} trades`,
    figures,
    spark: sparkPaths(run.equity ?? [], 640, 150, run.split.outOfSampleStart),
    benchmark: report.bench,
    sealed: report.sealed,
    footer,
  };
}

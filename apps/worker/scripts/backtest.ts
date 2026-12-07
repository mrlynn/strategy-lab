/**
 * Run a backtest from the command line and write a plain-English report plus
 * CSV files you can check in a spreadsheet.
 *
 *   npm run backtest                                   # the 20/50-day SMA example on SPY
 *   npm run backtest -- golden-cross
 *   npm run backtest -- path/to/strategy.json --start 2017-01-01 --end 2026-11-30
 *   npm run backtest -- sma-cross --param fast=10 --param slow=40 --oos 2023-01-01
 *
 * The strategy is saved as a version (same rules = same version) and the run
 * is stored in MongoDB, exactly as a job from the web app would.
 * Output goes to ./out/<name>/: report.md, trades.csv, daily-<SYMBOL>.csv.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { closeMongo, ensureCollections, getDb, saveStrategyVersion } from "@strategy-lab/db";
import { loadRootEnv } from "@strategy-lab/db/load-env";
import { EXAMPLES, dailyTraceCsv, tradesCsv, validateStrategy } from "@strategy-lab/engine";
import type { StrategySpec } from "@strategy-lab/shared";
import { formatReport } from "../src/report";
import { runStoredBacktest } from "../src/services";

loadRootEnv();
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    start: { type: "string", default: "2016-01-01" },
    end: { type: "string" },
    oos: { type: "string" },
    snapshot: { type: "string" },
    param: { type: "string", multiple: true },
    out: { type: "string", default: "out" },
  },
});

// npm workspaces run this from apps/worker; resolve paths from where you typed the command.
const here = process.env.INIT_CWD ?? process.cwd();
const which = positionals[0] ?? "sma-cross";
let name: string;
let spec: StrategySpec;
if (which in EXAMPLES) {
  const ex = EXAMPLES[which as keyof typeof EXAMPLES];
  name = ex.name;
  spec = ex.spec;
} else {
  const raw = JSON.parse(readFileSync(resolve(here, which), "utf8")) as StrategySpec & {
    name?: string;
  };
  name = raw.name ?? basename(which, ".json");
  const rest: Record<string, unknown> = { ...raw };
  delete rest.name;
  delete rest.description;
  spec = rest as unknown as StrategySpec;
}

const check = validateStrategy(spec);
for (const w of check.warnings) console.warn(`Warning at ${w.path}: ${w.message}`);
if (!check.ok) {
  console.error("The strategy has problems:");
  for (const e of check.errors) console.error(`  - ${e.path || "(top)"}: ${e.message}`);
  process.exit(1);
}

const parameters: Record<string, number> = {};
for (const p of values.param ?? []) {
  const [k, v] = p.split("=");
  if (!k || v === undefined || Number.isNaN(Number(v)))
    throw new Error(`--param needs name=number, got "${p}"`);
  parameters[k] = Number(v);
}

const db = getDb();
try {
  await ensureCollections(db);
  const saved = await saveStrategyVersion(db, { name, spec });
  console.log(`Strategy "${name}" version ${saved.version}${saved.created ? " (new)" : ""}.`);
  const { result, input, runId } = await runStoredBacktest(db, {
    strategyVersionId: saved.versionId.toHexString(),
    range: { start: values.start!, end: values.end ?? new Date().toISOString().slice(0, 10) },
    ...(values.oos ? { outOfSampleStart: values.oos } : {}),
    ...(values.snapshot ? { snapshotAsOf: values.snapshot } : {}),
    ...(Object.keys(parameters).length ? { parameters } : {}),
  });

  const dir = join(
    resolve(here, values.out!),
    which in EXAMPLES ? which : basename(which, ".json"),
  );
  mkdirSync(dir, { recursive: true });
  const report = formatReport(name, spec, result, parameters);
  writeFileSync(join(dir, "report.md"), report);
  writeFileSync(join(dir, "trades.csv"), tradesCsv(result));
  const traced = spec.universe.type === "symbols" ? spec.universe.symbols.slice(0, 3) : [];
  for (const sym of traced)
    writeFileSync(join(dir, `daily-${sym}.csv`), dailyTraceCsv(input, result, sym));

  console.log(`\n${result.verdict.headline}\n`);
  for (const d of result.verdict.details) console.log(`  ${d}`);
  console.log(`\nSaved run ${runId.toHexString()}. Report and spreadsheets in ${dir}/`);
} finally {
  await closeMongo();
}

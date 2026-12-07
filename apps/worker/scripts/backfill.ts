/**
 * Download daily bars, splits and dividends from Alpaca into MongoDB.
 *
 *   npm run data:backfill                     # the default ETF universe, from 2016
 *   npm run data:backfill -- SPY QQQ          # just these
 *   npm run data:backfill -- --from 2020-01-01
 *
 * Safe to rerun: bars already stored are skipped.
 */
import { parseArgs } from "node:util";
import { closeMongo, ensureCollections, getDb } from "@strategy-lab/db";
import { loadRootEnv } from "@strategy-lab/db/load-env";
import { getWorkerEnv } from "../src/env";
import { refreshUniverse } from "../src/services";

loadRootEnv();
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { from: { type: "string" }, to: { type: "string" } },
});
const env = getWorkerEnv();
const db = getDb();
try {
  await ensureCollections(db);
  const to = values.to ?? new Date().toISOString().slice(0, 10);
  const symbols = positionals.length ? positionals.map((s) => s.toUpperCase()) : env.universe;
  console.log(`Downloading ${symbols.join(", ")} from ${values.from ?? env.dataStart} to ${to}…`);
  const report = await refreshUniverse(db, env, {
    symbols,
    from: values.from ?? env.dataStart,
    to,
    onProgress: (_p, m) => console.log(`  ${m}`),
  });
  console.log("");
  for (const s of report.symbols)
    console.log(
      `  ${s.symbol.padEnd(5)} ${String(s.fetched).padStart(5)} bars (${s.first ?? "-"} to ${s.last ?? "-"}), ${s.inserted} new`,
    );
  console.log(
    `\nStored ${report.barsInserted} new bars and ${report.actionsInserted} new splits/dividends.`,
  );
  if (report.warnings.length) {
    console.log(`\n${report.warnings.length} data warnings (worth a look, not necessarily wrong):`);
    for (const w of report.warnings.slice(0, 40)) console.log(`  - ${w}`);
  }
} finally {
  await closeMongo();
}

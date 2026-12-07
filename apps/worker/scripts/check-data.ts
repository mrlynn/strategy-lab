/**
 * Cross-check stored data against a second opinion:
 *  1. Alpaca's own adjusted bars (always, free): catches missing splits/dividends.
 *  2. Tiingo (if TIINGO_API_TOKEN is set): an independent source, raw and adjusted.
 *
 *   npm run data:check                 # SPY, QQQ, IWM
 *   npm run data:check -- XLK XLE
 */
import { parseArgs } from "node:util";
import { closeMongo, getDb, loadBars, loadCorporateActions } from "@strategy-lab/db";
import { loadRootEnv } from "@strategy-lab/db/load-env";
import { AlpacaClient } from "../src/data/alpaca";
import { compareAdjusted, compareRaw } from "../src/data/crosscheck";
import { safeEnd } from "../src/data/ingest";
import { TiingoClient } from "../src/data/tiingo";
import { NO_ALPACA_KEYS, getWorkerEnv } from "../src/env";

loadRootEnv();
const { positionals } = parseArgs({ allowPositionals: true, options: {} });
const env = getWorkerEnv();
if (!env.alpaca) throw new Error(NO_ALPACA_KEYS);
const symbols = positionals.length
  ? positionals.map((s) => s.toUpperCase())
  : ["SPY", "QQQ", "IWM"];
const db = getDb();
const now = new Date();
const today = now.toISOString().slice(0, 10);
let problems = 0;
try {
  const bars = await loadBars(db, symbols, { to: today }, now);
  const actions = await loadCorporateActions(db, symbols, now);
  const alpaca = new AlpacaClient(env.alpaca);
  const tiingo = env.tiingoToken ? new TiingoClient(env.tiingoToken) : undefined;
  for (const sym of symbols) {
    const mine = bars[sym] ?? [];
    if (!mine.length) {
      console.log(`${sym}: nothing stored. Run npm run data:backfill -- ${sym}`);
      problems++;
      continue;
    }
    const from = mine[0]!.date;
    const to = mine.at(-1)!.date;
    console.log(
      `\n${sym}: ${mine.length} bars, ${from} to ${to}, ${actions.filter((a) => a.symbol === sym).length} splits/dividends on record`,
    );

    const alpacaAdj = (await alpaca.dailyBars([sym], from, safeEnd(to, now), "all"))[sym] ?? [];
    const a = compareAdjusted(
      sym,
      { bars: mine, actions },
      alpacaAdj.map((b) => ({ date: b.date, adjClose: b.c })),
      "alpaca adjusted",
    );
    console.log(
      `  vs Alpaca adjusted: ${a.comparedDays} days, largest gap ${a.maxDiffPct.toFixed(3)}% on ${a.maxDiffDate ?? "-"}, ${a.badDays.length} days over 0.5%`,
    );
    if (a.badDays.length) problems++;

    if (tiingo) {
      const t = await tiingo.dailyPrices(sym, from, to);
      const raw = compareRaw(sym, mine, t);
      const adj = compareAdjusted(sym, { bars: mine, actions }, t, "tiingo");
      console.log(
        `  vs Tiingo raw closes: ${raw.comparedDays} days, ${raw.mismatches.length} differ by more than 0.2%`,
      );
      for (const m of raw.mismatches.slice(0, 5))
        console.log(`    ${m.date}: ours ${m.ours}, Tiingo ${m.theirs}`);
      console.log(
        `  vs Tiingo adjusted: largest gap ${adj.maxDiffPct.toFixed(3)}% on ${adj.maxDiffDate ?? "-"}, ${adj.badDays.length} days over 0.5%`,
      );
      if (raw.mismatches.length || adj.badDays.length) problems++;
    }
  }
  if (!tiingo)
    console.log("\n(Set TIINGO_API_TOKEN to also compare against Tiingo, an independent source.)");
  console.log(
    problems
      ? `\n${problems} check(s) need a look. A steadily growing adjusted gap usually means a missing dividend.`
      : "\nAll checks passed.",
  );
} finally {
  await closeMongo();
}

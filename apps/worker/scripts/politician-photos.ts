/**
 * Downloads official photos of the members of Congress in your trade data and
 * stores them in MongoDB, so the app shows them without reaching other sites.
 * The nightly politicians refresh does this too; run this to get them now.
 *
 *   npm run data:photos              # new and stale photos only
 *   npm run data:photos -- --force   # download every photo again
 */
import { parseArgs } from "node:util";
import { closeMongo, ensureCollections, getDb } from "@strategy-lab/db";
import { loadRootEnv } from "@strategy-lab/db/load-env";
import { getWorkerEnv } from "../src/env";
import { updateMembers } from "../src/politicians/refresh";

loadRootEnv();
const { values } = parseArgs({ options: { force: { type: "boolean", default: false } } });
const env = getWorkerEnv();
const db = getDb();
try {
  await ensureCollections(db);
  console.log("Matching people to the members of Congress and fetching their photos…");
  const r = await updateMembers(db, {
    force: values.force,
    pauseMs: 50,
    ...(env.congressGovKey ? { congressGovKey: env.congressGovKey } : {}),
    onProgress: (done, total, name) => {
      if (done % 25 === 0) console.log(`  ${done}/${total}  ${name}`);
    },
  });
  const p = r.photos;
  console.log(
    `\nMatched ${r.matched} people (${r.former} former members).` +
      `\nPhotos: ${p.stored} downloaded${p.fromCongressGov ? ` (${p.fromCongressGov} from Congress.gov)` : ""}, ` +
      `${p.missing} with no photo (initials shown), ${p.failed} failed, ` +
      `${r.matched - p.checked} already up to date.`,
  );
  if (!env.congressGovKey && p.missing)
    console.log(
      "Tip: a free CONGRESS_GOV_API_KEY in .env.local lets the worker try Congress.gov for the missing ones.",
    );
} finally {
  await closeMongo();
}

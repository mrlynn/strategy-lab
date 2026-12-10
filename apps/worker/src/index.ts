import { closeMongo, ensureCollections, getDb } from "@strategy-lab/db";
import { loadRootEnv } from "@strategy-lab/db/load-env";
import { getWorkerEnv } from "./env";
import { LiveWatcher } from "./live/watch";
import { Runner } from "./runner";

loadRootEnv();

const env = getWorkerEnv();
const db = getDb();
await ensureCollections(db);

const runner = new Runner({ db, workerId: env.workerId, pollMs: env.pollMs });
// Live alerts, the daily loss limit and rule heads-ups while the market is open.
const live = env.alpaca ? new LiveWatcher(db, env.alpaca) : null;
live?.start();

for (const sig of ["SIGINT", "SIGTERM"] as const) {
  process.once(sig, () => {
    console.log(`[worker] ${sig} received, finishing up`);
    live?.stop();
    runner.stop();
  });
}

try {
  await runner.run();
} finally {
  await closeMongo();
}

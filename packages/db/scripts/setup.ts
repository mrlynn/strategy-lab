import { closeMongo, ensureCollections, getDb } from "../src/index";
import { loadRootEnv } from "../src/load-env";

loadRootEnv();

try {
  const db = getDb();
  const report = await ensureCollections(db);
  console.log(`Database: ${db.databaseName}`);
  console.log(`Created:  ${report.created.join(", ") || "(none)"}`);
  console.log(`Existing: ${report.existing.join(", ") || "(none)"}`);
  console.log("Indexes are in place.");
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await closeMongo();
}

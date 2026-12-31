// CI check for the desktop app on macOS, Windows and Linux: launch the
// packaged app against a throwaway MongoDB and make sure it starts the web
// server and the worker, then quits cleanly.
//
//   npm run app:build
//   node scripts/ci/desktop-smoke.mjs
//
// With --installed, it launches the copy npm run app:install put on this
// computer instead, with the real .env.local and MongoDB (after setup-smoke.mjs).
//
// On Linux, run it under xvfb-run (there's no screen on a CI machine).

import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { MongoMemoryServer } from "mongodb-memory-server";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const name = "Strategy Lab";
const { platform, arch } = process;
const installed = process.argv.includes("--installed");
const dist = join(
  repo,
  "apps",
  "desktop",
  "dist",
  `${platform === "linux" ? "strategy-lab" : name}-${platform}-${arch}`,
);
const installedExe = {
  darwin: `/Applications/${name}.app/Contents/MacOS/${name}`,
  win32: join(process.env.LOCALAPPDATA ?? "", "Programs", name, `${name}.exe`),
  linux: join(
    process.env.XDG_DATA_HOME || join(homedir(), ".local", "share"),
    "strategy-lab",
    "strategy-lab",
  ),
}[platform];
const builtExe =
  platform === "darwin"
    ? join(dist, `${name}.app`, "Contents", "MacOS", name)
    : platform === "win32"
      ? join(dist, `${name}.exe`)
      : join(dist, "strategy-lab");
const exe = installed ? installedExe : builtExe;
const smokeDir = mkdtempSync(join(tmpdir(), "strategy-lab-smoke-"));
const logDir = join(smokeDir, "logs");

if (!existsSync(exe)) {
  console.error(`No app at ${exe}. Run npm run ${installed ? "app:install" : "app:build"} first.`);
  process.exit(1);
}

const mongo = installed ? null : await MongoMemoryServer.create();
console.log(`MongoDB for the test: ${mongo ? mongo.getUri() : "the one in .env.local"}`);

const env = {
  ...process.env,
  STRATEGY_LAB_SMOKE: "1",
  STRATEGY_LAB_SMOKE_DIR: smokeDir,
  ...(mongo && {
    MONGODB_URI: mongo.getUri(),
    MONGODB_DB: "strategy_lab_smoke",
    AUTH_SECRET: "smoke-test-secret-smoke-test-secret-0123456789",
    AUTH_GITHUB_ID: "smoke",
    AUTH_GITHUB_SECRET: "smoke",
    ALLOWED_GITHUB_LOGIN: "octocat",
  }),
};

const started = Date.now();
const code = await new Promise((resolveExit) => {
  const child = spawn(exe, [], { env, stdio: "inherit" });
  const timer = setTimeout(() => {
    console.error("The app didn't finish within 5 minutes.");
    child.kill("SIGKILL");
  }, 5 * 60_000);
  child.on("error", (err) => {
    console.error(err);
    resolveExit(1);
  });
  child.on("exit", (c) => {
    clearTimeout(timer);
    resolveExit(c ?? 1);
  });
});
await mongo?.stop();

for (const file of ["app.log", "web.log", "worker.log", "build.log"]) {
  const p = join(logDir, file);
  if (!existsSync(p)) continue;
  const lines = readFileSync(p, "utf8").trimEnd().split(/\r?\n/);
  console.log(`\n----- ${file} (last 40 lines) -----\n${lines.slice(-40).join("\n")}`);
}
const app = existsSync(join(logDir, "app.log"))
  ? readFileSync(join(logDir, "app.log"), "utf8")
  : "";
const passed = code === 0 && app.includes("smoke test passed");
console.log(
  `\n${passed ? "PASSED" : "FAILED"}: exit code ${code} after ${Math.round((Date.now() - started) / 1000)} s`,
);
process.exit(passed ? 0 : 1);

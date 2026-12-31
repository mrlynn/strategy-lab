// CI check for first-time setup on Windows and Linux: run the bootstrap script
// and the setup wizard the way a new user would, typing the answers, on a
// machine where nothing is installed for Strategy Lab yet. It really installs
// the libraries, MongoDB, Ollama and the desktop app, so don't run it on your
// own computer. Then it runs the doctor and starts `npm run dev`.
//
//   node scripts/ci/setup-smoke.mjs

import { execFileSync, spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const isWindows = process.platform === "win32";

if (!process.env.CI) {
  console.error("This installs MongoDB, Ollama and the app for real, so it only runs in CI.");
  process.exit(1);
}
if (existsSync(join(repo, ".env.local"))) {
  console.error("There's already an .env.local here, so this isn't a first-time setup.");
  process.exit(1);
}

// The first match answers the prompt; Enter (the default) for anything else.
const ANSWERS = [
  [/^\s*Password \(at least/, "smoke-test-password"],
  [/^\s*Type it again/, "smoke-test-password"],
  [/^\s*Try again\?/, "n"], // no Alpaca keys here
  [/^\s*Download .* now\?/, "n"], // an AI model is several GB
  [/^\s*Build and install the desktop app/, "y"],
  [/\[Y\] Yes/, "Y"], // winget's own agreement question
];
const PROMPT = /(\[Y\/n\]|\[y\/N\]|:) $/;

/** Run the wizard, answering each prompt once the output goes quiet on it. */
function runWizard() {
  const [cmd, args] = isWindows
    ? ["powershell", ["-ExecutionPolicy", "Bypass", "-File", "scripts\\bootstrap.ps1"]]
    : ["bash", ["scripts/bootstrap.sh"]];
  return new Promise((done) => {
    const child = spawn(cmd, args, {
      cwd: repo,
      env: { ...process.env, STRATEGY_LAB_SETUP_PIPED: "1", NO_COLOR: "1" },
      stdio: ["pipe", "pipe", "inherit"],
    });
    let line = "";
    let answered = 0;
    let timer;
    const answer = () => {
      if (!PROMPT.test(line)) return;
      const reply = ANSWERS.find(([re]) => re.test(line))?.[1] ?? "";
      process.stdout.write(`«${reply || "Enter"}»\n`);
      line = "";
      if (++answered > 100) {
        console.error("The wizard keeps asking; stopping.");
        child.kill();
        return;
      }
      child.stdin.write(`${reply}\n`);
    };
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (text) => {
      process.stdout.write(text);
      line = (line + text).split(/\r?\n|\r/).at(-1);
      clearTimeout(timer);
      timer = setTimeout(answer, 400);
    });
    child.on("error", (err) => {
      console.error(err);
      done(1);
    });
    child.on("exit", (code) => {
      clearTimeout(timer);
      done(code ?? 1);
    });
  });
}

const failures = [];
const check = (what, ok) => {
  console.log(`${ok ? "✓" : "✗"} ${what}`);
  if (!ok) failures.push(what);
};

const code = await runWizard();
console.log("\n===== After the wizard =====");
check(`the wizard finished (exit ${code})`, code === 0);
const env = existsSync(join(repo, ".env.local"))
  ? readFileSync(join(repo, ".env.local"), "utf8")
  : "";
check(
  ".env.local has a database, a secret and a password",
  [
    /^MONGODB_URI=mongodb:\/\/localhost:27017$/m,
    /^AUTH_SECRET=.{32,}$/m,
    /^APP_PASSWORD_HASH=.+$/m,
  ].every((re) => re.test(env)),
);

const doctor = spawnSync(process.execPath, ["scripts/setup/index.mjs", "--check"], {
  cwd: repo,
  encoding: "utf8",
  env: { ...process.env, NO_COLOR: "1" },
});
console.log(doctor.stdout, doctor.stderr);
check("the doctor finds MongoDB", /✓ MongoDB: /.test(doctor.stdout));
check("the doctor finds the sign-in", /✓ Sign-in: /.test(doctor.stdout));
check("Ollama is installed and answering", /Ollama: running/.test(doctor.stdout));
const bad = doctor.stdout.split("\n").filter((l) => l.includes("✗"));
check("only the Alpaca keys are missing", bad.length === 1 && bad[0].includes("Alpaca"));

// The documented way to start it.
console.log("\n===== npm run dev =====");
const dev = spawn("npm", ["run", "dev"], {
  cwd: repo,
  shell: isWindows,
  detached: !isWindows,
  stdio: ["ignore", "pipe", "pipe"],
});
let devOutput = "";
for (const stream of [dev.stdout, dev.stderr]) {
  stream.setEncoding("utf8");
  stream.on("data", (text) => {
    process.stdout.write(text);
    devOutput += text;
  });
}
let page = 0;
for (let i = 0; i < 90 && page !== 200; i++) {
  await new Promise((r) => setTimeout(r, 1000));
  page = await fetch("http://localhost:3000/sign-in", { signal: AbortSignal.timeout(60_000) })
    .then((r) => r.status)
    .catch(() => 0);
}
check(`the sign-in page opens at http://localhost:3000 (HTTP ${page})`, page === 200);
for (let i = 0; i < 15 && !/\[worker .*started/.test(devOutput); i++)
  await new Promise((r) => setTimeout(r, 1000));
check("the worker started", /\[worker .*started/.test(devOutput));
try {
  if (isWindows)
    execFileSync("taskkill", ["/pid", String(dev.pid), "/T", "/F"], { stdio: "ignore" });
  else process.kill(-dev.pid, "SIGTERM");
} catch {
  // already stopped
}

console.log(failures.length ? `\nFAILED:\n- ${failures.join("\n- ")}` : "\nPASSED");
process.exit(failures.length ? 1 : 0);

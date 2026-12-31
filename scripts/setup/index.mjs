#!/usr/bin/env node
// Strategy Lab setup wizard.
//
//   npm run setup            walk through everything, step by step (safe to rerun)
//   npm run setup -- --check check what's already set up, change nothing (also: npm run doctor)
//   npm run password         set or change the sign-in user name and password only
//
// Plain Node with no dependencies, so it runs before `npm install`. It never
// prints a secret in full, writes them only to .env.local (git-ignored, mode
// 600), keeps a backup of the old file, and asks before installing anything.

import { randomBytes } from "node:crypto";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { totalmem, userInfo } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  checkAlpaca,
  checkAnthropic,
  checkCongressGov,
  checkEmail,
  checkFinnhub,
  checkGitHubLogin,
  checkGitHubOAuth,
  checkGoogleOAuth,
  checkMongo,
  checkOllama,
  checkTiingo,
  mongoHostPort,
  nodeMajor,
  portOpen,
  suggestedModel,
} from "./checks.mjs";
import { mask, mergeEnv, parseEnv } from "./envfile.mjs";
import { hashPassword, parsePasswordHash } from "./password.mjs";
import {
  ask,
  bad,
  c,
  capture,
  choose,
  closePrompts,
  confirm,
  has,
  heading,
  info,
  isWindows,
  offerPage,
  ok,
  report,
  run,
  say,
  warn,
} from "./ui.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const ENV_FILE = join(ROOT, ".env.local");
const EXAMPLE_FILE = join(ROOT, ".env.example");
const LOCAL_MONGO = "mongodb://localhost:27017";
const isMac = process.platform === "darwin";
const isLinux = process.platform === "linux";
const args = process.argv.slice(2);
const TOTAL = 9;

// ── .env.local state ──────────────────────────────────────────────────────────

const env = existsSync(ENV_FILE) ? parseEnv(readFileSync(ENV_FILE, "utf8")) : {};
const pending = {};
// Back up the file only if it existed before this run, and only once.
let backedUp = !existsSync(ENV_FILE);

const get = (k) => (k in pending ? pending[k] : env[k]) || "";
const set = (k, v) => {
  if ((env[k] ?? "") !== (v ?? "")) pending[k] = v ?? "";
};

/** Write pending changes to .env.local, backing up the previous file once. */
function save() {
  if (!Object.keys(pending).length) return;
  const exists = existsSync(ENV_FILE);
  if (exists && !backedUp) {
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    copyFileSync(ENV_FILE, `${ENV_FILE}.backup-${stamp}`);
    chmodSync(`${ENV_FILE}.backup-${stamp}`, 0o600);
    info(`Saved a copy of the old settings as .env.local.backup-${stamp}`);
    backedUp = true;
  }
  const base = exists ? readFileSync(ENV_FILE, "utf8") : readFileSync(EXAMPLE_FILE, "utf8");
  writeFileSync(ENV_FILE, mergeEnv(base, pending), { mode: 0o600 });
  chmodSync(ENV_FILE, 0o600);
  Object.assign(env, pending);
  for (const k of Object.keys(pending)) delete pending[k];
  ok("Saved to .env.local");
}

// ── helpers ───────────────────────────────────────────────────────────────────

const require = createRequire(join(ROOT, "packages", "db", "package.json"));
const loadDriver = async () => require("mongodb");
const packagesInstalled = () => existsSync(join(ROOT, "node_modules", ".package-lock.json"));

function packagesOutOfDate() {
  if (!packagesInstalled()) return true;
  const lock = join(ROOT, "package-lock.json");
  return (
    statSync(lock).mtimeMs > statSync(join(ROOT, "node_modules", ".package-lock.json")).mtimeMs
  );
}

/**
 * Ask for a key, test it live, and loop until it passes, is skipped, or the
 * person chooses to keep it anyway. Returns the value kept ("" if skipped).
 */
async function askKey({ key, label, secret = true, test, hint, optional = false }) {
  for (;;) {
    const current = get(key);
    const value = await ask(label, { current, secret, hint });
    if (!value) {
      if (optional) {
        info("Skipped. You can add it later by running npm run setup again.");
        return "";
      }
      if (!(await confirm("This one is needed. Try again?", true))) return "";
      continue;
    }
    process.stdout.write(c.dim("  checking…"));
    const result = await test(value);
    process.stdout.write(process.stdout.isTTY ? "\r\x1b[2K" : "\n");
    report(label, result);
    if (result.ok === true) {
      set(key, value);
      return value;
    }
    if (result.ok === null && (await confirm("Couldn't test it. Keep it anyway?", true))) {
      set(key, value);
      return value;
    }
    if (result.ok === false && !(await confirm("Try a different value?", true))) {
      if (await confirm("Keep this value anyway?", false)) {
        set(key, value);
        return value;
      }
      return current;
    }
  }
}

/** Ask whether to set up an optional extra; true if already set or wanted. */
async function wantOptional(key, what) {
  if (get(key)) {
    ok(`${what} is already set (${mask(get(key))}).`);
    return confirm("Check or change it?", false);
  }
  return confirm(`Set up ${what}?`, false);
}

// ── steps ─────────────────────────────────────────────────────────────────────

async function stepTools() {
  heading(1, TOTAL, "Tools on this computer");
  const major = nodeMajor();
  if (major >= 22) ok(`Node.js ${process.version}`);
  else {
    bad(`Node.js ${process.version} is too old; Strategy Lab needs version 22 or newer.`);
    info(
      isMac
        ? "Install it with: brew install node@22   (or: nvm install 22)"
        : isWindows
          ? "Install it with: winget install OpenJS.NodeJS.LTS   (or from https://nodejs.org)"
          : "Install Node 22 with nvm (https://github.com/nvm-sh/nvm) or from https://nodejs.org.",
    );
    info(
      isWindows
        ? "Or run scripts\\bootstrap.ps1 in PowerShell, which installs it for you."
        : "Or run ./scripts/bootstrap.sh, which installs it for you.",
    );
    process.exit(1);
  }
  if (has("git")) ok(`git ${capture("git", ["--version"]).replace("git version ", "")}`);
  else warn("git isn't installed. You only need it to download updates (git pull).");
  if (isMac) {
    if (has("brew")) ok("Homebrew (used to install MongoDB and Ollama if you want)");
    else
      warn(
        "Homebrew isn't installed. Without it, the wizard shows install links instead of installing for you. https://brew.sh",
      );
  }
  if (isWindows) {
    if (has("winget")) ok("winget (used to install MongoDB and Ollama if you want)");
    else
      warn(
        "winget isn't available. Without it, the wizard shows install links instead. Get it as App Installer from the Microsoft Store.",
      );
  }
  if (isLinux && has("docker")) ok("Docker (can run MongoDB for you if it isn't installed)");
  const gb = Math.round(totalmem() / 1024 ** 3);
  ok(`${gb} GB of memory`);
}

async function stepPackages() {
  heading(2, TOTAL, "Install the code libraries (npm install)");
  if (!packagesOutOfDate()) {
    ok("Packages are installed and up to date.");
    return;
  }
  info(
    packagesInstalled()
      ? "The package list changed since the last install."
      : "Nothing is installed yet. This downloads about 1 GB and takes a few minutes.",
  );
  if (!(await confirm("Run npm install now?", true))) {
    warn("Skipped. Later steps that need the packages will say so.");
    return;
  }
  const code = await run("npm", ["install"], { cwd: ROOT });
  if (code === 0) ok("Packages installed.");
  else bad("npm install failed. See the messages above, and docs/setup/troubleshooting.md.");
}

/** Wait up to `seconds` for MongoDB to answer on localhost:27017. */
async function waitForMongo(seconds = 15) {
  for (let i = 0; i < seconds; i++) {
    if (await portOpen("localhost", 27017)) return true;
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}

async function startLocalMongo() {
  if (isMac && has("brew")) return startMongoWithBrew();
  if (isWindows && has("winget")) return startMongoWithWinget();
  if (has("docker")) return startMongoWithDocker();
  info(
    isWindows
      ? 'Install MongoDB Community Edition (choose "Run service as Network Service user"): https://www.mongodb.com/try/download/community'
      : isLinux
        ? "Install MongoDB Community Edition for your Linux: https://www.mongodb.com/docs/manual/administration/install-on-linux/"
        : "Install MongoDB Community Edition: https://www.mongodb.com/docs/manual/administration/install-community/",
  );
  info("Or use a free MongoDB Atlas cluster instead (run setup again and pick Atlas).");
}

async function startMongoWithBrew() {
  const installed = capture("brew", ["list", "--versions", "mongodb-community"]);
  if (!installed) {
    info(
      "MongoDB isn't installed. Homebrew can install the free Community Edition and start it in the background.",
    );
    if (!(await confirm("Install MongoDB with Homebrew now?", true))) return;
    if ((await run("brew", ["tap", "mongodb/brew"])) !== 0) return bad("brew tap failed.");
    if ((await run("brew", ["install", "mongodb-community"])) !== 0)
      return bad("brew install failed.");
  } else {
    info(`${installed} is installed but not running.`);
    if (!(await confirm("Start it now (and every time the Mac starts)?", true))) return;
  }
  await run("brew", ["services", "start", "mongodb-community"]);
  await waitForMongo();
}

/** Windows: MongoDB's installer sets it up as a service that starts with Windows. */
async function startMongoWithWinget() {
  const installed = capture("winget", [
    "list",
    "--id",
    "MongoDB.Server",
    "-e",
    "--source",
    "winget",
  ]).includes("MongoDB.Server");
  if (!installed) {
    info(
      "MongoDB isn't installed. winget can install the free Community Edition as a Windows service, so it starts with Windows.",
    );
    info("Windows asks for permission to install it (a User Account Control prompt).");
    if (!(await confirm("Install MongoDB with winget now?", true))) return;
    if (
      (await run("winget", ["install", "--id", "MongoDB.Server", "-e", "--source", "winget"])) !== 0
    )
      return bad("winget install failed. See the messages above.");
    if (await waitForMongo(20)) return;
  } else {
    info("MongoDB is installed but not answering.");
  }
  info("Starting the MongoDB service (Windows may ask for permission).");
  // Start-Service needs an administrator; Start-Process -Verb RunAs asks for it.
  await run("powershell", [
    "-NoProfile",
    "-Command",
    "Start-Process -Verb RunAs -Wait -WindowStyle Hidden powershell '-NoProfile -Command Set-Service MongoDB -StartupType Automatic; Start-Service MongoDB'",
  ]);
  if (!(await waitForMongo(15)))
    warn("It still isn't answering. Open Services, find MongoDB Server, and press Start.");
}

/** Anywhere with Docker: run MongoDB in a container that restarts with Docker. */
async function startMongoWithDocker() {
  const name = "strategy-lab-mongo";
  const exists = capture("docker", [
    "ps",
    "-a",
    "--filter",
    `name=^${name}$`,
    "--format",
    "{{.Names}}",
  ]);
  if (exists === name) {
    info("Your MongoDB container is stopped.");
    if (!(await confirm("Start it now?", true))) return;
    await run("docker", ["start", name]);
  } else {
    info(
      "MongoDB isn't running. Docker can run the free Community Edition in a container, with its data kept in a Docker volume.",
    );
    if (!(await confirm("Start MongoDB in Docker now?", true))) return;
    const code = await run("docker", [
      "run",
      "-d",
      "--name",
      name,
      "--restart",
      "unless-stopped",
      "-p",
      "127.0.0.1:27017:27017",
      "-v",
      "strategy-lab-mongo:/data/db",
      "mongo:8",
    ]);
    if (code !== 0) return bad("docker run failed. Is Docker running?");
  }
  await waitForMongo(30);
}

async function stepDatabase() {
  heading(3, TOTAL, "Database (MongoDB)");
  info("Strategy Lab keeps prices, strategies and results in MongoDB.");
  let uri = get("MONGODB_URI");
  if (uri) {
    info(
      `Currently: ${uri.startsWith("mongodb+srv") ? "MongoDB Atlas" : uri.replace(/\/\/[^@]*@/, "//…@")}`,
    );
    if (await confirm("Change it?", false)) uri = "";
  }
  if (!uri) {
    uri = await choose("Where should it live?", [
      { label: `On this computer (${LOCAL_MONGO}), free, recommended`, value: LOCAL_MONGO },
      { label: "MongoDB Atlas in the cloud (free tier is enough)", value: "atlas" },
    ]);
  }
  if (uri === "atlas") {
    await offerPage(
      "Create a free cluster, add a database user, allow your IP, then press Connect › Drivers to copy the connection string",
      "https://www.mongodb.com/cloud/atlas/register",
    );
    uri = await ask("Connection string", {
      hint: "Looks like mongodb+srv://user:password@cluster0.abcde.mongodb.net",
      secret: true,
      fallback: LOCAL_MONGO,
    });
  }
  set("MONGODB_URI", uri);
  set("MONGODB_DB", get("MONGODB_DB") || "strategy_lab");

  const hp = mongoHostPort(uri);
  if (hp && ["localhost", "127.0.0.1"].includes(hp.host) && !(await portOpen(hp.host, hp.port))) {
    await startLocalMongo();
  }
  const result = await checkMongo(uri, get("MONGODB_DB"), loadDriver);
  report("MongoDB", result);
  if (result.ok && result.replicaSet === false) {
    info(
      "A single server is fine: the worker checks for new jobs every 5 seconds instead of instantly.",
    );
  }
  save();
}

// ── sign-in ───────────────────────────────────────────────────────────────────

const SIGN_IN_NAMES = { password: "user name and password", google: "Google", github: "GitHub" };

/** Which ways to sign in are fully set up in .env.local. */
function signInMethods() {
  return {
    password: Boolean(get("APP_USERNAME") && get("APP_PASSWORD_HASH")),
    google: Boolean(
      get("AUTH_GOOGLE_ID") && get("AUTH_GOOGLE_SECRET") && get("ALLOWED_GOOGLE_EMAIL"),
    ),
    github: Boolean(
      get("AUTH_GITHUB_ID") && get("AUTH_GITHUB_SECRET") && get("ALLOWED_GITHUB_LOGIN"),
    ),
  };
}

const methodsOn = () =>
  Object.entries(signInMethods())
    .filter(([, on]) => on)
    .map(([k]) => k);

/** Ask for a user name and a password (twice), and save only the password's hash. */
async function setupPassword() {
  info("The simplest way: nothing to sign up for. Only a scrambled copy (a hash) of the");
  info("password is saved, so even someone who reads .env.local can't see the password.");
  const username = await ask("User name", {
    current: get("APP_USERNAME") || undefined,
    fallback: currentUserName(),
  });
  set("APP_USERNAME", username);
  if (get("APP_PASSWORD_HASH") && parsePasswordHash(get("APP_PASSWORD_HASH"))) {
    if (!(await confirm("A password is already set. Change it?", false))) return;
  }
  for (;;) {
    const first = await ask("Password (at least 8 characters)", { secret: true });
    if (first.length < 8) {
      warn("Use at least 8 characters.");
      continue;
    }
    const again = await ask("Type it again", { secret: true });
    if (first !== again) {
      warn("Those didn't match. Try again.");
      continue;
    }
    set("APP_PASSWORD_HASH", hashPassword(first));
    ok(`Password saved (as a hash). Sign in as ${c.bold(username)}.`);
    return;
  }
}

function currentUserName() {
  try {
    return userInfo().username || "me";
  } catch {
    return "me";
  }
}

async function setupGoogle() {
  const email = await ask("Your Google email (the only one allowed in)", {
    current: get("ALLOWED_GOOGLE_EMAIL") || undefined,
  });
  if (email) {
    const r = checkEmail(email);
    report("Google email", r);
    if (r.ok !== false) set("ALLOWED_GOOGLE_EMAIL", email);
  }

  if (get("AUTH_GOOGLE_ID") && get("AUTH_GOOGLE_SECRET")) {
    const r = await checkGoogleOAuth(get("AUTH_GOOGLE_ID"), get("AUTH_GOOGLE_SECRET"));
    report("Google sign-in app", r);
    if (r.ok !== false && !(await confirm("Change the Google client?", false))) return;
  }
  say("");
  info('You need a free Google "OAuth client" (about five minutes). On the page that opens:');
  say("      1. Pick or create a project. If Google asks you to set up the Auth Platform,");
  say(
    `         give it a name (${c.bold("Strategy Lab")}), your email, and choose ${c.bold("External")}.`,
  );
  say(`      2. Under ${c.bold("Audience")}, add your own Google email as a test user.`);
  say(
    `      3. Under ${c.bold("Clients")}, press Create client, pick ${c.bold("Web application")}, and add`,
  );
  say(
    `         this Authorized redirect URI: ${c.bold("http://localhost:3000/api/auth/callback/google")}`,
  );
  say("      4. Copy the Client ID and Client secret it shows.");
  await offerPage("Google Auth Platform", "https://console.cloud.google.com/auth/clients");
  for (;;) {
    const id = await ask("Client ID", { current: get("AUTH_GOOGLE_ID") || undefined });
    const secret = await ask("Client secret", {
      current: get("AUTH_GOOGLE_SECRET") || undefined,
      secret: true,
    });
    if (!id || !secret) {
      if (await confirm("Both are needed to sign in with Google. Try again?", true)) continue;
      return;
    }
    const r = await checkGoogleOAuth(id, secret);
    report("Google sign-in app", r);
    if (r.ok !== false || !(await confirm("Try again?", true))) {
      set("AUTH_GOOGLE_ID", id);
      set("AUTH_GOOGLE_SECRET", secret);
      return;
    }
  }
}

async function setupGitHub() {
  const guess =
    get("ALLOWED_GITHUB_LOGIN") ||
    (has("gh") && capture("gh", ["api", "user", "--jq", ".login"])) ||
    capture("git", ["config", "github.user"]);
  for (;;) {
    const login = await ask("Your GitHub user name", { current: guess || undefined });
    if (!login) continue;
    const r = await checkGitHubLogin(login);
    report("GitHub user", r);
    if (r.ok !== false) {
      set("ALLOWED_GITHUB_LOGIN", login);
      break;
    }
  }

  if (get("AUTH_GITHUB_ID") && get("AUTH_GITHUB_SECRET")) {
    const r = await checkGitHubOAuth(get("AUTH_GITHUB_ID"), get("AUTH_GITHUB_SECRET"));
    report("GitHub OAuth app", r);
    if (r.ok !== false && !(await confirm("Change the OAuth app?", false))) return;
  }
  say("");
  info('You need a GitHub "OAuth app" (free, takes a minute). On the page that opens, fill in:');
  say(`      Application name:           ${c.bold("Strategy Lab (local)")}`);
  say(`      Homepage URL:               ${c.bold("http://localhost:3000")}`);
  say(
    `      Authorization callback URL: ${c.bold("http://localhost:3000/api/auth/callback/github")}`,
  );
  info("Press Register application, then Generate a new client secret.");
  await offerPage("New OAuth app", "https://github.com/settings/applications/new");
  for (;;) {
    const id = await ask("Client ID", { current: get("AUTH_GITHUB_ID") || undefined });
    const secret = await ask("Client secret", {
      current: get("AUTH_GITHUB_SECRET") || undefined,
      secret: true,
    });
    if (!id || !secret) {
      if (await confirm("Both are needed to sign in with GitHub. Try again?", true)) continue;
      return;
    }
    const r = await checkGitHubOAuth(id, secret);
    report("GitHub OAuth app", r);
    if (r.ok !== false || !(await confirm("Try again?", true))) {
      set("AUTH_GITHUB_ID", id);
      set("AUTH_GITHUB_SECRET", secret);
      return;
    }
  }
}

async function stepSignIn() {
  heading(4, TOTAL, "Sign-in");
  info("The app is locked behind a sign-in so only you can open it. Pick one way to sign in;");
  info("you can add more later by running this again.");

  if (get("AUTH_SECRET").length >= 32) ok("Session secret (AUTH_SECRET) is set.");
  else {
    set("AUTH_SECRET", randomBytes(33).toString("base64"));
    ok("Made a random session secret (AUTH_SECRET).");
  }

  let first = true;
  for (;;) {
    const on = methodsOn();
    if (on.length) {
      ok(`Sign in with: ${on.map((m) => SIGN_IN_NAMES[m]).join(", ")}.`);
      const q = first ? "Add or change a way to sign in?" : "Add another way to sign in?";
      if (!(await confirm(q, false))) break;
    }
    first = false;
    const pick = await choose("How do you want to sign in?", [
      { label: "A user name and password (quickest, nothing to sign up for)", value: "password" },
      { label: "Google", value: "google" },
      { label: "GitHub", value: "github" },
    ]);
    if (pick === "password") await setupPassword();
    else if (pick === "google") await setupGoogle();
    else await setupGitHub();
    save();
    if (!methodsOn().length) {
      warn("No way to sign in is set up yet, and the app won't start without one.");
      if (!(await confirm("Try again?", true))) break;
    }
  }
  save();
}

/** `npm run password`: set or change the user name and password, nothing else. */
async function passwordOnly() {
  say(c.bold("Strategy Lab: set your sign-in password"));
  if (!get("AUTH_SECRET")) {
    set("AUTH_SECRET", randomBytes(33).toString("base64"));
    ok("Made a random session secret (AUTH_SECRET).");
  }
  await setupPassword();
  save();
  info("Restart the app (npm run dev, or quit and reopen the desktop app) to use it.");
}

async function stepMarketData() {
  heading(5, TOTAL, "Prices (Alpaca, free)");
  info("Daily prices for US stocks and funds since 2016 come from Alpaca's free plan.");
  info(
    "You need a free *paper trading* account: play money only. Strategy Lab never places orders.",
  );
  const haveKeys =
    get("ALPACA_API_KEY_ID") && (get("ALPACA_API_SECRET_KEY") || get("ALPACA_API_SECRET"));
  if (haveKeys) {
    const r = await checkAlpaca(
      get("ALPACA_API_KEY_ID"),
      get("ALPACA_API_SECRET_KEY") || get("ALPACA_API_SECRET"),
    );
    report("Alpaca", r);
    if (r.ok !== false && !(await confirm("Change the keys?", false))) return stepTiingo();
  } else {
    info("1. Sign up with an email and password.");
    info("2. In the top-left account switcher, pick the Paper Trading account.");
    info(
      "3. On its home page, find API Keys and press Generate New Keys. The secret is shown once.",
    );
    await offerPage("Alpaca sign-up", "https://app.alpaca.markets/signup");
  }
  for (;;) {
    const id = await ask("Alpaca API key ID", { current: get("ALPACA_API_KEY_ID") || undefined });
    const secret = await ask("Alpaca secret key", {
      current: get("ALPACA_API_SECRET_KEY") || get("ALPACA_API_SECRET") || undefined,
      secret: true,
    });
    if (!id || !secret) {
      warn("Without Alpaca keys there are no prices, so most pages stay empty.");
      if (await confirm("Try again?", true)) continue;
      break;
    }
    const r = await checkAlpaca(id, secret);
    report("Alpaca", r);
    if (r.ok !== false || !(await confirm("Try again?", true))) {
      set("ALPACA_API_KEY_ID", id);
      set("ALPACA_API_SECRET_KEY", secret);
      break;
    }
  }
  save();
  await stepTiingo();
}

async function stepTiingo() {
  say("");
  info("Optional: Tiingo (free) double-checks prices and adds short company descriptions.");
  if (await wantOptional("TIINGO_API_TOKEN", "Tiingo")) {
    await offerPage(
      "Sign up, then copy the token from Account › API › Token",
      "https://www.tiingo.com/account/api/token",
    );
    await askKey({
      key: "TIINGO_API_TOKEN",
      label: "Tiingo API token",
      test: checkTiingo,
      optional: true,
    });
  }
  save();
}

async function stepExtras() {
  heading(6, TOTAL, "News, SEC filings and Congress (all free, all optional)");
  info(
    "SEC filings (company reports, insider trades) need only a contact email: the SEC asks every",
  );
  info(
    "program to include one in its requests. It goes to the SEC with each request and nowhere else.",
  );
  if (await wantOptional("SEC_CONTACT_EMAIL", "SEC filings")) {
    await askKey({
      key: "SEC_CONTACT_EMAIL",
      label: "Your email for SEC requests",
      secret: false,
      test: async (v) => checkEmail(v),
      optional: true,
    });
  }
  say("");
  info(
    "Finnhub adds about a year of extra headlines per stock, and earnings dates on the Market page.",
  );
  if (await wantOptional("FINNHUB_API_KEY", "Finnhub")) {
    await offerPage("Free sign-up; the key is on the dashboard", "https://finnhub.io/register");
    await askKey({
      key: "FINNHUB_API_KEY",
      label: "Finnhub API key",
      test: checkFinnhub,
      optional: true,
    });
  }
  say("");
  info(
    "Congress.gov fills in the few member photos the public-domain collection lacks (initials otherwise).",
  );
  if (await wantOptional("CONGRESS_GOV_API_KEY", "a Congress.gov key")) {
    await offerPage("Free api.data.gov key (emailed to you)", "https://api.data.gov/signup/");
    await askKey({
      key: "CONGRESS_GOV_API_KEY",
      label: "api.data.gov key",
      test: checkCongressGov,
      optional: true,
    });
  }
  save();
}

/** The ollama command; on Windows, a fresh install isn't on this window's PATH yet. */
function ollamaCmd() {
  if (has("ollama")) return "ollama";
  if (isWindows && process.env.LOCALAPPDATA) {
    const exe = join(process.env.LOCALAPPDATA, "Programs", "Ollama", "ollama.exe");
    if (existsSync(exe)) return exe;
  }
  return null;
}

/** Start a program in the background, detached from this window. */
function startInBackground(cmd, args = []) {
  try {
    const child = spawn(cmd, args, { detached: true, stdio: "ignore", windowsHide: true });
    child.on("error", () => {});
    child.unref();
  } catch {
    // reported by the check that follows
  }
}

async function startOllama() {
  const cmd = ollamaCmd();
  if (!cmd) {
    if (isMac && has("brew")) {
      if (!(await confirm("Install Ollama with Homebrew and start it in the background?", true)))
        return;
      if ((await run("brew", ["install", "ollama"])) !== 0) return bad("brew install failed.");
      await run("brew", ["services", "start", "ollama"]);
    } else if (isWindows && has("winget")) {
      if (!(await confirm("Install Ollama with winget?", true))) return;
      if (
        (await run("winget", ["install", "--id", "Ollama.Ollama", "-e", "--source", "winget"])) !==
        0
      )
        return bad("winget install failed.");
      const app = join(process.env.LOCALAPPDATA ?? "", "Programs", "Ollama", "ollama app.exe");
      if (existsSync(app)) startInBackground(app);
    } else if (isLinux && has("curl")) {
      info("Ollama's own installer sets it up as a service that starts with the computer.");
      info("It asks for your password (sudo). The script: https://ollama.com/install.sh");
      if (!(await confirm("Run Ollama's installer now?", true))) return;
      if ((await run("sh", ["-c", "curl -fsSL https://ollama.com/install.sh | sh"])) !== 0)
        return bad("The Ollama installer failed.");
    } else {
      await offerPage("Download and install Ollama, then open it", "https://ollama.com/download");
      await confirm("Press Enter once Ollama is running", true);
    }
  } else if (isMac) {
    if (existsSync("/Applications/Ollama.app")) await run("open", ["-a", "Ollama"]);
    else if (has("brew") && capture("brew", ["list", "--versions", "ollama"]))
      await run("brew", ["services", "start", "ollama"]);
    else startInBackground(cmd, ["serve"]);
  } else if (isWindows) {
    const app = join(process.env.LOCALAPPDATA ?? "", "Programs", "Ollama", "ollama app.exe");
    // The tray app starts the server and keeps it running after sign-in.
    if (existsSync(app)) startInBackground(app);
    else startInBackground(cmd, ["serve"]);
  } else if (isLinux && has("systemctl") && capture("systemctl", ["cat", "ollama"])) {
    info("Starting the ollama service (asks for your password).");
    await run("sudo", ["systemctl", "start", "ollama"]);
  } else {
    startInBackground(cmd, ["serve"]);
  }
  if (await waitForOllama(15)) return;
  // Installed, but nothing started it: a Linux without systemd (like some WSL
  // setups), or a Windows or Mac app that didn't open. Run the server directly.
  const installed = ollamaCmd();
  if (!installed) return;
  startInBackground(installed, ["serve"]);
  if (await waitForOllama(15))
    info("Started Ollama for now. If Ask AI can't find it after a restart, run: ollama serve");
}

/** Wait up to `seconds` for Ollama to answer. */
async function waitForOllama(seconds) {
  for (let i = 0; i < seconds; i++) {
    if ((await checkOllama(get("OLLAMA_HOST"))).ok) return true;
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}

async function stepAi() {
  heading(7, TOTAL, "Ask AI (a free model that runs on this computer)");
  info(
    "Ask AI and the news readings use Ollama, which runs a model on this computer. Nothing leaves it.",
  );
  info("Everything else works without it, so you can skip this and come back later.");
  let r = await checkOllama(get("OLLAMA_HOST"));
  if (!r.ok) {
    report("Ollama", r);
    if (!(await confirm("Set up Ollama now?", true))) return stepCloudAi();
    await startOllama();
    r = await checkOllama(get("OLLAMA_HOST"));
  }
  report("Ollama", r);
  if (r.ok) {
    const gb = totalmem() / 1024 ** 3;
    const pick = suggestedModel(gb);
    const have = r.models.find((m) => m === pick.name || m.startsWith(`${pick.name}:`));
    if (have) ok(`${have} is ready (${pick.why}).`);
    else {
      info(`For ${Math.round(gb)} GB of memory the best fit is ${c.bold(pick.name)}: ${pick.why}.`);
      info("It's a large download (several GB; qwen4 is about 36 GB). Ollama shows progress.");
      if (await confirm(`Download ${pick.name} now?`, true)) {
        const code = await run(ollamaCmd() ?? "ollama", ["pull", pick.name]);
        if (code === 0) ok(`${pick.name} downloaded.`);
        else bad(`Download failed. Try later with: ollama pull ${pick.name}`);
      } else info(`Later: ollama pull ${pick.name}`);
    }
    info(
      "The app picks the best installed model by itself. Settings › Ask AI lets you choose another.",
    );
  }
  await stepCloudAi();
}

async function stepCloudAi() {
  say("");
  info(
    "Optional and paid: Ask AI can use Claude in the cloud instead (off until you switch it on in",
  );
  info("Settings › Ask AI, with a monthly limit, $5 by default). Most people skip this.");
  if (await wantOptional("ANTHROPIC_API_KEY", "a Claude (Anthropic) key")) {
    await offerPage("Create a key", "https://console.anthropic.com/settings/keys");
    await askKey({
      key: "ANTHROPIC_API_KEY",
      label: "Anthropic API key",
      test: checkAnthropic,
      optional: true,
    });
  }
  save();
}

async function stepCollections() {
  heading(8, TOTAL, "Create the database collections");
  if (!packagesInstalled()) {
    warn(
      "Packages aren't installed, so this has to wait. Run npm install, then npm run setup again.",
    );
    return false;
  }
  const code = await run("npm", ["run", "db:setup"], { cwd: ROOT });
  if (code === 0) ok("Collections and indexes are in place.");
  else bad("db:setup failed. Is MongoDB running? See docs/setup/troubleshooting.md.");
  return code === 0;
}

async function stepFinish(dbReady) {
  heading(9, TOTAL, "First prices, the desktop app, and you're done");
  const alpacaReady =
    get("ALPACA_API_KEY_ID") && (get("ALPACA_API_SECRET_KEY") || get("ALPACA_API_SECRET"));
  if (dbReady && alpacaReady) {
    info("Download daily prices for 13 broad and sector funds since 2016 (about a minute).");
    info("Your own stocks are added later, in the app, under My stocks.");
    if (await confirm("Download them now?", true)) {
      const code = await run("npm", ["run", "data:backfill"], { cwd: ROOT });
      if (code === 0) ok("Prices downloaded.");
      else bad("The download stopped. Run npm run data:backfill to try again.");
    }
  } else if (!alpacaReady) warn("Skipping the price download: no Alpaca keys yet.");

  let appInstalled = false;
  if (packagesInstalled()) {
    const where = isMac
      ? "a normal Mac app in Applications"
      : isWindows
        ? "a normal Windows app in the Start menu"
        : "a normal app in your applications menu";
    const openIt = isMac
      ? "Open Strategy Lab from Launchpad or Spotlight."
      : isWindows
        ? "Open Strategy Lab from the Start menu or the desktop shortcut."
        : "Open Strategy Lab from your applications menu.";
    say("");
    info(`Strategy Lab can also be ${where}: double-click and it starts`);
    info("everything, and stops it when you quit. Building it takes a few minutes.");
    if (await confirm(`Build and install the ${isMac ? "Mac" : "desktop"} app now?`, false)) {
      appInstalled = (await run("npm", ["run", "app:install"], { cwd: ROOT })) === 0;
      if (appInstalled) ok(`Installed. ${openIt}`);
      else bad("The build failed. Try again later with npm run app:install.");
    }
  }

  say("");
  say(c.bold("  All set."));
  if (process.env.STRATEGY_LAB_NEW_NODE) {
    const window = isWindows ? "PowerShell window" : "terminal window";
    info(`Node.js was just installed, so open a new ${window} (in this folder) first:`);
    info("this one can't find npm yet.");
  }
  if (appInstalled) info("Open the Strategy Lab app, or run: npm run dev");
  else info(`Start it with: ${c.bold("npm run dev")}   then open http://localhost:3000`);
  const on = methodsOn();
  info(
    `Sign in with ${on.length ? on.map((m) => SIGN_IN_NAMES[m]).join(" or ") : "the way you set up"}. The Start here page walks you through the rest.`,
  );
  info(`Check everything any time with: ${c.bold("npm run doctor")}`);
  info("Full guide: docs/setup/README.md");
}

// ── --check (doctor) ──────────────────────────────────────────────────────────

async function doctor() {
  say(c.bold("Strategy Lab: checking your setup (nothing is changed)"));
  let problems = 0;
  const need = (label, r) => {
    report(label, r);
    if (r.ok === false) problems++;
  };
  const optional = async (key, label, test) => {
    if (!get(key)) return info(`${label}: not set (optional)`);
    report(label, await test(get(key)));
  };

  say("");
  say(c.bold("Computer"));
  need(
    "Node.js",
    nodeMajor() >= 22
      ? { ok: true, detail: process.version }
      : { ok: false, detail: `${process.version}, needs 22+` },
  );
  need(
    "Packages",
    !packagesInstalled()
      ? { ok: false, detail: "not installed: run npm install" }
      : packagesOutOfDate()
        ? { ok: null, detail: "the package list changed since the last install: run npm install" }
        : { ok: true, detail: "installed" },
  );
  need(
    ".env.local",
    existsSync(ENV_FILE)
      ? { ok: true, detail: "found" }
      : { ok: false, detail: "missing: run npm run setup" },
  );

  say("");
  say(c.bold("Needed"));
  need(
    "MongoDB",
    get("MONGODB_URI")
      ? await checkMongo(get("MONGODB_URI"), get("MONGODB_DB"), loadDriver)
      : { ok: false, detail: "MONGODB_URI not set" },
  );
  need(
    "AUTH_SECRET",
    get("AUTH_SECRET").length >= 32
      ? { ok: true, detail: "set" }
      : { ok: false, detail: "missing or shorter than 32 characters" },
  );
  const on = methodsOn();
  need(
    "Sign-in",
    on.length
      ? { ok: true, detail: `with ${on.map((m) => SIGN_IN_NAMES[m]).join(", ")}` }
      : {
          ok: false,
          detail: "no way to sign in is set up: run npm run setup (or npm run password)",
        },
  );
  if (get("APP_PASSWORD_HASH") || get("APP_USERNAME")) {
    need(
      "Password sign-in",
      !get("APP_USERNAME")
        ? { ok: false, detail: "APP_USERNAME not set" }
        : !parsePasswordHash(get("APP_PASSWORD_HASH"))
          ? { ok: false, detail: "APP_PASSWORD_HASH missing or not made by npm run password" }
          : { ok: true, detail: `user name ${get("APP_USERNAME")}, password saved as a hash` },
    );
  }
  if (get("AUTH_GOOGLE_ID") || get("AUTH_GOOGLE_SECRET") || get("ALLOWED_GOOGLE_EMAIL")) {
    need(
      "Google email",
      get("ALLOWED_GOOGLE_EMAIL")
        ? checkEmail(get("ALLOWED_GOOGLE_EMAIL"))
        : { ok: false, detail: "ALLOWED_GOOGLE_EMAIL not set" },
    );
    need(
      "Google sign-in app",
      get("AUTH_GOOGLE_ID") && get("AUTH_GOOGLE_SECRET")
        ? await checkGoogleOAuth(get("AUTH_GOOGLE_ID"), get("AUTH_GOOGLE_SECRET"))
        : { ok: false, detail: "AUTH_GOOGLE_ID / AUTH_GOOGLE_SECRET not set" },
    );
  }
  if (get("AUTH_GITHUB_ID") || get("AUTH_GITHUB_SECRET") || get("ALLOWED_GITHUB_LOGIN")) {
    need(
      "GitHub user",
      get("ALLOWED_GITHUB_LOGIN")
        ? await checkGitHubLogin(get("ALLOWED_GITHUB_LOGIN"))
        : { ok: false, detail: "ALLOWED_GITHUB_LOGIN not set" },
    );
    need(
      "GitHub OAuth app",
      get("AUTH_GITHUB_ID") && get("AUTH_GITHUB_SECRET")
        ? await checkGitHubOAuth(get("AUTH_GITHUB_ID"), get("AUTH_GITHUB_SECRET"))
        : { ok: false, detail: "AUTH_GITHUB_ID / AUTH_GITHUB_SECRET not set" },
    );
  }
  const alpacaSecret = get("ALPACA_API_SECRET_KEY") || get("ALPACA_API_SECRET");
  need(
    "Alpaca (prices)",
    get("ALPACA_API_KEY_ID") && alpacaSecret
      ? await checkAlpaca(get("ALPACA_API_KEY_ID"), alpacaSecret)
      : { ok: false, detail: "keys not set, so no prices" },
  );

  say("");
  say(c.bold("Optional"));
  await optional("TIINGO_API_TOKEN", "Tiingo", checkTiingo);
  await optional("SEC_CONTACT_EMAIL", "SEC contact email", async (v) => checkEmail(v));
  await optional("FINNHUB_API_KEY", "Finnhub", checkFinnhub);
  await optional("CONGRESS_GOV_API_KEY", "Congress.gov", checkCongressGov);
  const o = await checkOllama(get("OLLAMA_HOST"));
  if (o.ok) {
    const pick = suggestedModel(totalmem() / 1024 ** 3);
    report(
      "Ollama",
      o.models.length
        ? o
        : { ok: null, detail: `running, but no models: ollama pull ${pick.name}` },
    );
  } else
    report("Ollama", {
      ok: null,
      detail: `${o.detail}: Ask AI and news readings are off until it runs`,
    });
  await optional("ANTHROPIC_API_KEY", "Anthropic (paid, optional)", checkAnthropic);

  say("");
  if (problems)
    say(
      c.red(
        `${problems} thing${problems === 1 ? "" : "s"} to fix. Run npm run setup to fix them step by step.`,
      ),
    );
  else say(c.green("Everything needed is in place."));
  process.exitCode = problems ? 1 : 0;
}

// ── main ──────────────────────────────────────────────────────────────────────

async function main() {
  if (args.includes("--help") || args.includes("-h")) {
    say("npm run setup             set up Strategy Lab step by step (safe to rerun)");
    say(
      "npm run setup -- --check  check the setup without changing anything (same as npm run doctor)",
    );
    say("npm run password          set or change the sign-in user name and password only");
    return;
  }
  if (args.includes("--check")) return doctor();
  // STRATEGY_LAB_SETUP_PIPED is for the automated test (scripts/ci/setup-smoke.mjs), which types the answers.
  if (!process.stdin.isTTY && process.env.STRATEGY_LAB_SETUP_PIPED !== "1") {
    if (args.includes("--password")) {
      say("This asks for a password, so run it in a terminal window: npm run password");
      process.exitCode = 1;
      return;
    }
    say("The setup wizard asks questions, so run it in a terminal window: npm run setup");
    say("To only check the setup: npm run doctor");
    process.exitCode = 1;
    return;
  }

  if (args.includes("--password")) return passwordOnly();

  say(c.bold("Strategy Lab setup"));
  say("This walks through everything Strategy Lab needs, one step at a time. Anything already");
  say("set up is checked and kept. Keys are tested as you enter them and saved only to .env.local");
  say("in this folder, which never goes to GitHub. Press Ctrl+C to stop at any time; finished");
  say("steps are already saved.");

  await stepTools();
  await stepPackages();
  await stepDatabase();
  await stepSignIn();
  await stepMarketData();
  await stepExtras();
  await stepAi();
  const dbReady = await stepCollections();
  await stepFinish(dbReady);
}

try {
  await main();
} finally {
  closePrompts();
}

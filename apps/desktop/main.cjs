// Strategy Lab as a Mac app.
//
// This file is the whole app. It does not bundle the web app: it runs the
// Next.js server and the worker straight from your checkout of the repo, so
// `git pull` is all an update needs. On launch it:
//   1. rebuilds the web app if the checkout moved to a new commit,
//   2. picks a free port (3000 when it's free),
//   3. starts `next start` and the worker as child processes,
//   4. opens a window on the app,
// and on quit it stops both processes.

"use strict";

const { app, BrowserWindow, Menu, shell, nativeTheme } = require("electron");
const { spawn, execFileSync } = require("node:child_process");
const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");
const util = require("node:util");

const APP_NAME = "Strategy Lab";
const PREFERRED_PORT = 3000;
const HOST = "127.0.0.1";

app.setName(APP_NAME);

// ---------------------------------------------------------------- settings

/** Where the repo lives. Baked in by scripts/build-app.mjs; falls back to this file's repo. */
function repoRoot() {
  if (process.env.STRATEGY_LAB_REPO) return process.env.STRATEGY_LAB_REPO;
  const baked = path.join(__dirname, "app-config.json");
  if (fs.existsSync(baked)) {
    try {
      const { repo } = JSON.parse(fs.readFileSync(baked, "utf8"));
      if (repo) return repo;
    } catch {
      // fall through
    }
  }
  return path.resolve(__dirname, "..", "..");
}

const REPO = repoRoot();
const WEB_DIR = path.join(REPO, "apps", "web");
const WORKER_DIR = path.join(REPO, "apps", "worker");
const LOG_DIR = app.getPath("logs");
const STATE_FILE = () => path.join(app.getPath("userData"), "window-state.json");
const PID_FILE = () => path.join(app.getPath("userData"), "children.json");
const BUILD_STAMP = path.join(WEB_DIR, ".next", "strategy-lab-app-build.txt");

/**
 * The Node that runs the server and worker. Prefer the one you develop with
 * (Homebrew or /usr/local) so the app behaves exactly like `npm run dev`;
 * otherwise use the Node built into this app.
 */
function nodeCommand() {
  for (const candidate of [
    process.env.STRATEGY_LAB_NODE,
    "/opt/homebrew/bin/node",
    "/usr/local/bin/node",
  ]) {
    if (candidate && fs.existsSync(candidate)) return { cmd: candidate, env: {} };
  }
  return { cmd: process.execPath, env: { ELECTRON_RUN_AS_NODE: "1" } };
}

function readRootEnv() {
  const out = {};
  for (const name of [".env", ".env.local"]) {
    const file = path.join(REPO, name);
    if (fs.existsSync(file)) Object.assign(out, util.parseEnv(fs.readFileSync(file, "utf8")));
  }
  return out;
}

// ---------------------------------------------------------------- helpers

function log(...args) {
  const line = `[${new Date().toISOString()}] ${args.join(" ")}\n`;
  fs.appendFileSync(path.join(LOG_DIR, "app.log"), line);
}

function portIsFree(port) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once("error", () => resolve(false));
    srv.once("listening", () => srv.close(() => resolve(true)));
    srv.listen(port, HOST);
  });
}

function anyFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once("error", reject);
    srv.listen(0, HOST, () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

async function pickPort() {
  // 3000 first: it's the port the GitHub sign-in app was registered with.
  // Something else (like `npm run dev`) may hold it, so fall back to any free port.
  if ((await portIsFree(PREFERRED_PORT)) && (await canConnect(PREFERRED_PORT, "::1")) === false) {
    return PREFERRED_PORT;
  }
  return anyFreePort();
}

function canConnect(port, host, timeoutMs = 1500) {
  return new Promise((resolve) => {
    const sock = net.connect({ port, host });
    const done = (ok) => {
      sock.destroy();
      resolve(ok);
    };
    sock.setTimeout(timeoutMs, () => done(false));
    sock.once("connect", () => done(true));
    sock.once("error", () => done(false));
  });
}

function tail(file, lines = 40) {
  try {
    return fs.readFileSync(file, "utf8").trimEnd().split("\n").slice(-lines).join("\n");
  } catch {
    return "";
  }
}

function gitHead() {
  try {
    return execFileSync("/usr/bin/git", ["-C", REPO, "rev-parse", "HEAD"], {
      encoding: "utf8",
    }).trim();
  } catch {
    return "unknown";
  }
}

// ---------------------------------------------------------------- children

/** @type {Map<string, import("node:child_process").ChildProcess>} */
const children = new Map();
let quitting = false;

function rememberPids() {
  const pids = [...children.values()].map((c) => c.pid).filter(Boolean);
  try {
    fs.writeFileSync(PID_FILE(), JSON.stringify(pids));
  } catch {
    // not fatal
  }
}

/** If the app was force-quit last time, its server and worker may still be running. Stop them. */
function stopLeftovers() {
  let pids;
  try {
    pids = JSON.parse(fs.readFileSync(PID_FILE(), "utf8"));
  } catch {
    return;
  }
  for (const pid of pids) {
    try {
      const cmd = execFileSync("/bin/ps", ["-o", "command=", "-p", String(pid)], {
        encoding: "utf8",
      });
      // Only touch processes that are clearly ours (running from this repo).
      if (cmd.includes(REPO) || /next-server|next start|src\/index\.ts/.test(cmd)) {
        process.kill(-pid, "SIGTERM");
        log(`stopped leftover process group ${pid}`);
      }
    } catch {
      // already gone
    }
  }
  fs.rmSync(PID_FILE(), { force: true });
}

function startChild(name, args, cwd, extraEnv) {
  const node = nodeCommand();
  const logFile = path.join(LOG_DIR, `${name}.log`);
  const out = fs.openSync(logFile, "a");
  fs.writeSync(
    out,
    `\n===== ${new Date().toISOString()} starting ${name} with ${node.cmd} =====\n`,
  );
  const child = spawn(node.cmd, args, {
    cwd,
    env: {
      ...process.env,
      ...node.env,
      // Finder-launched apps get a bare PATH; give child tools the usual one.
      PATH: `/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:${process.env.PATH ?? ""}`,
      ...extraEnv,
    },
    stdio: ["ignore", out, out],
    // Own process group, so quitting stops the process and anything it spawned.
    detached: true,
  });
  fs.closeSync(out);
  children.set(name, child);
  rememberPids();
  child.once("exit", (code, signal) => {
    log(`${name} exited (code ${code}, signal ${signal})`);
    if (children.get(name) === child) children.delete(name);
    rememberPids();
  });
  return child;
}

function stopChild(name, timeoutMs = 8000) {
  const child = children.get(name);
  if (!child || child.exitCode !== null || child.signalCode !== null) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      try {
        process.kill(-child.pid, "SIGKILL");
      } catch {
        // gone
      }
      resolve();
    }, timeoutMs);
    child.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch {
      clearTimeout(timer);
      resolve();
    }
  });
}

function stopAll() {
  return Promise.all([...children.keys()].map((n) => stopChild(n)));
}

function runToEnd(name, args, cwd, extraEnv) {
  return new Promise((resolve, reject) => {
    const child = startChild(name, args, cwd, extraEnv);
    child.once("exit", (code) =>
      code === 0 ? resolve() : reject(new Error(`${name} failed (exit ${code})`)),
    );
    child.once("error", reject);
  });
}

// ---------------------------------------------------------------- startup

let win = null;
let serverUrl = null;
let workerRestarts = 0;

function status(title, detail = "") {
  if (!win || win.isDestroyed()) return;
  const js = `window.setStatus && window.setStatus(${JSON.stringify(title)}, ${JSON.stringify(detail)})`;
  win.webContents.executeJavaScript(js).catch(() => {});
}

function showProblem(title, detail, logFile) {
  if (!win || win.isDestroyed()) return;
  const logText = logFile ? tail(logFile) : "";
  const js = `window.showProblem && window.showProblem(${JSON.stringify(title)}, ${JSON.stringify(detail)}, ${JSON.stringify(logText)})`;
  win
    .loadFile(path.join(__dirname, "loading.html"))
    .then(() => win.webContents.executeJavaScript(js).catch(() => {}));
}

async function checkMongo(env) {
  const uri = env.MONGODB_URI || "";
  const m = /^mongodb:\/\/(?:[^@/]*@)?([^/:,?]+)(?::(\d+))?/.exec(uri);
  if (!m) return true; // Atlas or something unusual: let the app report it.
  const host = m[1] === "localhost" ? HOST : m[1];
  if (!["127.0.0.1", "::1"].includes(host)) return true;
  return canConnect(Number(m[2] || 27017), host);
}

async function waitForServer(port, child, timeoutMs = 90_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (child.exitCode !== null || child.signalCode !== null) return false;
    try {
      const res = await fetch(`http://${HOST}:${port}/sign-in`, { redirect: "manual" });
      if (res.status < 500) return true;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  return false;
}

function startWorker() {
  const child = startChild("worker", ["--import", "tsx", "src/index.ts"], WORKER_DIR, {
    NODE_ENV: "production",
  });
  child.once("exit", (code) => {
    if (quitting) return;
    // Restart a crashed worker a few times, slowing down each time.
    if (workerRestarts < 5) {
      workerRestarts += 1;
      const delay = 2000 * workerRestarts;
      log(`worker stopped (exit ${code}); restarting in ${delay} ms`);
      setTimeout(() => !quitting && startWorker(), delay);
    } else {
      log("worker keeps stopping; giving up until the app restarts");
    }
  });
  // A worker that stays up for a minute has recovered.
  setTimeout(() => {
    if (children.get("worker") === child) workerRestarts = 0;
  }, 60_000);
}

async function boot() {
  status("Starting Strategy Lab…");

  if (!fs.existsSync(path.join(WEB_DIR, "package.json"))) {
    return showProblem(
      "Can't find the Strategy Lab code",
      `The app expects the repo at ${REPO}. If you moved it, rebuild the app from the new folder with: npm run app:install`,
    );
  }

  const env = readRootEnv();
  if (!(await checkMongo(env))) {
    return showProblem(
      "MongoDB isn't running",
      "Strategy Lab keeps its data in MongoDB on this Mac, and it isn't answering. Start it in Terminal with:\n\nbrew services start mongodb-community\n\nthen click Try again.",
    );
  }

  // Rebuild after a git pull (or the very first time).
  const head = gitHead();
  const built = fs.existsSync(path.join(WEB_DIR, ".next", "BUILD_ID"));
  const stamp = fs.existsSync(BUILD_STAMP) ? fs.readFileSync(BUILD_STAMP, "utf8").trim() : "";
  if (!built || stamp !== head) {
    status(
      "Updating to the latest code…",
      "This takes about a minute, and only happens after the code changes.",
    );
    try {
      await runToEnd(
        "build",
        [path.join(REPO, "node_modules", "next", "dist", "bin", "next"), "build"],
        WEB_DIR,
        {
          NODE_ENV: "production",
          NEXT_TELEMETRY_DISABLED: "1",
        },
      );
      fs.writeFileSync(BUILD_STAMP, head);
    } catch (err) {
      if (quitting) return;
      return showProblem(
        "The update didn't build",
        `${err.message}. The newest code has an error, so the app can't start. The build log is below.`,
        path.join(LOG_DIR, "build.log"),
      );
    }
  }

  const port = await pickPort();
  serverUrl = `http://localhost:${port}`;
  status("Starting the server…", serverUrl);
  log(`starting web on ${serverUrl}`);
  const web = startChild(
    "web",
    [
      path.join(REPO, "node_modules", "next", "dist", "bin", "next"),
      "start",
      "-p",
      String(port),
      "-H",
      HOST,
    ],
    WEB_DIR,
    {
      NODE_ENV: "production",
      NEXT_TELEMETRY_DISABLED: "1",
      PORT: String(port),
      // Sign-in links must point back at this port.
      AUTH_URL: serverUrl,
      AUTH_TRUST_HOST: "true",
    },
  );
  web.once("exit", (code) => {
    if (quitting) return;
    showProblem(
      "The server stopped",
      `It exited with code ${code}. The server log is below.`,
      path.join(LOG_DIR, "web.log"),
    );
  });

  startWorker();

  if (!(await waitForServer(port, web))) {
    if (quitting) return;
    return showProblem(
      "The server didn't start",
      "The server log is below.",
      path.join(LOG_DIR, "web.log"),
    );
  }
  if (win && !win.isDestroyed()) await win.loadURL(serverUrl);
}

async function restart() {
  serverUrl = null;
  workerRestarts = 0;
  await stopAll();
  // The server may come back on another port, so extra windows would go stale.
  for (const w of extraWindows) w.close();
  if (win && !win.isDestroyed()) await win.loadFile(path.join(__dirname, "loading.html"));
  boot().catch((err) => showProblem("Something went wrong", String(err?.stack || err)));
}

// ---------------------------------------------------------------- window

function loadState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE(), "utf8"));
  } catch {
    return { width: 1440, height: 920 };
  }
}

function saveState() {
  if (!win || win.isDestroyed()) return;
  try {
    fs.writeFileSync(
      STATE_FILE(),
      JSON.stringify({ ...win.getNormalBounds(), maximized: win.isMaximized() }),
    );
  } catch {
    // not fatal
  }
}

function isAppUrl(url) {
  try {
    const u = new URL(url);
    return ["localhost", "127.0.0.1"].includes(u.hostname) || u.protocol === "file:";
  } catch {
    return false;
  }
}

// GitHub's sign-in pages stay in the window so the session lands in the app.
function isSignInUrl(url) {
  try {
    const { hostname } = new URL(url);
    return hostname === "github.com" || hostname.endsWith(".github.com");
  } catch {
    return false;
  }
}

/**
 * Links that open a new tab in a browser (Cmd-click, middle-click, or the
 * "open in a new window" buttons) open a new app window here. Links to other
 * sites open in your normal browser.
 */
function wireLinks(w) {
  w.webContents.setWindowOpenHandler(({ url }) => {
    if (isAppUrl(url) && !url.startsWith("file:")) {
      openAppWindow(url, w);
    } else if (!isAppUrl(url)) {
      shell.openExternal(url);
    }
    return { action: "deny" };
  });
  w.webContents.on("will-navigate", (event, url) => {
    if (isAppUrl(url) || isSignInUrl(url)) return;
    // Mid sign-in (already on GitHub, maybe heading to Google or a security
    // check): let it finish here, so it lands back in the app signed in.
    if (!isAppUrl(w.webContents.getURL())) return;
    // A plain link out of the app: open it in your normal browser.
    event.preventDefault();
    shell.openExternal(url);
  });
}

/** Extra windows (a stock opened in a new window, File > New Window). */
const extraWindows = new Set();

function openAppWindow(url, from) {
  const near = from && !from.isDestroyed() ? from.getBounds() : null;
  const child = new BrowserWindow({
    width: near?.width ?? 1280,
    height: near?.height ?? 860,
    ...(near ? { x: near.x + 28, y: near.y + 28 } : {}),
    minWidth: 900,
    minHeight: 600,
    title: APP_NAME,
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#121212" : "#ffffff",
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  extraWindows.add(child);
  child.on("closed", () => extraWindows.delete(child));
  wireLinks(child);
  child.loadURL(url);
  return child;
}

/** The window menu commands act on: the one in front, else the main one. */
function frontWindow() {
  const w = BrowserWindow.getFocusedWindow();
  return w && !w.isDestroyed() ? w : win;
}

function createWindow() {
  const state = loadState();
  win = new BrowserWindow({
    ...state,
    minWidth: 900,
    minHeight: 600,
    title: APP_NAME,
    show: false,
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#121212" : "#ffffff",
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  if (state.maximized) win.maximize();
  win.once("ready-to-show", () => win.show());
  win.on("close", saveState);
  win.on("closed", () => {
    win = null;
  });

  wireLinks(win);

  win.loadFile(path.join(__dirname, "loading.html"));
}

function buildMenu() {
  const go = (p) => () => serverUrl && frontWindow()?.loadURL(serverUrl + p);
  const template = [
    {
      label: APP_NAME,
      submenu: [
        { role: "about" },
        { type: "separator" },
        { label: "Settings…", accelerator: "Cmd+,", click: go("/settings") },
        { type: "separator" },
        { role: "hide" },
        { role: "hideOthers" },
        { role: "unhide" },
        { type: "separator" },
        { role: "quit" },
      ],
    },
    {
      label: "File",
      submenu: [
        {
          label: "New Window",
          accelerator: "Cmd+N",
          click: () => serverUrl && openAppWindow(serverUrl + "/", frontWindow()),
        },
        { type: "separator" },
        { role: "close" },
      ],
    },
    { role: "editMenu" },
    {
      label: "View",
      submenu: [
        { role: "reload" },
        { role: "forceReload" },
        { type: "separator" },
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" },
        { type: "separator" },
        { role: "togglefullscreen" },
        { role: "toggleDevTools" },
      ],
    },
    {
      label: "Go",
      submenu: [
        {
          label: "Back",
          accelerator: "Cmd+[",
          click: () => frontWindow()?.webContents.navigationHistory.goBack(),
        },
        {
          label: "Forward",
          accelerator: "Cmd+]",
          click: () => frontWindow()?.webContents.navigationHistory.goForward(),
        },
        { type: "separator" },
        { label: "Home", accelerator: "Cmd+Shift+H", click: go("/") },
      ],
    },
    { role: "windowMenu" },
    {
      label: "Help",
      submenu: [
        { label: "Open in Browser", click: () => serverUrl && shell.openExternal(serverUrl) },
        { label: "Show Logs", click: () => shell.openPath(LOG_DIR) },
        { type: "separator" },
        { label: "Restart Server and Worker", click: () => restart() },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// ---------------------------------------------------------------- lifecycle

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!win) createWindow();
    if (win.isMinimized()) win.restore();
    win.focus();
  });

  app.whenReady().then(() => {
    fs.mkdirSync(LOG_DIR, { recursive: true });
    log(`launch; repo ${REPO}`);
    app.setAboutPanelOptions({
      applicationName: APP_NAME,
      applicationVersion: app.getVersion(),
      credits: REPO,
    });
    stopLeftovers();
    buildMenu();
    createWindow();
    // "Try again" on the problem page.
    win.webContents.on("did-navigate", (_e, url) => {
      if (url.endsWith("#retry")) restart();
    });
    win.webContents.on("did-navigate-in-page", (_e, url) => {
      if (url.endsWith("#retry")) restart();
    });
    boot().catch((err) => showProblem("Something went wrong", String(err?.stack || err)));
  });

  // Closing the window keeps the app running, like other Mac apps; click the Dock icon to reopen.
  app.on("window-all-closed", () => {});
  app.on("activate", () => {
    if (!win) {
      createWindow();
      if (serverUrl) win.webContents.once("did-finish-load", () => win.loadURL(serverUrl));
    }
  });

  app.on("before-quit", (event) => {
    if (quitting && children.size === 0) return;
    event.preventDefault();
    if (quitting) return;
    quitting = true;
    log("quitting; stopping server and worker");
    stopAll().finally(() => {
      fs.rmSync(PID_FILE(), { force: true });
      app.exit(0);
    });
  });

  for (const sig of ["SIGINT", "SIGTERM"]) {
    process.on(sig, () => app.quit());
  }
}

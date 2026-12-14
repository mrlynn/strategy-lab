// Strategy Lab as a desktop app (macOS, Windows and Linux).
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
const { randomBytes } = require("node:crypto");
const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");
const util = require("node:util");
const { createMenuBarTicker } = require("./menu-bar.cjs");

const APP_NAME = "Strategy Lab";
const PREFERRED_PORT = 3000;
const HOST = "127.0.0.1";
const IS_MAC = process.platform === "darwin";
const IS_WINDOWS = process.platform === "win32";
// CI: start everything, check the server answers and the worker stays up, then quit.
const SMOKE = process.env.STRATEGY_LAB_SMOKE === "1";
// Lets the menu bar ticker read prices from our own server without a browser
// sign-in. New every launch, and only ever passed to the server we start.
const DESKTOP_TOKEN = randomBytes(32).toString("hex");

app.setName(APP_NAME);
// The window loads http://localhost:<port> (sign-in apps are registered for
// "localhost"), but our server listens on 127.0.0.1 only. If another dev
// server later takes the IPv6 side of the same port (::1), "localhost" would
// lead to it instead, and pages would hang. Point "localhost" at our server.
app.commandLine.appendSwitch("host-resolver-rules", `MAP localhost ${HOST}`);
if (SMOKE && process.env.STRATEGY_LAB_SMOKE_DIR) {
  // Keep a test run's settings and logs apart from a real install's.
  app.setPath("userData", path.join(process.env.STRATEGY_LAB_SMOKE_DIR, "data"));
  app.setAppLogsPath(path.join(process.env.STRATEGY_LAB_SMOKE_DIR, "logs"));
}

// ---------------------------------------------------------------- settings

/** Settings baked in by scripts/build-app.mjs: where the repo is, and the Node that built it. */
function bakedConfig() {
  try {
    return JSON.parse(fs.readFileSync(path.join(__dirname, "app-config.json"), "utf8"));
  } catch {
    return {};
  }
}
const CONFIG = bakedConfig();

/** Where the repo lives. Falls back to this file's repo when running from the code. */
function repoRoot() {
  return process.env.STRATEGY_LAB_REPO || CONFIG.repo || path.resolve(__dirname, "..", "..");
}

const REPO = repoRoot();
const WEB_DIR = path.join(REPO, "apps", "web");
const WORKER_DIR = path.join(REPO, "apps", "worker");
const LOG_DIR = app.getPath("logs");
const STATE_FILE = () => path.join(app.getPath("userData"), "window-state.json");
const PID_FILE = () => path.join(app.getPath("userData"), "children.json");
const BUILD_STAMP = path.join(WEB_DIR, ".next", "strategy-lab-app-build.txt");

/** Folders to search for programs. Apps opened from Finder get a bare PATH, so add the usual ones. */
function searchPath() {
  const extra = IS_MAC ? ["/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin"] : [];
  if (!IS_MAC && !IS_WINDOWS) extra.push("/usr/local/bin", "/usr/bin", "/bin");
  if (IS_WINDOWS && process.env.ProgramFiles)
    extra.push(path.join(process.env.ProgramFiles, "nodejs"));
  return [...extra, ...(process.env.PATH ?? "").split(path.delimiter)].filter(Boolean);
}

/** Full path of a program on the search path, or null. */
function which(name) {
  const exts = IS_WINDOWS ? [".exe", ".cmd", ""] : [""];
  for (const dir of searchPath()) {
    for (const ext of exts) {
      const file = path.join(dir, name + ext);
      try {
        if (fs.statSync(file).isFile()) return file;
      } catch {
        // not here
      }
    }
  }
  return null;
}

/**
 * The Node that runs the server and worker. Prefer the one you develop with
 * (Homebrew, /usr/local, or whatever is on PATH) so the app behaves exactly
 * like `npm run dev`; otherwise use the Node built into this app.
 */
function nodeCommand() {
  // The Node you installed the app with comes first: an app opened from a menu
  // doesn't see nvm or a Terminal-only PATH.
  for (const candidate of [process.env.STRATEGY_LAB_NODE, CONFIG.node]) {
    if (candidate && fs.existsSync(candidate)) return { cmd: candidate, env: {} };
  }
  const found = which("node");
  if (found && !found.endsWith(".cmd")) return { cmd: found, env: {} };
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

/** The checked-out commit, read straight from .git so git needn't be on PATH. */
function gitHead() {
  try {
    const gitDir = path.join(REPO, ".git");
    const head = fs.readFileSync(path.join(gitDir, "HEAD"), "utf8").trim();
    const ref = /^ref: (.+)$/.exec(head)?.[1];
    if (!ref) return head;
    const loose = path.join(gitDir, ...ref.split("/"));
    if (fs.existsSync(loose)) return fs.readFileSync(loose, "utf8").trim();
    const packed = fs.readFileSync(path.join(gitDir, "packed-refs"), "utf8");
    const line = packed.split(/\r?\n/).find((l) => l.endsWith(` ${ref}`));
    if (line) return line.split(" ")[0];
  } catch {
    // a worktree (.git is a file) or something unusual: ask git
  }
  try {
    return execFileSync(which("git") ?? "git", ["-C", REPO, "rev-parse", "HEAD"], {
      encoding: "utf8",
      windowsHide: true,
    }).trim();
  } catch {
    return "unknown";
  }
}

/**
 * Stop a process and everything it started. Children run in their own process
 * group on macOS and Linux; Windows has no groups, so taskkill walks the tree.
 */
function killTree(pid, force = false) {
  if (IS_WINDOWS) {
    try {
      // taskkill can only ask console programs to stop by force.
      execFileSync("taskkill", ["/pid", String(pid), "/T", "/F"], {
        stdio: "ignore",
        windowsHide: true,
      });
    } catch {
      // already gone
    }
    return;
  }
  try {
    process.kill(-pid, force ? "SIGKILL" : "SIGTERM");
  } catch {
    // already gone
  }
}

/** The command line of a running process, or "" if it isn't running. */
function commandLine(pid) {
  try {
    if (IS_WINDOWS) {
      return execFileSync(
        "powershell",
        [
          "-NoProfile",
          "-Command",
          `(Get-CimInstance Win32_Process -Filter "ProcessId=${Number(pid)}").CommandLine`,
        ],
        { encoding: "utf8", windowsHide: true },
      ).trim();
    }
    return execFileSync("ps", ["-o", "command=", "-p", String(pid)], { encoding: "utf8" }).trim();
  } catch {
    return "";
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
    const cmd = commandLine(pid);
    // Only touch processes that are clearly ours (running from this repo).
    if (cmd && (cmd.includes(REPO) || /next-server|next start|src[\\/]index\.ts/.test(cmd))) {
      killTree(pid);
      log(`stopped leftover process ${pid}`);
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
      [IS_WINDOWS ? "Path" : "PATH"]: [...new Set(searchPath())].join(path.delimiter),
      ...extraEnv,
    },
    stdio: ["ignore", out, out],
    // Own process group on macOS and Linux, so quitting stops the process and
    // anything it spawned. (On Windows, detached would open a console window.)
    detached: !IS_WINDOWS,
    windowsHide: true,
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
      killTree(child.pid, true);
      resolve();
    }, timeoutMs);
    child.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
    killTree(child.pid);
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
  const logText = logFile ? tail(logFile) : "";
  if (SMOKE) {
    log(`smoke test failed: ${title}. ${detail}\n${logText}`);
    process.exitCode = 1;
    return app.quit();
  }
  if (!win || win.isDestroyed()) return;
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
    const howToStart = IS_MAC
      ? "Start it in Terminal with:\n\nbrew services start mongodb-community"
      : IS_WINDOWS
        ? "Open Services (search for it in the Start menu), find MongoDB Server, and press Start. Or, if you run it in Docker:\n\ndocker start strategy-lab-mongo"
        : "Start it in a terminal with:\n\nsudo systemctl start mongod\n\nor, if you run it in Docker:\n\ndocker start strategy-lab-mongo";
    return showProblem(
      "MongoDB isn't running",
      `Strategy Lab keeps its data in MongoDB on this computer, and it isn't answering. ${howToStart}\n\nthen click Try again.`,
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
      STRATEGY_LAB_DESKTOP_TOKEN: DESKTOP_TOKEN,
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
  // The menu bar ticker (it stays hidden unless it's switched on in Settings).
  menuBar?.connect(`http://${HOST}:${port}`, DESKTOP_TOKEN);
  if (win && !win.isDestroyed()) await win.loadURL(serverUrl);
  if (SMOKE) smokeCheck();
}

/** CI only: the window loaded the app; the worker must still be running 15 s later. */
function smokeCheck() {
  setTimeout(() => {
    const worker = children.get("worker");
    const ok = Boolean(worker && worker.exitCode === null && worker.signalCode === null);
    log(`smoke test ${ok ? "passed" : "failed: the worker stopped"}`);
    process.exitCode = ok ? 0 : 1;
    app.quit();
  }, 15_000);
}

async function restart() {
  serverUrl = null;
  workerRestarts = 0;
  menuBar?.disconnect();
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
  // macOS takes the icon from the app bundle; Linux needs it on the window.
  const icon = path.join(__dirname, "assets", "icon.png");
  win = new BrowserWindow({
    ...state,
    ...(!IS_MAC && fs.existsSync(icon) ? { icon } : {}),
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
  const settings = { label: "Settings…", accelerator: "CmdOrCtrl+,", click: go("/settings") };
  const newWindow = {
    label: "New Window",
    accelerator: "CmdOrCtrl+N",
    click: () => serverUrl && openAppWindow(serverUrl + "/", frontWindow()),
  };
  const appMenu = IS_MAC
    ? [
        {
          label: APP_NAME,
          submenu: [
            { role: "about" },
            { type: "separator" },
            settings,
            { type: "separator" },
            { role: "hide" },
            { role: "hideOthers" },
            { role: "unhide" },
            { type: "separator" },
            { role: "quit" },
          ],
        },
        { label: "File", submenu: [newWindow, { type: "separator" }, { role: "close" }] },
      ]
    : [
        {
          label: "File",
          submenu: [
            newWindow,
            settings,
            { type: "separator" },
            { role: "close" },
            { role: "quit" },
          ],
        },
      ];
  const template = [
    ...appMenu,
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
          accelerator: IS_MAC ? "Cmd+[" : "Alt+Left",
          click: () => frontWindow()?.webContents.navigationHistory.goBack(),
        },
        {
          label: "Forward",
          accelerator: IS_MAC ? "Cmd+]" : "Alt+Right",
          click: () => frontWindow()?.webContents.navigationHistory.goForward(),
        },
        { type: "separator" },
        { label: "Home", accelerator: "CmdOrCtrl+Shift+H", click: go("/") },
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
        ...(IS_MAC ? [] : [{ type: "separator" }, { role: "about" }]),
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// ---------------------------------------------------------------- menu bar

/** @type {ReturnType<typeof createMenuBarTicker> | null} */
let menuBar = null;

/** Bring the main window forward (reopening it if it was closed), optionally on a page. */
function showApp(pagePath) {
  if (IS_MAC) app.focus({ steal: true });
  if (!win) {
    createWindow();
    if (serverUrl) {
      win.webContents.once("did-finish-load", () => win.loadURL(serverUrl + (pagePath ?? "")));
    }
    return;
  }
  if (pagePath && serverUrl) win.loadURL(serverUrl + pagePath);
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function startMenuBar() {
  if (SMOKE) return;
  try {
    menuBar = createMenuBarTicker({
      openInApp: (p) => showApp(p),
      showApp: () => showApp(),
      quit: () => app.quit(),
      log,
      stateFile: path.join(app.getPath("userData"), "menu-bar.json"),
    });
  } catch (err) {
    // The app works fine without it.
    log(`menu bar ticker unavailable: ${err?.stack || err}`);
  }
}

// ---------------------------------------------------------------- lifecycle

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => showApp());

  app.whenReady().then(() => {
    fs.mkdirSync(LOG_DIR, { recursive: true });
    log(`launch; repo ${REPO}`);
    app.setAboutPanelOptions({
      applicationName: APP_NAME,
      applicationVersion: app.getVersion(),
      credits: REPO,
    });
    stopLeftovers();
    startMenuBar();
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

  // On a Mac, closing the window keeps the app running, like other Mac apps;
  // click the Dock icon to reopen. Elsewhere there's no Dock, so closing quits,
  // unless the ticker is in the system tray: then the app keeps running there.
  app.on("window-all-closed", () => {
    if (!IS_MAC && !menuBar?.isShowing()) app.quit();
  });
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
    menuBar?.stop();
    log("quitting; stopping server and worker");
    stopAll().finally(() => {
      fs.rmSync(PID_FILE(), { force: true });
      app.exit(process.exitCode ?? 0);
    });
  });

  for (const sig of ["SIGINT", "SIGTERM"]) {
    process.on(sig, () => app.quit());
  }
}

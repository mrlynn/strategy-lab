// Builds the Strategy Lab desktop app for this computer and, with --install,
// installs it.
//
//   npm run app:build      # builds into apps/desktop/dist/
//   npm run app:install    # same, then installs it (quitting a running copy first)
//
// Where --install puts it:
//   macOS    /Applications/Strategy Lab.app
//   Windows  %LOCALAPPDATA%\Programs\Strategy Lab, with Start menu and desktop shortcuts
//   Linux    ~/.local/share/strategy-lab, with an entry in your applications menu
//
// The app runs the code from this checkout, so it only needs rebuilding if the
// checkout moves or this folder (apps/desktop) changes. Ordinary `git pull`s are
// picked up by the app on its next launch.

import { execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { delimiter, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildIcons } from "./build-icons.mjs";

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const desktopDir = resolve(here, "..");
const repo = resolve(desktopDir, "..", "..");
const webDir = join(repo, "apps", "web");
const install = process.argv.includes("--install");
const name = "Strategy Lab";
const arch = process.arch;
const platform = process.platform;
const isMac = platform === "darwin";
const isWindows = platform === "win32";
const isLinux = platform === "linux";

const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: "inherit", ...opts });
const step = (msg) => console.log(`\n▸ ${msg}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

if (!isMac && !isWindows && !isLinux) {
  console.error(`The desktop app builds on macOS, Windows and Linux, not ${platform}.`);
  process.exit(1);
}

let electronVersion;
let packager;
try {
  electronVersion = require("electron/package.json").version;
  ({ packager } = await import("@electron/packager"));
} catch {
  console.error(
    "Electron isn't installed yet. Run `npm install` in the repo folder, then try again.",
  );
  process.exit(1);
}

// 1. Icon. Windows and Linux use the ready-made files in assets/ (rendered from
//    assets/icon.svg); macOS gets an .icns rendered from the same SVG.
step("Making the app icon");
let icon = join(desktopDir, "assets", isWindows ? "icon.ico" : "icon.png");
if (isMac) ({ icns: icon } = await buildIcons());

// 2. Tell the app where the code lives, and which Node to run it with (the one
//    running this script: an app opened from a menu may not find it on PATH).
writeFileSync(
  join(desktopDir, "app-config.json"),
  JSON.stringify({ repo, node: stableNodePath() }, null, 2) + "\n",
);

// 3. Build the web app now, so the first launch is quick.
{
  step("Building the web app (about a minute)");
  run(process.execPath, [join(repo, "node_modules", "next", "dist", "bin", "next"), "build"], {
    cwd: webDir,
    env: { ...process.env, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1" },
  });
  let head = "";
  try {
    head = execFileSync("git", ["-C", repo, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  } catch {
    // No git: the app rebuilds once on first launch instead.
  }
  if (head) writeFileSync(join(webDir, ".next", "strategy-lab-app-build.txt"), head);
}

// 4. Wrap it as an app.
step(`Packaging ${name} (Electron ${electronVersion}, ${platform}-${arch})`);
const outDir = join(desktopDir, "dist");
const [appDir] = await packager({
  dir: desktopDir,
  out: outDir,
  // Linux: no spaces in the folder or program name. Chromium's helper processes
  // fail to start from a path with a space in it there.
  name: isLinux ? "strategy-lab" : name,
  executableName: isLinux ? "strategy-lab" : name,
  platform,
  arch,
  electronVersion,
  icon,
  appBundleId: "local.strategy-lab.app",
  appCategoryType: "public.app-category.finance",
  appVersion: JSON.parse(readFileSync(join(desktopDir, "package.json"), "utf8")).version,
  win32metadata: { CompanyName: "Strategy Lab", ProductName: name, FileDescription: name },
  overwrite: true,
  asar: false,
  prune: false,
  // Only main.cjs (and the menu-bar*.cjs it loads), loading.html, package.json,
  // app-config.json, the window icon and the menu bar icon go in the app.
  ignore: (file) =>
    /^\/(node_modules|dist|build|scripts)(\/|$)/.test(file) ||
    /^\/README\.md$/.test(file) ||
    /\.test\.mjs$/.test(file) ||
    (/^\/assets\/./.test(file) && !/^\/assets\/(icon|trayTemplate(@2x)?)\.png$/.test(file)),
});

let builtApp = appDir;
if (isMac) {
  builtApp = join(appDir, `${name}.app`);
  // Ad-hoc sign: Apple Silicon won't open an app with a broken signature, and
  // packaging changes Electron's files. No Apple developer account needed.
  step("Signing for this Mac");
  run("codesign", ["--force", "--deep", "--sign", "-", builtApp]);
}
console.log(`\nBuilt: ${builtApp}`);

if (install) {
  if (isMac) await installMac(builtApp);
  else if (isWindows) await installWindows(appDir);
  else await installLinux(appDir);
}

/**
 * This Node's path, preferring the name on PATH (like /opt/homebrew/bin/node)
 * over the versioned folder it points into, which goes away on upgrade.
 */
function stableNodePath() {
  const real = realpathSync(process.execPath);
  for (const dir of (process.env.PATH ?? "").split(delimiter)) {
    const candidate = join(dir, isWindows ? "node.exe" : "node");
    try {
      if (realpathSync(candidate) === real) return candidate;
    } catch {
      // not here
    }
  }
  return process.execPath;
}

// ---------------------------------------------------------------- installers

/** Ask a running copy to quit (it stops its server and worker), and wait for it. */
async function quitRunningCopy(isRunning, askToQuit, forceQuit) {
  if (!isRunning()) return;
  console.log("Quitting the running copy first…");
  askToQuit();
  for (let i = 0; i < 30 && isRunning(); i++) await sleep(500);
  if (isRunning() && forceQuit) forceQuit();
}

/** Installing replaces the target folder, so make sure the code itself isn't in there. */
function refuseToReplaceRepo(target) {
  const inside = relative(target, repo);
  if (inside.startsWith("..") || isAbsolute(inside)) return;
  console.error(
    `The app installs into ${target}, and your copy of the code is in there too.\nMove the code somewhere else (like a "code" folder), then run npm run app:install again.`,
  );
  process.exit(1);
}

async function installMac(appPath) {
  step("Installing into /Applications");
  const target = `/Applications/${name}.app`;
  await quitRunningCopy(
    () => spawnSync("pgrep", ["-f", `${target}/Contents/MacOS/`]).status === 0,
    () =>
      spawnSync("osascript", [
        "-e",
        `if application "${name}" is running then tell application "${name}" to quit`,
      ]),
  );
  if (existsSync(target)) rmSync(target, { recursive: true, force: true });
  cpSync(appPath, target, { recursive: true, verbatimSymlinks: true });
  console.log(
    `Installed: ${target}\nOpen it from Launchpad, Spotlight, or the Applications folder.`,
  );
}

async function installWindows(appDir) {
  const programs = join(
    process.env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local"),
    "Programs",
  );
  const target = join(programs, name);
  const exe = join(target, `${name}.exe`);
  step(`Installing into ${target}`);
  const image = `${name}.exe`;
  refuseToReplaceRepo(target);
  await quitRunningCopy(
    () =>
      spawnSync("tasklist", ["/FI", `IMAGENAME eq ${image}`, "/NH"], {
        encoding: "utf8",
        windowsHide: true,
      }).stdout?.includes(image),
    // Without /F, taskkill asks the window to close, and the app then stops its server and worker.
    () => spawnSync("taskkill", ["/IM", image], { stdio: "ignore", windowsHide: true }),
    () => spawnSync("taskkill", ["/IM", image, "/T", "/F"], { stdio: "ignore", windowsHide: true }),
  );
  rmSync(target, { recursive: true, force: true });
  mkdirSync(programs, { recursive: true });
  cpSync(appDir, target, { recursive: true });

  // Start menu and desktop shortcuts, made with Windows' own scripting object.
  // Windows says where those folders are: OneDrive often moves the desktop.
  const script = `
    $ErrorActionPreference = 'Stop'
    $shell = New-Object -ComObject WScript.Shell
    foreach ($folder in 'Programs', 'Desktop') {
      try {
        $dir = [Environment]::GetFolderPath($folder)
        if (-not $dir) { throw 'Windows has no such folder for this account' }
        $link = $shell.CreateShortcut((Join-Path $dir 'Strategy Lab.lnk'))
        $link.TargetPath = $env:SL_EXE
        $link.WorkingDirectory = $env:SL_DIR
        $link.Description = 'Strategy Lab'
        $link.Save()
        Write-Output "Shortcut: $($link.FullName)"
      } catch {
        Write-Output "Couldn't make the $folder shortcut: $_"
      }
    }`;
  run("powershell", ["-NoProfile", "-NonInteractive", "-Command", script], {
    windowsHide: true,
    // Passed as variables so any user name works, whatever characters it has.
    env: { ...process.env, SL_EXE: exe, SL_DIR: target },
  });
  console.log(
    `Installed: ${exe}\nOpen it from the Start menu or the Strategy Lab shortcut on your desktop.`,
  );
}

async function installLinux(appDir) {
  const data = process.env.XDG_DATA_HOME || join(homedir(), ".local", "share");
  const target = join(data, "strategy-lab");
  const exe = join(target, "strategy-lab");
  refuseToReplaceRepo(target);
  step(`Installing into ${target}`);
  await quitRunningCopy(
    () => spawnSync("pgrep", ["-f", `${target}/strategy-lab`]).status === 0,
    () => spawnSync("pkill", ["-TERM", "-f", `${target}/strategy-lab`]),
  );
  rmSync(target, { recursive: true, force: true });
  mkdirSync(data, { recursive: true });
  cpSync(appDir, target, { recursive: true, verbatimSymlinks: true });

  const iconDir = join(data, "icons", "hicolor", "512x512", "apps");
  mkdirSync(iconDir, { recursive: true });
  cpSync(join(desktopDir, "assets", "icon.png"), join(iconDir, "strategy-lab.png"));
  const appsDir = join(data, "applications");
  mkdirSync(appsDir, { recursive: true });
  const desktopFile = join(appsDir, "strategy-lab.desktop");
  writeFileSync(
    desktopFile,
    [
      "[Desktop Entry]",
      "Type=Application",
      `Name=${name}`,
      "Comment=Test trading ideas against history, honestly",
      `Exec="${exe}"`,
      "Icon=strategy-lab",
      "Terminal=false",
      "Categories=Office;Finance;",
      "",
    ].join("\n"),
  );
  chmodSync(desktopFile, 0o755);
  spawnSync("update-desktop-database", [appsDir], { stdio: "ignore" });

  setUpLinuxSandbox(join(target, "chrome-sandbox"));
  console.log(
    `Installed: ${exe}\nOpen Strategy Lab from your applications menu (it may take a moment to appear).`,
  );
}

/**
 * Electron's window sandbox needs either unprivileged user namespaces (which
 * Ubuntu 24.04 and later restrict) or a chrome-sandbox helper owned by root.
 * Set up the helper if it's needed; it asks for your password once.
 */
function setUpLinuxSandbox(helper) {
  const setting = (name) => {
    try {
      return readFileSync(`/proc/sys/${name}`, "utf8").trim();
    } catch {
      return null; // this Linux doesn't have that setting
    }
  };
  const restricted =
    setting("kernel/apparmor_restrict_unprivileged_userns") === "1" ||
    setting("kernel/unprivileged_userns_clone") === "0" ||
    setting("user/max_user_namespaces") === "0";
  if (!restricted || !existsSync(helper)) return;
  const st = statSync(helper);
  if (st.uid === 0 && (st.mode & 0o4000) !== 0) return;
  const commands = [
    ["chown", "root:root", helper],
    ["chmod", "4755", helper],
  ];
  console.log(
    "\nThis Linux restricts the window sandbox Electron uses, so its helper has to be owned by root.",
  );
  const noPasswordNeeded = spawnSync("sudo", ["-n", "true"], { stdio: "ignore" }).status === 0;
  if (process.stdin.isTTY || noPasswordNeeded) {
    console.log("Setting that up with sudo (it asks for your password):");
    const ok = commands.every((args) => spawnSync("sudo", args, { stdio: "inherit" }).status === 0);
    if (ok) return;
  }
  console.log("Run these two commands, then open the app:");
  for (const args of commands)
    console.log(`  sudo ${args.map((a) => (/\s/.test(a) ? `"${a}"` : a)).join(" ")}`);
}

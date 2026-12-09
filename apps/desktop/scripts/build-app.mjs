// Builds "Strategy Lab.app" and, with --install, copies it into /Applications.
//
//   npm run app:build      # builds apps/desktop/dist/Strategy Lab-darwin-<arch>/Strategy Lab.app
//   npm run app:install    # same, then installs it (quitting a running copy first)
//
// The app runs the code from this checkout, so it only needs rebuilding if the
// checkout moves or this folder (apps/desktop) changes. Ordinary `git pull`s are
// picked up by the app on its next launch.

import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const desktopDir = resolve(here, "..");
const repo = resolve(desktopDir, "..", "..");
const webDir = join(repo, "apps", "web");
const install = process.argv.includes("--install");
const name = "Strategy Lab";
const arch = process.arch;

const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: "inherit", ...opts });
const step = (msg) => console.log(`\n▸ ${msg}`);

if (process.platform !== "darwin") {
  console.error("This builds a Mac app, so it has to run on a Mac.");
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

// 1. Icon: render assets/icon.svg into the sizes macOS wants.
step("Making the app icon");
const buildDir = join(desktopDir, "build");
const iconset = join(buildDir, "icon.iconset");
rmSync(buildDir, { recursive: true, force: true });
mkdirSync(iconset, { recursive: true });
run("qlmanage", ["-t", "-s", "1024", "-o", buildDir, join(desktopDir, "assets", "icon.svg")], {
  stdio: "ignore",
});
const master = join(buildDir, "icon.svg.png");
for (const size of [16, 32, 128, 256, 512]) {
  run(
    "sips",
    ["-z", `${size}`, `${size}`, master, "--out", join(iconset, `icon_${size}x${size}.png`)],
    { stdio: "ignore" },
  );
  run(
    "sips",
    [
      "-z",
      `${size * 2}`,
      `${size * 2}`,
      master,
      "--out",
      join(iconset, `icon_${size}x${size}@2x.png`),
    ],
    {
      stdio: "ignore",
    },
  );
}
const icns = join(buildDir, "icon.icns");
run("iconutil", ["-c", "icns", iconset, "-o", icns]);

// 2. Tell the app where the code lives.
writeFileSync(join(desktopDir, "app-config.json"), JSON.stringify({ repo }, null, 2) + "\n");

// 3. Build the web app now, so the first launch is quick.
step("Building the web app (about a minute)");
run(process.execPath, [join(repo, "node_modules", "next", "dist", "bin", "next"), "build"], {
  cwd: webDir,
  env: { ...process.env, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1" },
});
const head = execFileSync("git", ["-C", repo, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
writeFileSync(join(webDir, ".next", "strategy-lab-app-build.txt"), head);

// 4. Wrap it as a .app.
step(`Packaging ${name}.app (Electron ${electronVersion}, ${arch})`);
const outDir = join(desktopDir, "dist");
const [appDir] = await packager({
  dir: desktopDir,
  out: outDir,
  name,
  executableName: name,
  platform: "darwin",
  arch,
  electronVersion,
  icon: icns,
  appBundleId: "local.strategy-lab.app",
  appCategoryType: "public.app-category.finance",
  appVersion: JSON.parse(readFileSync(join(desktopDir, "package.json"), "utf8")).version,
  overwrite: true,
  asar: false,
  prune: false,
  // Only main.cjs, loading.html, package.json and app-config.json go in the app.
  ignore: [/^\/(node_modules|dist|build|scripts|assets)(\/|$)/, /^\/README\.md$/],
});
const appPath = join(appDir, `${name}.app`);

// 5. Ad-hoc sign: Apple Silicon won't open an app with a broken signature, and
//    packaging changes Electron's files. No Apple developer account needed.
step("Signing for this Mac");
run("codesign", ["--force", "--deep", "--sign", "-", appPath]);
console.log(`\nBuilt: ${appPath}`);

// 6. Install.
if (install) {
  step("Installing into /Applications");
  try {
    execFileSync(
      "osascript",
      ["-e", `if application "${name}" is running then tell application "${name}" to quit`],
      {
        stdio: "ignore",
      },
    );
    // Give it a moment to stop the server and worker.
    for (let i = 0; i < 20; i++) {
      try {
        execFileSync("pgrep", ["-f", `/Applications/${name}.app/Contents/MacOS/`], {
          stdio: "ignore",
        });
        await new Promise((r) => setTimeout(r, 500));
      } catch {
        break;
      }
    }
  } catch {
    // wasn't running
  }
  const target = `/Applications/${name}.app`;
  if (existsSync(target)) rmSync(target, { recursive: true, force: true });
  cpSync(appPath, target, { recursive: true, verbatimSymlinks: true });
  console.log(
    `Installed: ${target}\nOpen it from Launchpad, Spotlight, or the Applications folder.`,
  );
}

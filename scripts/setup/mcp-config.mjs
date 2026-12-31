#!/usr/bin/env node
// Connects Strategy Lab to Claude Desktop and Claude Code as an MCP server.
//
//   npm run mcp:config               show what to add, with this computer's paths filled in
//   npm run mcp:config -- --install  add it to Claude Desktop's settings file for you (keeps a backup)
//
// Plain Node, no dependencies. Guide: docs/setup/claude-mcp.md.

import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, posix, resolve, win32 } from "node:path";
import { fileURLToPath } from "node:url";

export const SERVER_NAME = "strategy-lab";

/** Where Claude Desktop keeps its settings on each system. */
export function desktopConfigPath(
  platform = process.platform,
  env = process.env,
  home = homedir(),
) {
  // Paths for the system asked about, whatever this one is (tests run everywhere).
  const join = platform === "win32" ? win32.join : posix.join;
  if (platform === "darwin")
    return join(home, "Library", "Application Support", "Claude", "claude_desktop_config.json");
  if (platform === "win32")
    return join(
      env.APPDATA ?? join(home, "AppData", "Roaming"),
      "Claude",
      "claude_desktop_config.json",
    );
  return join(env.XDG_CONFIG_HOME ?? join(home, ".config"), "Claude", "claude_desktop_config.json");
}

/**
 * Homebrew runs Node from a versioned folder (/opt/homebrew/Cellar/node/26.1.0/bin)
 * that disappears on the next `brew upgrade node`. Use Homebrew's stable bin folder
 * instead when it has npm, so the Claude Desktop entry keeps working.
 */
export function stableNodeBin(nodeBin, exists = existsSync) {
  const m = /^(.*)\/Cellar\/node(?:@[\w.]+)?\/[^/]+\/bin\/?$/.exec(nodeBin);
  if (!m) return nodeBin;
  const stable = posix.join(m[1], "bin");
  return exists(posix.join(stable, "npm")) ? stable : nodeBin;
}

/**
 * The server entry, with full paths: Claude Desktop starts it without your
 * shell's PATH, so it can't rely on finding node or npm by name.
 */
export function serverEntry({ repo, nodeBin, platform = process.platform }) {
  const win = platform === "win32";
  const sep = win ? ";" : ":";
  const npm = (win ? win32 : posix).join(nodeBin, win ? "npm.cmd" : "npm");
  const basePath = win ? "C:\\Windows\\System32" : "/usr/bin:/bin";
  return {
    command: npm,
    args: ["run", "--silent", "--prefix", repo, "mcp"],
    env: { PATH: `${nodeBin}${sep}${basePath}` },
  };
}

/** Adds (or replaces) the Strategy Lab entry in Claude Desktop's settings text, keeping everything else. */
export function mergeDesktopConfig(text, entry) {
  let config = {};
  if (text && text.trim()) {
    config = JSON.parse(text);
    if (!config || typeof config !== "object" || Array.isArray(config))
      throw new Error("Claude Desktop's settings file isn't a JSON object.");
  }
  const servers =
    config.mcpServers && typeof config.mcpServers === "object" ? config.mcpServers : {};
  return `${JSON.stringify({ ...config, mcpServers: { ...servers, [SERVER_NAME]: entry } }, null, 2)}\n`;
}

/** The Claude Code command that adds it for every folder (user scope). */
export function claudeCodeCommand(entry) {
  const q = (s) => (/^[\w./:@%+=,-]+$/.test(s) ? s : `'${s.replaceAll("'", "'\\''")}'`);
  return `claude mcp add --scope user ${SERVER_NAME} -e PATH=${q(entry.env.PATH)} -- ${[entry.command, ...entry.args].map(q).join(" ")}`;
}

function main() {
  const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
  const entry = serverEntry({ repo, nodeBin: stableNodeBin(dirname(process.execPath)) });
  const configPath = desktopConfigPath();
  const install = process.argv.includes("--install");

  console.log(
    "\nStrategy Lab as an MCP server: lets Claude look things up in your app and run backtests.",
  );
  console.log("It reads your Strategy Lab data and can queue backtests. It can't place trades.\n");

  if (install) {
    const before = existsSync(configPath) ? readFileSync(configPath, "utf8") : "";
    let next;
    try {
      next = mergeDesktopConfig(before, entry);
    } catch (e) {
      console.error(`Couldn't read ${configPath}: ${e.message}`);
      console.error("Fix or move that file, then run this again. Nothing was changed.");
      process.exit(1);
    }
    mkdirSync(dirname(configPath), { recursive: true });
    if (before) {
      const backup = `${configPath}.backup-${Date.now()}`;
      copyFileSync(configPath, backup);
      console.log(`Saved a copy of your old Claude Desktop settings: ${backup}`);
    }
    writeFileSync(configPath, next);
    console.log(`Added "${SERVER_NAME}" to ${configPath}`);
    console.log("Quit Claude Desktop completely (Cmd-Q on a Mac) and open it again to load it.\n");
  } else {
    console.log('Claude Desktop: add this inside "mcpServers" in');
    console.log(`  ${configPath}`);
    console.log("(or run `npm run mcp:config -- --install` to have it added for you):\n");
    console.log(JSON.stringify({ [SERVER_NAME]: entry }, null, 2));
    console.log("");
  }

  console.log(
    "Claude Code: inside this folder it's already set up (.mcp.json). To use it from any folder:\n",
  );
  console.log(`  ${claudeCodeCommand(entry)}\n`);
  console.log("Guide: docs/setup/claude-mcp.md");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();

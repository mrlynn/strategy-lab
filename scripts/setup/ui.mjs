// Terminal prompts for the setup wizard: plain Node, no dependencies.

import { spawn, spawnSync } from "node:child_process";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";

const tty = Boolean(process.stdout.isTTY) && !process.env.NO_COLOR;
const paint = (code) => (s) => (tty ? `\x1b[${code}m${s}\x1b[0m` : String(s));
export const c = {
  bold: paint("1"),
  dim: paint("2"),
  green: paint("32"),
  red: paint("31"),
  yellow: paint("33"),
  cyan: paint("36"),
};

export const say = (s = "") => console.log(s);
export const ok = (s) => say(`  ${c.green("✓")} ${s}`);
export const bad = (s) => say(`  ${c.red("✗")} ${s}`);
export const warn = (s) => say(`  ${c.yellow("!")} ${s}`);
export const info = (s) => say(`  ${c.dim("·")} ${s}`);

/** Print a numbered step heading. */
export function heading(n, total, title) {
  say("");
  say(c.bold(c.cyan(`── Step ${n} of ${total}: ${title} `.padEnd(72, "─"))));
}

/** Show the result of a check from checks.mjs. */
export function report(label, result) {
  if (result.ok === true) ok(`${label}: ${result.detail}`);
  else if (result.ok === false) bad(`${label}: ${result.detail}`);
  else warn(`${label}: ${result.detail}`);
}

let muted = false;
const output = new Writable({
  write(chunk, enc, cb) {
    if (!muted) process.stdout.write(chunk, enc);
    cb();
  },
});
let rl;
function lineReader() {
  rl ??= createInterface({ input: process.stdin, output, terminal: Boolean(process.stdin.isTTY) });
  return rl;
}

export function closePrompts() {
  rl?.close();
  rl = undefined;
}

function question(prompt, { secret = false } = {}) {
  return new Promise((resolve) => {
    const r = lineReader();
    r.question(prompt, (answer) => {
      if (secret) {
        muted = false;
        process.stdout.write("\n");
      }
      resolve(answer.trim());
    });
    // The prompt is written first, then typing is hidden.
    if (secret) muted = true;
  });
}

/**
 * Ask for a value. Enter keeps `current` (shown masked when secret). Returns
 * the new value, or `current` if Enter was pressed.
 */
export async function ask(label, { current, secret = false, hint, fallback } = {}) {
  if (hint) info(hint);
  let suffix = "";
  if (current) suffix = c.dim(` [Enter keeps ${secret ? maskShort(current) : current}]`);
  else if (fallback) suffix = c.dim(` [${fallback}]`);
  const answer = await question(
    `  ${label}${suffix}${secret ? c.dim(" (typing is hidden)") : ""}: `,
    {
      secret,
    },
  );
  if (!answer) return current || fallback || "";
  return answer;
}

function maskShort(v) {
  return v.length <= 8 ? "•".repeat(v.length) : `…${v.slice(-4)}`;
}

/** Yes/no question. */
export async function confirm(label, defaultYes = true) {
  for (;;) {
    const a = (
      await question(`  ${label} ${c.dim(defaultYes ? "[Y/n]" : "[y/N]")} `)
    ).toLowerCase();
    if (!a) return defaultYes;
    if (["y", "yes"].includes(a)) return true;
    if (["n", "no"].includes(a)) return false;
  }
}

/** Pick one of a few options by number. Returns the option's value. */
export async function choose(label, options, defaultIndex = 0) {
  say(`  ${label}`);
  options.forEach((o, i) => say(`    ${c.bold(String(i + 1))}. ${o.label}`));
  for (;;) {
    const a = await question(`  Choose 1-${options.length} ${c.dim(`[${defaultIndex + 1}]`)}: `);
    if (!a) return options[defaultIndex].value;
    const i = Number(a) - 1;
    if (Number.isInteger(i) && options[i]) return options[i].value;
  }
}

/** Open a web page in the default browser (macOS, Linux, Windows). */
export function openUrl(url) {
  const cmd =
    process.platform === "darwin" ? "open" : process.platform === "win32" ? "explorer" : "xdg-open";
  try {
    spawn(cmd, [url], { stdio: "ignore", detached: true }).unref();
  } catch {
    // Printing the link is enough.
  }
}

/** Offer to open a page, always printing the link too. */
export async function offerPage(what, url) {
  info(`${what}: ${c.cyan(url)}`);
  if (process.stdout.isTTY && (await confirm("Open it in your browser now?", true))) openUrl(url);
}

/** Is a command on PATH? */
export function has(cmd) {
  const r = spawnSync(process.platform === "win32" ? "where" : "which", [cmd], { stdio: "ignore" });
  return r.status === 0;
}

/** Run a command with its output shown. Resolves to the exit code. */
export function run(cmd, args, opts = {}) {
  say(c.dim(`  $ ${[cmd, ...args].join(" ")}`));
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { stdio: "inherit", ...opts });
    child.on("error", () => resolve(127));
    child.on("exit", (code) => resolve(code ?? 1));
  });
}

/** Run a command quietly and return its trimmed output, or "" on failure. */
export function capture(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  return r.status === 0 ? r.stdout.trim() : "";
}

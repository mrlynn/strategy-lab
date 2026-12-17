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

export const isWindows = process.platform === "win32";

/** Open a web page in the default browser (macOS, Linux, Windows). */
export function openUrl(url) {
  const [cmd, args] =
    process.platform === "darwin"
      ? ["open", [url]]
      : isWindows
        ? ["rundll32", ["url.dll,FileProtocolHandler", url]]
        : ["xdg-open", [url]];
  try {
    const child = spawn(cmd, args, { stdio: "ignore", detached: true });
    child.on("error", () => {}); // no browser opener: the printed link is enough
    child.unref();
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
  const r = spawnSync(isWindows ? "where" : "which", [cmd], { stdio: "ignore" });
  return r.status === 0;
}

/**
 * On Windows, npm, npx and many other tools are .cmd files, which Node can
 * only start through the shell. Quote each argument for cmd.exe.
 */
function viaShell(cmd, args) {
  if (!isWindows) return [cmd, args, {}];
  const quote = (a) => (/^[\w\-.:/\\=@+,]+$/.test(a) ? a : `"${a.replace(/"/g, '""')}"`);
  return [[cmd, ...args].map(quote).join(" "), [], { shell: true }];
}

/** Run a command with its output shown. Resolves to the exit code. */
export function run(cmd, args, opts = {}) {
  say(c.dim(`  $ ${[cmd, ...args].join(" ")}`));
  const [file, argv, extra] = viaShell(cmd, args);
  // Let go of the keyboard first, or the wizard and the command would both read
  // it: a password typed for sudo would lose letters and show on screen.
  closePrompts();
  // The automated test pipes the answers in; those are for the wizard only (and
  // on Windows, a command sharing a pipe the wizard is reading never starts).
  const stdin = process.stdin.isTTY ? "inherit" : "ignore";
  return new Promise((resolve) => {
    const child = spawn(file, argv, { stdio: [stdin, "inherit", "inherit"], ...extra, ...opts });
    child.on("error", () => resolve(127));
    child.on("exit", (code) => resolve(code ?? 1));
  });
}

/** Run a command quietly and return its trimmed output, or "" on failure. */
export function capture(cmd, args) {
  const [file, argv, extra] = viaShell(cmd, args);
  const r = spawnSync(file, argv, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
    ...extra,
  });
  return r.status === 0 ? r.stdout.trim() : "";
}

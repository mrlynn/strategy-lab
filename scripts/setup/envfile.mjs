// Reading and writing .env.local without losing comments, order or values the
// wizard doesn't know about. Plain Node, no dependencies, so it runs before
// `npm install`.

import { parseEnv as utilParseEnv } from "node:util";

/** Parse an env file exactly as Node's process.loadEnvFile (used by the app) reads it. */
export function parseEnv(text) {
  return { ...utilParseEnv(text) };
}

/**
 * Write a value so that Node reads it back unchanged. Node's env parser has no
 * escapes, so pick a quote character the value doesn't contain.
 */
export function formatValue(value) {
  const v = String(value).replace(/[\r\n]+/g, "");
  if (v === "") return "";
  if (/^[A-Za-z0-9_\-.:/@+=,~%]+$/.test(v)) return v;
  if (!v.includes("'")) return `'${v}'`;
  if (!v.includes('"') && !v.includes("\\n")) return `"${v}"`;
  if (!v.includes("`")) return `\`${v}\``;
  throw new Error("A value can't contain all three quote characters ' \" and `");
}

/**
 * Apply updates to an env file's text. A key that already has a line (set, or
 * commented out like `# AI_MODEL=...` in .env.example) is rewritten in place;
 * anything else is appended at the end. `undefined` leaves a key alone, and an
 * empty string clears it.
 */
export function mergeEnv(text, updates) {
  const lines = text.split(/\r?\n/);
  if (lines.at(-1) === "") lines.pop();
  const done = new Set();
  const entries = Object.entries(updates).filter(([, v]) => v !== undefined);
  const wanted = new Map(entries);

  // Pass 1: live lines.
  for (let i = 0; i < lines.length; i++) {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(lines[i]);
    if (!m || !wanted.has(m[1])) continue;
    if (done.has(m[1])) {
      lines[i] = `# ${lines[i]}  (duplicate, replaced by setup)`;
      continue;
    }
    lines[i] = `${m[1]}=${formatValue(wanted.get(m[1]))}`;
    done.add(m[1]);
  }
  // Pass 2: commented-out placeholders, for keys that are being set to something.
  for (let i = 0; i < lines.length; i++) {
    const m = /^\s*#\s*([A-Z_][A-Z0-9_]*)=/.exec(lines[i]);
    if (!m || !wanted.has(m[1]) || done.has(m[1]) || wanted.get(m[1]) === "") continue;
    lines[i] = `${m[1]}=${formatValue(wanted.get(m[1]))}`;
    done.add(m[1]);
  }
  const rest = entries.filter(([k, v]) => !done.has(k) && v !== "");
  if (rest.length) {
    lines.push("", "# Added by npm run setup");
    for (const [k, v] of rest) lines.push(`${k}=${formatValue(v)}`);
  }
  return `${lines.join("\n")}\n`;
}

/** "sk-abc...wxyz" style hint that never shows the whole secret. */
export function mask(value) {
  if (!value) return "(not set)";
  const v = String(value);
  if (v.length <= 8) return "•".repeat(v.length);
  return `${v.slice(0, 3)}…${v.slice(-4)}`;
}

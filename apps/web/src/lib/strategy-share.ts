import { validateStrategy, type Issue } from "@strategy-lab/engine";
import type { StrategySpec } from "@strategy-lab/shared";

/**
 * Sharing a strategy without hosting anything.
 *
 * A shared strategy is a small JSON document: the rules, a name and (only if
 * the sender ticks the box) their notes. It travels as a file, as a short
 * "share code", or as a link to the recipient's own app with the code after
 * the `#`. The part after `#` never leaves the browser, so opening the link
 * sends the strategy to nobody, not even the recipient's own server.
 *
 * What is never included: database ids, version history, change notes, runs,
 * results, dates, holdings, settings, and the sender's starting money (it is
 * replaced with a neutral amount; the importer's own Settings take over).
 *
 * Everything that comes in is treated as untrusted: size-capped before and
 * after unzipping, rebuilt from plain JSON values only, limited in depth and
 * key names, cut down to the known top-level parts, and then put through the
 * same validator the editor and the worker use.
 */

export const SHARE_KIND = "strategy-lab/strategy";
export const SHARE_FORMAT_VERSION = 1;
/** Prefix of a share code: format 1, deflate + base64url. */
export const CODE_PREFIX = "SL1.";
/** The starting money every shared strategy carries instead of the sender's own. */
export const NEUTRAL_STARTING_MONEY = 10_000;
/** The app's usual address on the recipient's computer (`npm run dev`). */
export const DEFAULT_APP_ORIGIN = "http://localhost:3000";

const MAX_JSON_BYTES = 32 * 1024;
const MAX_CODE_CHARS = 48 * 1024;
const MAX_DEPTH = 14;
const MAX_ARRAY = 100;
const MAX_KEYS = 100;
const MAX_STRING = 200;
const MAX_NAME = 80;
const MAX_NOTES = 1000;
const KEY_RE = /^[A-Za-z_][A-Za-z0-9_]{0,47}$/;
const SPEC_KEYS = [
  "schemaVersion",
  "universe",
  "parameters",
  "indicators",
  "rules",
  "sizing",
  "portfolio",
  "stops",
  "costs",
  "execution",
  "benchmark",
] as const;

export interface SharedStrategy {
  strategyLab: typeof SHARE_KIND;
  formatVersion: typeof SHARE_FORMAT_VERSION;
  name: string;
  notes?: string;
  spec: StrategySpec;
}

export type ImportResult =
  | { ok: true; strategy: SharedStrategy; warnings: Issue[] }
  | { ok: false; error: string; problems?: Issue[] };

// ---------- Building what gets shared ----------

/** The shareable document: rules + name (+ notes if asked), nothing else. */
export function toShared(input: {
  name: string;
  notes?: string;
  includeNotes?: boolean;
  spec: StrategySpec;
}): SharedStrategy {
  const spec = pickSpec(
    input.spec as unknown as Record<string, unknown>,
  ) as unknown as StrategySpec;
  const notes = input.includeNotes ? cleanText(input.notes ?? "", MAX_NOTES) : "";
  return {
    strategyLab: SHARE_KIND,
    formatVersion: SHARE_FORMAT_VERSION,
    name: cleanText(input.name, MAX_NAME) || "Shared strategy",
    ...(notes ? { notes } : {}),
    spec: {
      ...spec,
      portfolio: { ...spec.portfolio, initialCapital: NEUTRAL_STARTING_MONEY },
    },
  };
}

/** Pretty JSON for the downloaded file. */
export function toFileText(s: SharedStrategy): string {
  return `${JSON.stringify(s, null, 2)}\n`;
}

/** "golden-cross.strategy.json" */
export function fileNameFor(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `${slug || "strategy"}.strategy.json`;
}

export async function toShareCode(s: SharedStrategy): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(s));
  return CODE_PREFIX + toBase64Url(await deflate(bytes));
}

export function shareLink(code: string, origin: string = DEFAULT_APP_ORIGIN): string {
  return `${origin.replace(/\/+$/, "")}/strategies/import#${code}`;
}

/**
 * The origin to put in links: this app's own address when it is the usual
 * local one, otherwise the default. A phone or Tailscale address is this
 * computer's, not the recipient's.
 */
export function linkOrigin(current: string): string {
  try {
    const u = new URL(current);
    if (u.hostname === "localhost" || u.hostname === "127.0.0.1")
      return `http://localhost:${u.port || "80"}`.replace(/:80$/, "");
  } catch {
    /* fall through */
  }
  return DEFAULT_APP_ORIGIN;
}

// ---------- Reading what someone shared ----------

/**
 * Read a share link, a share code, the downloaded file's text, or a bare
 * strategy JSON. Never throws; problems come back in plain words.
 */
export async function readShared(rawInput: string): Promise<ImportResult> {
  const input = rawInput.trim();
  if (!input) return { ok: false, error: "Paste a link, a share code, or the file's text first." };
  if (input.length > MAX_CODE_CHARS + 200)
    return {
      ok: false,
      error: "That's far bigger than any shared strategy. Check what was pasted.",
    };

  let json: string;
  if (input.startsWith("{")) json = input;
  else {
    const code = extractCode(input);
    if (!code)
      return {
        ok: false,
        error:
          "That doesn't look like a Strategy Lab link or share code. A share code starts with SL1.",
      };
    try {
      json = new TextDecoder("utf-8", { fatal: true }).decode(
        await inflate(fromBase64Url(code.slice(CODE_PREFIX.length)), MAX_JSON_BYTES),
      );
    } catch (e) {
      return {
        ok: false,
        error:
          e instanceof TooBig
            ? "That share code unpacks to something far bigger than a strategy, so it was refused."
            : "That share code is damaged or incomplete. Ask for the link again, or for the file.",
      };
    }
  }
  if (new TextEncoder().encode(json).length > MAX_JSON_BYTES)
    return { ok: false, error: "That's far bigger than any shared strategy, so it was refused." };

  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { ok: false, error: "The text isn't valid JSON. Check it was copied in full." };
  }
  return checkShared(parsed);
}

/** Check an already-parsed value. Exported for tests and the file picker. */
export function checkShared(parsed: unknown): ImportResult {
  let clean: unknown;
  try {
    clean = plainJson(parsed, 0);
  } catch (e) {
    return { ok: false, error: e instanceof Unsafe ? e.message : "The strategy couldn't be read." };
  }
  if (!isObj(clean)) return { ok: false, error: "A strategy has to be a JSON object." };

  let name = "Shared strategy";
  let notes = "";
  let rawSpec: Record<string, unknown>;
  if ("strategyLab" in clean || "spec" in clean) {
    if (clean.strategyLab !== SHARE_KIND)
      return { ok: false, error: "This file isn't a Strategy Lab strategy." };
    if (clean.formatVersion !== SHARE_FORMAT_VERSION)
      return {
        ok: false,
        error:
          "This strategy was shared from a newer Strategy Lab. Update the app (git pull), then try again.",
      };
    if (!isObj(clean.spec)) return { ok: false, error: "The file has no rules in it." };
    rawSpec = clean.spec;
    if (typeof clean.name === "string") name = cleanText(clean.name, MAX_NAME) || name;
    if (typeof clean.notes === "string") notes = cleanText(clean.notes, MAX_NOTES);
  } else rawSpec = clean; // a bare strategy JSON, as in the editor's JSON tab

  const spec = pickSpec(rawSpec);
  const check = validateStrategy(spec);
  if (!check.ok)
    return {
      ok: false,
      error: "The rules in it have problems, so they can't be opened:",
      problems: check.errors,
    };
  return {
    ok: true,
    strategy: {
      strategyLab: SHARE_KIND,
      formatVersion: SHARE_FORMAT_VERSION,
      name,
      ...(notes ? { notes } : {}),
      spec: spec as unknown as StrategySpec,
    },
    warnings: check.warnings,
  };
}

/** The code inside a link (after `#` or `?s=`) or the code itself. */
export function extractCode(input: string): string | null {
  let s = input.trim();
  const hash = s.indexOf("#");
  if (hash >= 0) s = s.slice(hash + 1);
  else {
    const m = /[?&]s=([^&\s]+)/.exec(s);
    if (m?.[1]) s = m[1];
  }
  try {
    s = decodeURIComponent(s);
  } catch {
    /* keep as is */
  }
  s = s.replace(/\s+/g, "");
  return s.startsWith(CODE_PREFIX) && /^[A-Za-z0-9_-]+$/.test(s.slice(CODE_PREFIX.length))
    ? s
    : null;
}

// ---------- Safety helpers ----------

class Unsafe extends Error {}
class TooBig extends Error {}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Rebuild a value from plain JSON parts only: no odd key names (so nothing
 * like "$where" or "__proto__" reaches MongoDB or an object), bounded depth,
 * lengths and counts, finite numbers.
 */
function plainJson(v: unknown, depth: number): unknown {
  if (depth > MAX_DEPTH) throw new Unsafe("The strategy is nested far too deeply to be real.");
  if (v === null || typeof v === "boolean") return v;
  if (typeof v === "number") {
    if (!Number.isFinite(v)) throw new Unsafe("The strategy has a number that isn't a number.");
    return v;
  }
  if (typeof v === "string") {
    if (v.length > MAX_STRING) throw new Unsafe("The strategy has a text value that's too long.");
    return v;
  }
  if (Array.isArray(v)) {
    if (v.length > MAX_ARRAY) throw new Unsafe("The strategy has a list that's too long.");
    return v.map((x) => plainJson(x, depth + 1));
  }
  if (typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype) {
    const entries = Object.entries(v as Record<string, unknown>);
    if (entries.length > MAX_KEYS) throw new Unsafe("The strategy has too many parts.");
    const out: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
    for (const [k, x] of entries) {
      if (!KEY_RE.test(k) || k === "__proto__" || k === "constructor" || k === "prototype")
        throw new Unsafe(`The strategy has a part named "${k.slice(0, 40)}", which isn't allowed.`);
      out[k] = plainJson(x, depth + 1);
    }
    return { ...out };
  }
  throw new Unsafe("The strategy has something in it that isn't plain JSON.");
}

/** Only the known top-level parts of a strategy; anything else is dropped. */
function pickSpec(raw: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of SPEC_KEYS) if (raw[k] !== undefined) out[k] = raw[k];
  return out;
}

/** One line (or a few, for notes) of printable text, trimmed and capped. */
function cleanText(s: string, max: number): string {
  return (
    s
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0009\u000B-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
      .slice(0, max)
  );
}

// ---------- Encoding ----------

async function deflate(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytes as BlobPart])
    .stream()
    .pipeThrough(new CompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Unzip, but stop as soon as the output passes `limit` bytes (no zip bombs). */
async function inflate(bytes: Uint8Array, limit: number): Promise<Uint8Array> {
  const reader = new Blob([bytes as BlobPart])
    .stream()
    .pipeThrough(new DecompressionStream("deflate-raw"))
    .getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > limit) {
      await reader.cancel();
      throw new TooBig();
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(s: string): Uint8Array {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

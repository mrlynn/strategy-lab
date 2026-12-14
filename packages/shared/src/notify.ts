/**
 * Phone alerts and phone access: the settings, and the pure helpers that turn
 * an in-app alert into a one-line phone message. Nothing here sends anything;
 * the worker and the Settings test button do that (packages/db notify-send).
 *
 * The rule for every message: one short line, no account details, and with
 * "hide dollar amounts" on, no dollar figures at all.
 */

export type NotifyKind = "alert" | "rule" | "signal" | "loss-limit";

export interface NotifySettings {
  /** The main switch. Off until you turn it on. */
  on: boolean;
  /** Messages on a Mac: an iMessage to your own phone number or Apple ID. */
  imessage: { on: boolean; to: string };
  /** ntfy: a free push app. The server can be ntfy.sh or one you run yourself. */
  ntfy: { on: boolean; server: string; topic: string };
  /** Which kinds of alert reach the phone. */
  what: { alerts: boolean; rules: boolean; signals: boolean; lossLimit: boolean };
  /** Replace every dollar figure with "$•••". */
  hideAmounts: boolean;
  /** Hold messages from 10 PM to 7 AM (this computer's time) and send them in the morning. */
  quietAtNight: boolean;
  /** Add the app's phone address to each message (only when phone access is on). */
  addLink: boolean;
  /** The most messages in any hour. Extra ones are bundled into the next message. */
  maxPerHour: number;
}

export interface PhoneSettings {
  /** Let phones on your own network (or your Tailscale network) open the app. */
  on: boolean;
  /** The port the phone address uses. */
  port: number;
  /** Bumped by "Sign out every phone": older phone sign-ins stop working. */
  pairGen: number;
}

export const DEFAULT_NOTIFY: NotifySettings = {
  on: false,
  imessage: { on: false, to: "" },
  ntfy: { on: false, server: "https://ntfy.sh", topic: "" },
  what: { alerts: true, rules: true, signals: true, lossLimit: true },
  hideAmounts: false,
  quietAtNight: true,
  addLink: true,
  maxPerHour: 12,
};

export const DEFAULT_PHONE: PhoneSettings = { on: false, port: 3100, pairGen: 0 };

export const MAX_PER_HOUR_CHOICES = [4, 6, 12, 30] as const;

const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

/**
 * A phone number (digits, spaces, dashes, brackets, an optional +) or an
 * email address. Anything else gives "". Used as an AppleScript argument, never
 * pasted into a script, but checked anyway.
 */
export function cleanHandle(v: unknown): string {
  if (typeof v !== "string") return "";
  const s = v.trim();
  if (/^[^\s@"\\]{1,64}@[^\s@"\\]{1,190}\.[a-z]{2,}$/i.test(s)) return s.toLowerCase();
  if (/^\+?[\d\s().-]{7,24}$/.test(s)) {
    const digits = s.replace(/[^\d]/g, "");
    if (digits.length < 7 || digits.length > 15) return "";
    return (s.startsWith("+") ? "+" : "") + digits;
  }
  return "";
}

/** An http(s) server address without a trailing slash, or the default. */
export function cleanNtfyServer(v: unknown): string {
  if (typeof v !== "string") return DEFAULT_NOTIFY.ntfy.server;
  // scheme://host[:port][/path], no user name, query or fragment.
  const m = /^(https?):\/\/([a-z0-9.-]+|\[[0-9a-f:]+\])(:\d{1,5})?(\/[\w./-]*)?$/i.exec(v.trim());
  if (!m) return DEFAULT_NOTIFY.ntfy.server;
  const path = (m[4] ?? "").replace(/\/+$/, "");
  return `${m[1]!.toLowerCase()}://${m[2]!.toLowerCase()}${m[3] ?? ""}${path}`;
}

/** ntfy topics are letters, digits, - and _, up to 64. */
export function cleanNtfyTopic(v: unknown): string {
  return typeof v === "string" && /^[\w-]{1,64}$/.test(v.trim()) ? v.trim() : "";
}

export function cleanNotify(raw: unknown): NotifySettings {
  const r = obj(raw);
  const d = DEFAULT_NOTIFY;
  const im = obj(r.imessage);
  const nt = obj(r.ntfy);
  const w = obj(r.what);
  const max = Number(r.maxPerHour);
  return {
    on: bool(r.on, d.on),
    imessage: { on: bool(im.on, d.imessage.on), to: cleanHandle(im.to) },
    ntfy: {
      on: bool(nt.on, d.ntfy.on),
      server: cleanNtfyServer(nt.server ?? d.ntfy.server),
      topic: cleanNtfyTopic(nt.topic),
    },
    what: {
      alerts: bool(w.alerts, d.what.alerts),
      rules: bool(w.rules, d.what.rules),
      signals: bool(w.signals, d.what.signals),
      lossLimit: bool(w.lossLimit, d.what.lossLimit),
    },
    hideAmounts: bool(r.hideAmounts, d.hideAmounts),
    quietAtNight: bool(r.quietAtNight, d.quietAtNight),
    addLink: bool(r.addLink, d.addLink),
    maxPerHour: (MAX_PER_HOUR_CHOICES as readonly number[]).includes(max) ? max : d.maxPerHour,
  };
}

export function cleanPhone(raw: unknown): PhoneSettings {
  const r = obj(raw);
  const port = Number(r.port);
  const gen = Number(r.pairGen);
  return {
    on: bool(r.on, DEFAULT_PHONE.on),
    port: Number.isInteger(port) && port >= 1024 && port <= 65535 ? port : DEFAULT_PHONE.port,
    pairGen: Number.isInteger(gen) && gen >= 0 ? gen : DEFAULT_PHONE.pairGen,
  };
}

/** Whether any way of sending is switched on and filled in. */
export function notifyChannels(n: NotifySettings, isMac: boolean): ("imessage" | "ntfy")[] {
  const out: ("imessage" | "ntfy")[] = [];
  if (isMac && n.imessage.on && n.imessage.to) out.push("imessage");
  if (n.ntfy.on && n.ntfy.topic) out.push("ntfy");
  return out;
}

/** Whether this kind of alert should reach the phone. */
export function wantsKind(n: NotifySettings, kind: string): boolean {
  switch (kind) {
    case "alert":
      return n.what.alerts;
    case "rule":
      return n.what.rules;
    case "signal":
      return n.what.signals;
    case "loss-limit":
      return n.what.lossLimit;
    default:
      return false;
  }
}

/** "$1,234.56" and "-$12" become "$•••". */
export function hideDollars(text: string): string {
  return text.replace(/-?\$\s?\d[\d,]*(?:\.\d+)?(?:\s?[kKmMbB]\b)?/g, "$•••");
}

/** True from 10 PM to 7 AM, by the given hour (0–23) on this computer's clock. */
export function isQuietHour(hour: number): boolean {
  return hour >= 22 || hour < 7;
}

export interface PhoneEvent {
  kind: string;
  title: string;
  symbol?: string;
}

const MAX_LINE = 180;

function clip(s: string, max = MAX_LINE): string {
  const one = s.replace(/\s+/g, " ").trim();
  return one.length > max ? `${one.slice(0, max - 1).trimEnd()}…` : one;
}

/**
 * The text of one phone message for one or more alerts. A single alert is its
 * title; several become a count and the first few titles. The app's address
 * goes on its own line when there is one, so the phone shows it as a link.
 */
export function phoneMessage(
  events: PhoneEvent[],
  opts: { hideAmounts: boolean; link?: string | null },
): string {
  const fix = (t: string) => clip(opts.hideAmounts ? hideDollars(t) : t);
  let body: string;
  if (events.length === 1) body = fix(events[0]!.title);
  else {
    const shown = events.slice(0, 3).map((e) => fix(e.title).replace(/[.]$/, ""));
    const more = events.length > 3 ? ` (+${events.length - 3} more)` : "";
    body = `${events.length} new alerts: ${shown.join("; ")}${more}`;
  }
  const lines = [`Strategy Lab: ${body}`];
  if (opts.link) lines.push(opts.link);
  return lines.join("\n");
}

/** How many sends are still allowed this hour, given when the recent ones went out. */
export function sendsLeft(sentAt: number[], now: number, maxPerHour: number): number {
  const recent = sentAt.filter((t) => now - t < 60 * 60_000).length;
  return Math.max(0, maxPerHour - recent);
}

// ---------- Phone access: who may connect ----------

/** Turn "::ffff:192.168.1.5" into "192.168.1.5". */
export function plainAddress(addr: string): string {
  const a = addr.trim().toLowerCase();
  return a.startsWith("::ffff:") && a.includes(".") ? a.slice(7) : a;
}

function ipv4(addr: string): number[] | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(addr);
  if (!m) return null;
  const parts = m.slice(1).map(Number);
  return parts.every((p) => p <= 255) ? parts : null;
}

export type NetworkKind = "this-computer" | "home" | "tailscale";

/**
 * Where a connection comes from, or null when it's from the open internet and
 * must be refused: home networks (10.x, 172.16–31.x, 192.168.x, link-local),
 * Tailscale's private range (100.64–127.x) and this computer itself.
 */
export function networkKind(address: string): NetworkKind | null {
  const a = plainAddress(address);
  const v4 = ipv4(a);
  if (v4) {
    const [x, y] = v4 as [number, number, number, number];
    if (x === 127) return "this-computer";
    if (x === 10) return "home";
    if (x === 172 && y >= 16 && y <= 31) return "home";
    if (x === 192 && y === 168) return "home";
    if (x === 169 && y === 254) return "home";
    if (x === 100 && y >= 64 && y <= 127) return "tailscale";
    return null;
  }
  if (!a.includes(":")) return null;
  if (a === "::1") return "this-computer";
  // Tailscale's IPv6 range.
  if (a.startsWith("fd7a:115c:a1e0:")) return "tailscale";
  const first = parseInt(a.split(":")[0] || "0", 16);
  if ((first & 0xfe00) === 0xfc00) return "home"; // fc00::/7, unique local
  if ((first & 0xffc0) === 0xfe80) return "home"; // fe80::/10, link-local
  return null;
}

/**
 * Whether a Host header names this computer in a way a phone would: an IP
 * address, a "name.local" Bonjour name, a Tailscale "name.tailnet.ts.net"
 * name, or a bare one-word name (Tailscale's short names). Any other domain is
 * refused, which stops a web page from pointing its own domain at this
 * computer (a "DNS rebinding" trick) to reach the app.
 */
export function allowedPhoneHost(hostHeader: string | undefined | null): boolean {
  if (!hostHeader) return false;
  const h = hostHeader.trim().toLowerCase();
  let name: string;
  if (h.startsWith("[")) {
    const end = h.indexOf("]");
    if (end < 0) return false;
    name = h.slice(1, end);
    return name.includes(":");
  }
  const m = /^([a-z0-9.-]+)(?::(\d{1,5}))?$/.exec(h);
  if (!m) return false;
  name = m[1]!.replace(/\.$/, "");
  if (ipv4(name)) return true;
  if (!name.includes(".")) return /^[a-z0-9-]{1,63}$/.test(name);
  return name.endsWith(".local") || name.endsWith(".ts.net");
}

import { execFile } from "node:child_process";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { Db } from "mongodb";
import { notifyChannels, type NotifySettings } from "@strategy-lab/shared";
import { COLLECTIONS } from "./collections";

/**
 * Sending phone alerts. Two ways, both chosen in Settings > Notifications:
 *
 * - Messages (Mac only): `osascript` asks the Messages app to send an iMessage
 *   to your own number or Apple ID. Apple carries it, end-to-end encrypted. The
 *   text and the address are passed as arguments, never pasted into the script.
 * - ntfy: one web request to an ntfy server (ntfy.sh, or one you run yourself).
 *   NTFY_TOKEN in .env.local is sent as the password for a private server.
 *
 * Only the one-line message leaves the computer.
 */

const IMESSAGE_SCRIPT = `on run argv
  set theText to item 1 of argv
  set theHandle to item 2 of argv
  tell application "Messages"
    set theService to 1st account whose service type = iMessage
    try
      set theTarget to participant theHandle of theService
    on error
      set theTarget to buddy theHandle of theService
    end try
    send theText to theTarget
  end tell
end run`;

export type SendChannel = "imessage" | "ntfy";

export interface SendResult {
  channel: SendChannel;
  ok: boolean;
  /** Plain words for what went wrong. */
  error?: string;
}

/** Turn osascript's error text into something a person can act on. */
export function explainMessagesError(raw: string): string {
  if (/-1743|not authori[sz]ed|not allowed to send apple events/i.test(raw))
    return "Your Mac blocked it. Open System Settings > Privacy & Security > Automation, find Strategy Lab (or Terminal, if you started the app from there) and turn on Messages. Then try again.";
  if (/-1728|can.t get account|can.t get .*service/i.test(raw))
    return "Messages isn't signed in to iMessage on this Mac. Open Messages, sign in with your Apple ID, then try again.";
  if (/-1700|can.t get participant|can.t get buddy|invalid/i.test(raw))
    return "Messages couldn't find that phone number or Apple ID. Check it, including the country code (like +1).";
  if (/timed out|ETIMEDOUT|killed/i.test(raw))
    return "Messages didn't answer in time. Open the Messages app once, then try again.";
  return `Messages said: ${raw.trim().slice(0, 200)}`;
}

export function sendIMessage(to: string, text: string, timeoutMs = 20_000): Promise<SendResult> {
  if (process.platform !== "darwin")
    return Promise.resolve({
      channel: "imessage",
      ok: false,
      error: "Messages only works when the app runs on a Mac.",
    });
  return new Promise((resolve) => {
    execFile(
      "osascript",
      ["-e", IMESSAGE_SCRIPT, text, to],
      { timeout: timeoutMs },
      (err, _stdout, stderr) => {
        if (err)
          resolve({
            channel: "imessage",
            ok: false,
            error: explainMessagesError(`${stderr || ""} ${err.message}`),
          });
        else resolve({ channel: "imessage", ok: true });
      },
    );
  });
}

export async function sendNtfy(
  server: string,
  topic: string,
  text: string,
  opts: { token?: string | undefined; link?: string | null | undefined; timeoutMs?: number } = {},
): Promise<SendResult> {
  try {
    const headers: Record<string, string> = {
      Title: "Strategy Lab",
      Tags: "chart_with_upwards_trend",
      "Content-Type": "text/plain; charset=utf-8",
    };
    if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
    if (opts.link) headers.Click = opts.link;
    const res = await fetch(`${server}/${encodeURIComponent(topic)}`, {
      method: "POST",
      headers,
      body: text,
      signal: AbortSignal.timeout(opts.timeoutMs ?? 15_000),
    });
    if (res.ok) return { channel: "ntfy", ok: true };
    if (res.status === 401 || res.status === 403)
      return {
        channel: "ntfy",
        ok: false,
        error:
          "The ntfy server wants a password. Put its access token in .env.local as NTFY_TOKEN.",
      };
    if (res.status === 429)
      return {
        channel: "ntfy",
        ok: false,
        error: "The ntfy server says too many messages; it will be tried again later.",
      };
    return { channel: "ntfy", ok: false, error: `The ntfy server answered ${res.status}.` };
  } catch (e) {
    return {
      channel: "ntfy",
      ok: false,
      error: `Couldn't reach the ntfy server (${e instanceof Error ? e.message : String(e)}).`,
    };
  }
}

/** Send one message every switched-on way. */
export async function sendPhoneMessage(
  n: NotifySettings,
  text: string,
  opts: { link?: string | null; ntfyToken?: string | undefined } = {},
): Promise<SendResult[]> {
  const out: SendResult[] = [];
  for (const ch of notifyChannels(n, process.platform === "darwin")) {
    if (ch === "imessage") out.push(await sendIMessage(n.imessage.to, text));
    else
      out.push(
        await sendNtfy(n.ntfy.server, n.ntfy.topic, text, {
          token: opts.ntfyToken,
          link: opts.link,
        }),
      );
  }
  return out;
}

// ---------------------------------------------------------------- what has been sent

/** app_state "notify-state": where the sender has got to, so nothing is sent twice. */
export interface NotifyStateDoc {
  _id: "notify-state";
  /** Alerts up to this time have been dealt with. */
  cursor?: Date;
  /** When recent messages went out (for the hourly limit). */
  sentAt?: Date[];
  lastSentAt?: Date;
  lastText?: string;
  lastError?: { at: Date; message: string } | null;
}

function stateCollection(db: Db) {
  return db.collection<NotifyStateDoc>(COLLECTIONS.appState);
}

export async function getNotifyState(db: Db): Promise<NotifyStateDoc> {
  return (await stateCollection(db).findOne({ _id: "notify-state" })) ?? { _id: "notify-state" };
}

export async function saveNotifyState(
  db: Db,
  patch: Partial<Omit<NotifyStateDoc, "_id">>,
): Promise<void> {
  await stateCollection(db).updateOne({ _id: "notify-state" }, { $set: patch }, { upsert: true });
}

// ---------------------------------------------------------------- pairing a phone

/**
 * app_state "phone-pairing": one short-lived code at a time, shown as a QR
 * code on the computer. Only its hash is stored. Scanning it signs the phone in
 * once; the code is gone after the first use or five minutes.
 */
interface PairingDoc {
  _id: "phone-pairing";
  codeHash: string;
  name: string;
  expiresAt: Date;
}

const PAIR_MS = 5 * 60_000;
const hash = (code: string) => createHash("sha256").update(code).digest("hex");

export async function createPairingCode(
  db: Db,
  name: string,
  now = new Date(),
): Promise<{ code: string; expiresAt: Date }> {
  const code = randomBytes(24).toString("base64url");
  const expiresAt = new Date(now.getTime() + PAIR_MS);
  await db
    .collection<PairingDoc>(COLLECTIONS.appState)
    .replaceOne(
      { _id: "phone-pairing" },
      { codeHash: hash(code), name, expiresAt },
      { upsert: true },
    );
  return { code, expiresAt };
}

/** Uses up the code. Returns the name it was made for, or null if it's wrong or old. */
export async function redeemPairingCode(
  db: Db,
  code: string,
  now = new Date(),
): Promise<{ name: string } | null> {
  if (!/^[\w-]{20,64}$/.test(code)) return null;
  const col = db.collection<PairingDoc>(COLLECTIONS.appState);
  const doc = await col.findOne({ _id: "phone-pairing" });
  if (!doc) return null;
  const a = Buffer.from(doc.codeHash);
  const b = Buffer.from(hash(code));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const del = await col.deleteOne({ _id: "phone-pairing", codeHash: doc.codeHash });
  if (!del.deletedCount || doc.expiresAt.getTime() < now.getTime()) return null;
  return { name: doc.name };
}

export async function cancelPairing(db: Db): Promise<void> {
  await db.collection<PairingDoc>(COLLECTIONS.appState).deleteOne({ _id: "phone-pairing" });
}

/** "Sign out every phone": phone sign-ins made before this stop working. */
export async function signOutPhones(db: Db): Promise<number> {
  const col = db.collection<{ _id: string; settings?: { phone?: { pairGen?: number } } }>(
    COLLECTIONS.appState,
  );
  await col.updateOne(
    { _id: "settings" },
    { $inc: { "settings.phone.pairGen": 1 } },
    { upsert: true },
  );
  const doc = await col.findOne({ _id: "settings" });
  return doc?.settings?.phone?.pairGen ?? 0;
}

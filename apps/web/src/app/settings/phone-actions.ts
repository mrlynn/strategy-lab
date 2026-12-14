"use server";

import {
  createPairingCode,
  getAppSettings,
  phoneAddresses,
  saveNotifyState,
  sendPhoneMessage,
  signOutPhones,
} from "@strategy-lab/db";
import { notifyChannels, phoneMessage } from "@strategy-lab/shared";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import QRCode from "qrcode";
import { getDb } from "@/lib/db";
import { gatewayStatus } from "@/lib/phone/gateway";
import { forgetPhoneAccessCache, viaPhone } from "@/lib/phone/session";
import { requireSession } from "@/lib/session";
import type { ActionOutcome } from "./actions";

const CHANNEL_NAMES = { imessage: "Messages", ntfy: "ntfy" } as const;

/** Settings > Notifications > Send a test message. */
export async function sendTestMessage(): Promise<ActionOutcome> {
  await requireSession();
  const db = getDb();
  const settings = await getAppSettings(db);
  const n = settings.notify;
  const channels = notifyChannels(n, process.platform === "darwin");
  if (!channels.length)
    return {
      ok: false,
      error:
        process.platform === "darwin"
          ? "Turn on Messages or ntfy below and fill it in first."
          : "Turn on ntfy below and fill it in first (Messages works only on a Mac).",
    };
  const first = n.addLink && settings.phone.on ? phoneAddresses(settings.phone.port)[0] : null;
  const link = first ? `${first.url}/alerts` : null;
  const text = phoneMessage(
    [
      {
        kind: "alert",
        title: "Test message. An alert will look like this: NVDA closed above $140.00",
      },
    ],
    { hideAmounts: n.hideAmounts, link },
  );
  const results = await sendPhoneMessage({ ...n, on: true }, text, {
    link,
    ntfyToken: process.env.NTFY_TOKEN?.trim() || undefined,
  });
  const bad = results.filter((r) => !r.ok);
  await saveNotifyState(db, {
    lastText: text,
    ...(results.some((r) => r.ok) ? { lastSentAt: new Date() } : {}),
    lastError: bad.length ? { at: new Date(), message: bad[0]!.error ?? "It didn't send." } : null,
  });
  revalidatePath("/settings/notify");
  if (!bad.length)
    return {
      ok: true,
      message: `Sent with ${results.map((r) => CHANNEL_NAMES[r.channel]).join(" and ")}. Check your phone.`,
    };
  return {
    ok: false,
    error: bad.map((r) => `${CHANNEL_NAMES[r.channel]}: ${r.error}`).join(" "),
  };
}

export type PairOutcome =
  | { ok: true; url: string; svg: string; expiresAt: string; label: string }
  | { ok: false; error: string };

/**
 * Settings > Use on your phone > Pair a phone. Makes a one-time code that
 * works for five minutes, and a QR code of the link with it in.
 */
export async function createPhonePairing(addressIndex = 0): Promise<PairOutcome> {
  const session = await requireSession();
  if (viaPhone(await headers()))
    return { ok: false, error: "Pair a phone from the computer, not from a phone." };
  const { phone } = await getAppSettings(getDb());
  const status = gatewayStatus();
  if (!phone.on || status.state !== "on")
    return { ok: false, error: "Turn on “Let my phone open the app” first." };
  const addresses = phoneAddresses(phone.port);
  const address = addresses[addressIndex] ?? addresses[0];
  if (!address)
    return {
      ok: false,
      error: "This computer doesn't seem to be on a home network or Tailscale right now.",
    };
  const { code, expiresAt } = await createPairingCode(
    getDb(),
    session.user?.name ?? session.user?.email ?? "You",
  );
  const url = `${address.url}/pair?code=${code}`;
  const svg = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
  return { ok: true, url, svg, expiresAt: expiresAt.toISOString(), label: address.label };
}

/** Settings > Use on your phone > Sign out every phone. */
export async function signOutAllPhones(): Promise<ActionOutcome> {
  await requireSession();
  await signOutPhones(getDb());
  forgetPhoneAccessCache();
  revalidatePath("/settings/phone");
  return {
    ok: true,
    message: "Done. Every phone is signed out; pair one again to use it.",
  };
}

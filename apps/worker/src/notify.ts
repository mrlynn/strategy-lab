import type { Db } from "mongodb";
import {
  alertEventsCollection,
  getAppSettings,
  getNotifyState,
  phoneAddresses,
  saveNotifyState,
  sendPhoneMessage,
  type AlertEventDoc,
} from "@strategy-lab/db";
import {
  isQuietHour,
  notifyChannels,
  phoneMessage,
  sendsLeft,
  wantsKind,
  type NotifySettings,
} from "@strategy-lab/shared";

const EVERY_MS = 20_000;
/** Alerts older than this are never sent (the app was off, or the night was long). */
const HOLD_MS = 12 * 60 * 60_000;
/** Up to this many alerts go out one message each; more become one bundled message. */
const SINGLES = 2;

export type Sender = (
  n: NotifySettings,
  text: string,
  link: string | null,
) => Promise<{ ok: boolean; error?: string }[]>;

/**
 * Sends new in-app alerts (price alerts, rule heads-ups, the evening's rule
 * signals, the loss limit) to your phone as one-line messages, the ways chosen
 * in Settings > Notifications. Off until switched on there.
 *
 * It keeps a bookmark (app_state "notify-state") of the newest alert it has
 * dealt with, so a restart never sends anything twice. While the switch is off
 * the bookmark moves along, so turning it on doesn't send a pile of old alerts.
 */
export class PhoneNotifier {
  private timer: ReturnType<typeof setInterval> | null = null;
  private busy = false;

  constructor(
    private readonly db: Db,
    private readonly send: Sender = (n, text, link) =>
      sendPhoneMessage(n, text, { link, ntfyToken: process.env.NTFY_TOKEN?.trim() || undefined }),
    private readonly log: (msg: string) => void = (m) => console.log(`[notify] ${m}`),
    private readonly isMac = process.platform === "darwin",
  ) {}

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => void this.tick(), EVERY_MS);
    void this.tick();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async tick(now = new Date()): Promise<"off" | "quiet" | "nothing" | "held" | "sent"> {
    if (this.busy) return "nothing";
    this.busy = true;
    try {
      return await this.run(now);
    } catch (e) {
      this.log(`failed: ${e instanceof Error ? e.message : String(e)}`);
      return "nothing";
    } finally {
      this.busy = false;
    }
  }

  private async run(now: Date) {
    const settings = await getAppSettings(this.db);
    const n = settings.notify;
    const state = await getNotifyState(this.db);
    if (!n.on || !notifyChannels(n, this.isMac).length || !state.cursor) {
      await saveNotifyState(this.db, { cursor: now });
      return "off";
    }
    if (n.quietAtNight && isQuietHour(now.getHours())) return "quiet";

    const since = new Date(Math.max(state.cursor.getTime(), now.getTime() - HOLD_MS));
    const events: AlertEventDoc[] = await alertEventsCollection(this.db)
      .find({ at: { $gt: since, $lte: now } })
      .sort({ at: 1, _id: 1 })
      .limit(50)
      .toArray();
    if (!events.length) return "nothing";
    const last = events.at(-1)!.at;
    const wanted = events.filter((e) => wantsKind(n, e.kind));
    if (!wanted.length) {
      await saveNotifyState(this.db, { cursor: last });
      return "nothing";
    }

    const sentAt = (state.sentAt ?? []).map((d) => d.getTime());
    const left = sendsLeft(sentAt, now.getTime(), n.maxPerHour);
    if (left === 0) return "held";

    const link =
      (n.addLink && settings.phone.on && phoneAddresses(settings.phone.port)[0]?.url) || "";
    const groups: AlertEventDoc[][] =
      wanted.length <= Math.min(SINGLES, left) ? wanted.map((e) => [e]) : [wanted];
    const errors: string[] = [];
    let lastText = "";
    for (const g of groups) {
      const target = link
        ? `${link}${g.length === 1 && g[0]!.href ? g[0]!.href : "/alerts"}`
        : null;
      const text = phoneMessage(g, { hideAmounts: n.hideAmounts, link: target });
      const results = await this.send(n, text, target);
      for (const r of results) if (!r.ok && r.error) errors.push(r.error);
      sentAt.push(now.getTime());
      lastText = text;
    }
    await saveNotifyState(this.db, {
      cursor: last,
      sentAt: sentAt.filter((t) => now.getTime() - t < 60 * 60_000).map((t) => new Date(t)),
      lastSentAt: now,
      lastText,
      lastError: errors.length ? { at: now, message: errors[0]! } : null,
    });
    if (errors.length) this.log(`sent with problems: ${errors[0]}`);
    else this.log(`sent ${groups.length} message(s) for ${wanted.length} alert(s)`);
    return "sent";
  }
}

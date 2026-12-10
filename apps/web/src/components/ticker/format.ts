import { PHASE_LABEL, type LiveFeedStatus, type LiveQuote } from "@strategy-lab/shared";

export function fmtPrice(x: number) {
  return x.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: x < 1 ? 4 : 2,
  });
}

export function fmtPct(x: number, signed = false) {
  const s = `${Math.abs(x * 100).toFixed(2)}%`;
  return signed ? `${x > 0 ? "+" : x < 0 ? "−" : ""}${s}` : s;
}

export function fmtChange(x: number) {
  return `${x > 0 ? "+" : x < 0 ? "−" : ""}${fmtPrice(Math.abs(x))}`;
}

export const arrowFor = (x: number | null) => (x == null ? "" : x > 0 ? "▲" : x < 0 ? "▼" : "•");

export const toneFor = (x: number | null) =>
  x == null || x === 0 ? "text.secondary" : x > 0 ? "success.main" : "error.main";

export const shortDay = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

/** "Mon 9:30 AM" in the viewer's own time zone, or "9:30 AM" when it's today. */
export function localWhen(ms: number, now = Date.now()) {
  const d = new Date(ms);
  const sameDay = new Date(now).toDateString() === d.toDateString();
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  if (sameDay) return time;
  const tomorrow = new Date(now + 86_400_000).toDateString() === d.toDateString();
  return `${tomorrow ? "tomorrow" : d.toLocaleDateString("en-US", { weekday: "long" })} at ${time}`;
}

export function nyWhen(ms: number) {
  return new Date(ms).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/New_York",
  });
}

/** One sentence a screen reader (and the hover title) can say for a stock. */
export function quoteSentence(q: LiveQuote | undefined, symbol: string, live: boolean): string {
  if (!q || q.price == null) return `${symbol}: prices still downloading`;
  const verb = live && q.time && q.ext == null ? "is at" : "closed at";
  let s = `${symbol} ${verb} $${fmtPrice(q.price)}`;
  if (q.changePct != null)
    s +=
      q.changePct === 0
        ? ", unchanged"
        : `, ${q.changePct > 0 ? "up" : "down"} ${fmtPct(q.changePct)} (${fmtChange(q.change ?? 0)})`;
  s += live && q.time && q.ext == null ? " today" : ` on ${shortDay(q.day)}`;
  if (q.ext)
    s += `. ${q.ext.kind === "pre" ? "Before the market opened" : "After the market closed"}: $${fmtPrice(q.ext.price)}, ${q.ext.changePct >= 0 ? "up" : "down"} ${fmtPct(q.ext.changePct)}`;
  return s + ".";
}

/** Badge text and colour for the market's state. */
export function badgeFor(
  status: LiveFeedStatus | null,
  connected: boolean,
  live: boolean,
): { text: string; tone: "live" | "open" | "ext" | "closed" | "off"; pulse: boolean } {
  if (!live || !status || status.noKeys) return { text: "", tone: "off", pulse: false };
  if (!connected) return { text: "Reconnecting…", tone: "off", pulse: false };
  switch (status.phase) {
    case "open":
      return status.mode === "live"
        ? { text: "Live", tone: "live", pulse: true }
        : { text: "Market open", tone: "open", pulse: false };
    case "pre":
      return { text: PHASE_LABEL.pre, tone: "ext", pulse: status.mode === "live" };
    case "after":
      return { text: PHASE_LABEL.after, tone: "ext", pulse: status.mode === "live" };
    default:
      return { text: "Closed", tone: "closed", pulse: false };
  }
}

/** "4:00 PM New York time", plus "(1:00 PM your time)" when the viewer is elsewhere. */
export function bothZones(ms: number) {
  const ny = nyWhen(ms);
  const local = localWhen(ms);
  return local.endsWith(ny) ? `${ny} New York time` : `${ny} New York time (${local} your time)`;
}

import type { AlertView } from "./chart-types";

/** "Went off Dec 10, 10:42 AM at $151.20" or "Hit Dec 9 at $148.10 (close)". */
export function firedText(a: AlertView): string {
  const usd = (x: number | undefined) => (x == null ? "—" : `$${x.toFixed(2)}`);
  if (a.triggeredAt) {
    const t = new Date(a.triggeredAt).toLocaleString("en-US", {
      timeZone: "America/New_York",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
    return `Went off ${t} at ${usd(a.triggeredClose)}`;
  }
  return `Hit ${a.triggeredDate ?? ""} at ${usd(a.triggeredClose)} (close)`;
}

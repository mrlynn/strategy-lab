/**
 * Post-close schedule for the nightly bar refresh. US equities close at 16:00
 * America/New_York; we wait until 16:30 to give the provider time to settle.
 * Market holidays are not modelled yet: a refresh on a holiday finds no new bar.
 */

const REFRESH_AFTER_MINUTES = 16 * 60 + 30;

/** A day's bar counts as finished once New York time passes 4:30 PM on that day. */
export const DAY_COMPLETE_MINUTES = REFRESH_AFTER_MINUTES;

export interface NyClock {
  date: string; // YYYY-MM-DD
  weekday: number; // 0 = Sunday
  minutes: number; // minutes since midnight
}

export function nyClock(now: Date): NyClock {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    weekday: weekdays.indexOf(get("weekday")),
    minutes: Number(get("hour")) * 60 + Number(get("minute")),
  };
}

/**
 * The trading date to refresh now, or null if it isn't time yet. `after` is the
 * Settings page's start time (minutes after midnight, New York); it never goes
 * earlier than 4:30 PM, when the day's prices have settled.
 */
export function refreshDue(now: Date, after = REFRESH_AFTER_MINUTES): string | null {
  const clock = nyClock(now);
  const isWeekday = clock.weekday >= 1 && clock.weekday <= 5;
  if (!isWeekday || clock.minutes < Math.max(after, REFRESH_AFTER_MINUTES)) return null;
  return clock.date;
}

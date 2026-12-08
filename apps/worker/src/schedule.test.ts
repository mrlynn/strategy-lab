import { describe, expect, it } from "vitest";
import { nyClock, refreshDue } from "./schedule";

describe("refresh schedule", () => {
  it("reads New York time across the UTC date line", () => {
    // 2026-12-08 02:00 UTC is 2026-12-07 21:00 in New York (EST).
    expect(nyClock(new Date("2026-12-08T02:00:00Z"))).toEqual({
      date: "2026-12-07",
      weekday: 1,
      minutes: 21 * 60,
    });
  });

  it("is due on weekdays after 16:30 New York time", () => {
    expect(refreshDue(new Date("2026-12-07T21:29:00Z"))).toBeNull(); // 16:29 EST
    expect(refreshDue(new Date("2026-12-07T21:30:00Z"))).toBe("2026-12-07"); // 16:30 EST
  });

  it("handles daylight saving time", () => {
    // 2026-07-06 is a Monday; 16:30 EDT is 20:30 UTC.
    expect(refreshDue(new Date("2026-07-06T20:29:00Z"))).toBeNull();
    expect(refreshDue(new Date("2026-07-06T20:30:00Z"))).toBe("2026-07-06");
  });

  it("waits for the start time chosen in Settings, never before 16:30", () => {
    // 2026-12-07 19:00 EST is 2026-12-08 00:00 UTC.
    expect(refreshDue(new Date("2026-12-07T23:59:00Z"), 19 * 60)).toBeNull();
    expect(refreshDue(new Date("2026-12-08T00:00:00Z"), 19 * 60)).toBe("2026-12-07");
    expect(refreshDue(new Date("2026-12-07T21:29:00Z"), 9 * 60)).toBeNull();
  });

  it("skips weekends", () => {
    expect(refreshDue(new Date("2026-12-05T23:00:00Z"))).toBeNull(); // Saturday
  });
});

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

  it("moves on to today's close at 16:30 New York time", () => {
    expect(refreshDue(new Date("2026-12-07T21:29:00Z"))).toBe("2026-12-04"); // 16:29 EST, Monday
    expect(refreshDue(new Date("2026-12-07T21:30:00Z"))).toBe("2026-12-07"); // 16:30 EST
  });

  it("handles daylight saving time", () => {
    // 2026-07-06 is a Monday; 16:30 EDT is 20:30 UTC.
    expect(refreshDue(new Date("2026-07-06T20:29:00Z"))).toBe("2026-07-03");
    expect(refreshDue(new Date("2026-07-06T20:30:00Z"))).toBe("2026-07-06");
  });

  it("waits for the start time chosen in Settings, never before 16:30", () => {
    // 2026-12-07 19:00 EST is 2026-12-08 00:00 UTC.
    expect(refreshDue(new Date("2026-12-07T23:59:00Z"), 19 * 60)).toBe("2026-12-04");
    expect(refreshDue(new Date("2026-12-08T00:00:00Z"), 19 * 60)).toBe("2026-12-07");
    expect(refreshDue(new Date("2026-12-07T21:29:00Z"), 9 * 60)).toBe("2026-12-04");
  });

  it("catches up on a missed evening the next morning, and over the weekend", () => {
    expect(refreshDue(new Date("2026-12-23T14:00:00Z"))).toBe("2026-12-22"); // Wednesday 9 AM
    expect(refreshDue(new Date("2026-12-23T06:00:00Z"))).toBe("2026-12-22"); // Wednesday 1 AM
    expect(refreshDue(new Date("2026-12-05T23:00:00Z"))).toBe("2026-12-04"); // Saturday
    expect(refreshDue(new Date("2026-12-06T23:00:00Z"))).toBe("2026-12-04"); // Sunday
  });
});

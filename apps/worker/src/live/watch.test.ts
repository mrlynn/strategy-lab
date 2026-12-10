import { describe, expect, it } from "vitest";
import { nyTimeToMs } from "@strategy-lab/shared";
import { snapshotToCheck } from "./watch";

const DAY = "2026-12-10";
const now = nyTimeToMs(DAY, "11:00");
const iso = (hhmm: string, date = DAY) => new Date(nyTimeToMs(date, hhmm)).toISOString();
const bar = (t: string, c: number, v = 1000) => ({ t, o: c, h: c + 1, l: c - 1, c, v, vw: c });

describe("live alert checks", () => {
  it("reads today's price, VWAP and a recent minute's range", () => {
    const c = snapshotToCheck(
      {
        latestTrade: { t: iso("10:59"), p: 101 },
        minuteBar: bar(iso("10:58"), 101),
        dailyBar: bar(iso("00:00"), 100, 50_000),
        prevDailyBar: bar(iso("00:00", "2026-12-09"), 98),
      },
      DAY,
      now,
      100_000,
      0.25,
    );
    expect(c).toMatchObject({ price: 101, prevClose: 98, minuteHigh: 102, vwap: 100 });
    expect(c!.relVolume).toBeGreaterThan(1);
  });

  it("ignores stale minutes and stocks that haven't traded today", () => {
    const old = snapshotToCheck(
      {
        latestTrade: { t: iso("10:59"), p: 101 },
        minuteBar: bar(iso("10:30"), 120),
        dailyBar: bar(iso("00:00"), 100),
        prevDailyBar: bar(iso("00:00", "2026-12-09"), 98),
      },
      DAY,
      now,
      null,
      0.25,
    );
    expect(old?.minuteHigh).toBeNull();
    const yesterday = snapshotToCheck(
      {
        latestTrade: { t: iso("15:59", "2026-12-09"), p: 99 },
        dailyBar: bar(iso("00:00", "2026-12-09"), 99),
      },
      DAY,
      now,
      null,
      0.25,
    );
    expect(yesterday).toBeNull();
  });
});

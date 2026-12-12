import { expect, it } from "vitest";
import { glossaryEntry } from "@strategy-lab/shared";
import { claimDailyTip, dailyTip, DAILY_TIP_SEEN, localDay, TIP_KEYS } from "./daily-tip";

it("offers valid glossary lessons in a stable daily rotation", () => {
  expect(TIP_KEYS.every((key) => !!glossaryEntry(key))).toBe(true);
  const date = new Date(2026, 11, 12, 0, 1);
  expect(dailyTip(date)).toEqual(dailyTip(new Date(2026, 11, 12, 23, 59)));
  expect(dailyTip(date).key).not.toBe(dailyTip(new Date(2026, 11, 13)).key);
});

it("shows only once per local calendar day across refreshes and navigation", () => {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
  expect(localDay(new Date(2026, 0, 1))).toBe("2026-01-01");
  expect(claimDailyTip(storage, new Date(2026, 11, 12, 8))).toBe(true);
  expect(values.get(DAILY_TIP_SEEN)).toBe("2026-12-12");
  expect(claimDailyTip(storage, new Date(2026, 11, 12, 22))).toBe(false);
  expect(claimDailyTip(storage, new Date(2026, 11, 13, 0))).toBe(true);
});

it("avoids repeated automatic popups if device storage is blocked", () => {
  const storage = {
    getItem: () => {
      throw new Error("Storage blocked");
    },
    setItem: () => {},
  };
  expect(claimDailyTip(storage)).toBe(false);
});

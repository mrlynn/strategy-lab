import { describe, expect, it } from "vitest";
import { decisionDate, onboardingProgress } from "./onboarding";

const none = { stocks: 0, longTermStocks: 0, activePots: 0, follows: 0 };

describe("onboardingProgress", () => {
  it("starts with nothing done and points at the first step", () => {
    const p = onboardingProgress(none);
    expect(p.doneCount).toBe(0);
    expect(p.finished).toBe(false);
    expect(p.next).toBe("stocks");
  });

  it("ticks steps off from the data", () => {
    const p = onboardingProgress({ stocks: 3, longTermStocks: 2, activePots: 1, follows: 0 });
    expect(p.steps.map((s) => s.done)).toEqual([true, true, false, false]);
    expect(p.next).toBe("follow");
  });

  it("counts skipped steps as done but remembers they were skipped", () => {
    const p = onboardingProgress(
      { ...none, activePots: 1 },
      { noStocks: true, skippedFollow: true },
    );
    expect(p.steps.find((s) => s.id === "stocks")).toMatchObject({ done: true, skipped: true });
    expect(p.steps.find((s) => s.id === "follow")).toMatchObject({ done: true, skipped: true });
    expect(p.next).toBe("routine");
  });

  it("finishes once the routine has been read", () => {
    const p = onboardingProgress(
      { stocks: 1, longTermStocks: 1, activePots: 1, follows: 1 },
      { routineSeenAt: new Date() },
    );
    expect(p.finished).toBe(true);
    expect(p.next).toBeNull();
  });

  it("is not finished while a required step is undone, even after reading the routine", () => {
    const p = onboardingProgress({ ...none, stocks: 1 }, { routineSeenAt: new Date() });
    expect(p.finished).toBe(false);
    expect(p.next).toBe("pot");
  });
});

describe("decisionDate", () => {
  it("is three months after the start", () => {
    expect(decisionDate("2026-12-07")).toBe("2027-03-07");
  });
});

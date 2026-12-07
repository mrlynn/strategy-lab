/**
 * The guided "Start here" checklist. Steps tick themselves off from what is
 * already in the database; the few choices with nothing to detect (such as
 * "I don't own individual stocks") are stored as flags.
 */

export type OnboardingStepId = "stocks" | "pot" | "follow" | "routine";

/** Choices stored in the app_state collection, under _id "onboarding". */
export interface OnboardingFlags {
  /** Said they don't own individual stocks, so step 1 has nothing to do. */
  noStocks?: boolean;
  /** Chose to skip the optional "follow one rule" step. */
  skippedFollow?: boolean;
  /** Read the routine and pressed "Got it". */
  routineSeenAt?: Date;
}

/** What the lab can see in the data. */
export interface OnboardingFacts {
  stocks: number;
  longTermStocks: number;
  activePots: number;
  follows: number;
}

export interface OnboardingStep {
  id: OnboardingStepId;
  done: boolean;
  /** Done by choosing to skip it rather than by doing it. */
  skipped: boolean;
  optional: boolean;
}

export interface OnboardingProgress {
  steps: OnboardingStep[];
  /** Required steps done (optional ones count once done or skipped). */
  doneCount: number;
  total: number;
  finished: boolean;
  /** The first step that still needs doing, if any. */
  next: OnboardingStepId | null;
}

export function onboardingProgress(
  facts: OnboardingFacts,
  flags: OnboardingFlags = {},
): OnboardingProgress {
  const stocksDone = facts.stocks > 0;
  const followDone = facts.follows > 0;
  const steps: OnboardingStep[] = [
    {
      id: "stocks",
      done: stocksDone || !!flags.noStocks,
      skipped: !stocksDone && !!flags.noStocks,
      optional: false,
    },
    { id: "pot", done: facts.activePots > 0, skipped: false, optional: false },
    {
      id: "follow",
      done: followDone || !!flags.skippedFollow,
      skipped: !followDone && !!flags.skippedFollow,
      optional: true,
    },
    { id: "routine", done: !!flags.routineSeenAt, skipped: false, optional: false },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  return {
    steps,
    doneCount,
    total: steps.length,
    finished: doneCount === steps.length,
    next: steps.find((s) => !s.done)?.id ?? null,
  };
}

/** Roughly when a play-money pot has run long enough to judge: 3 months in. */
export function decisionDate(startDate: string): string {
  const d = new Date(`${startDate}T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + 3);
  return d.toISOString().slice(0, 10);
}

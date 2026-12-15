/**
 * Settings grid (parameter sweep) and walk-forward tests.
 *
 * A settings grid runs one strategy many times, once for each combination of
 * one or two of its numbers ("knobs"), and shows the results as a heatmap.
 * A walk-forward test then replays history year by year: each year it picks
 * the setting that looked best in the years before, and only counts how that
 * pick did in the year after. Percentages are fractions: 0.12 means 12%.
 */

/** A number in a strategy that a settings grid can move. */
export interface Knob {
  /** The parameter name, or a made-up key like "ind:smaFast:period" for a number typed into the rules. */
  key: string;
  /** Plain words, e.g. "Days in the short average". */
  label: string;
  kind: "days" | "percent" | "level" | "multiple" | "number";
  /** The value the strategy uses as written. */
  default: number;
  /** A suggested range to try. */
  min: number;
  max: number;
  step: number;
  integer: boolean;
}

export interface SweepAxis {
  key: string;
  values: number[];
}

/** How a walk-forward test picks each year's setting from the years before it. */
export type WalkForwardPick = "growth" | "steady";

export interface WalkForwardOptions {
  /** Years of history each pick is based on. */
  trainYears: number;
  pickBy: WalkForwardPick;
}

/** Most squares one grid may have. */
export const MAX_SWEEP_CELLS = 144;
/** Most values along one side. */
export const MAX_SWEEP_VALUES = 12;

export interface SweepPayload {
  sweepId: string;
  strategyVersionId: string;
  range: { start: string; end: string };
  /** Share of the history kept back for testing (Settings). */
  testShare?: number;
  x: SweepAxis;
  y?: SweepAxis;
  walkForward: WalkForwardOptions;
}

/** The handful of numbers a heatmap square needs for one stretch of time. */
export interface CellStats {
  totalReturn: number;
  cagr: number | null;
  maxDrawdown: number;
  sharpe: number | null;
  tradeCount: number;
}

export interface SweepCell {
  x: number;
  y: number | null;
  full: CellStats | null;
  /** The earlier part of history (in-sample). */
  practice: CellStats | null;
  /** The later part, kept back (out-of-sample). */
  test: CellStats | null;
  /** Why this combination couldn't run, if it couldn't. */
  error?: string;
}

export type ReadingLevel = "good" | "caution" | "warning" | "info";

/** What the heatmap says, in plain words. */
export interface GridReading {
  level: ReadingLevel;
  headline: string;
  details: string[];
  /** The square with the best practice-period growth. */
  bestPractice: { x: number; y: number | null } | null;
  /** Where that square ranked in the test period, 1 = best. */
  bestPracticeTestRank: number | null;
  /** Share of squares that made money in the test period. */
  profitableShare: number | null;
  /** Share of squares that beat just holding the benchmark in the test period. */
  beatHoldShare: number | null;
  /** -1..1: do squares that did well in practice also do well in the test? */
  agreement: number | null;
  /** Practice growth of the best square's neighbours, as a share of the best square's. */
  neighbourShare: number | null;
}

export interface WalkForwardFold {
  /** The year traded with the pick, e.g. "2021" or "2026 (so far)". */
  label: string;
  trainStart: string;
  trainEnd: string;
  testStart: string;
  testEnd: string;
  pick: { x: number; y: number | null };
  /** How the pick did in the years it was picked from. */
  trainReturn: number;
  /** How the pick then did in the year after: the only number that counts. */
  testReturn: number;
  asWrittenReturn: number;
  holdReturn: number;
}

export interface WalkForwardPoint {
  date: string;
  walkForward: number;
  asWritten: number;
  hold: number;
}

export interface WalkForwardResult {
  trainYears: number;
  pickBy: WalkForwardPick;
  folds: WalkForwardFold[];
  /** Growth per year over all the test years chained together. */
  annual: {
    walkForward: number | null;
    asWritten: number | null;
    hold: number | null;
    /** The single square that did best over those same years, picked after the fact. */
    hindsight: number | null;
    /** The picks' own practice-period growth per year (what they looked like when picked). */
    practice: number | null;
  };
  total: { walkForward: number; asWritten: number; hold: number; hindsight: number };
  hindsightPick: { x: number; y: number | null } | null;
  /** walkForward growth as a share of the practice growth the picks showed. */
  kept: number | null;
  /** How many test years changed setting from the year before. */
  switches: number;
  /** $1 growing through the test years. */
  curve: WalkForwardPoint[];
  level: ReadingLevel;
  headline: string;
  details: string[];
}

export interface SweepResult {
  engineVersion: string;
  range: { start: string; end: string };
  outOfSampleStart: string;
  benchmarkSymbol: string;
  /** The knobs on each side, as offered when the grid was set up. */
  xKnob: Knob;
  yKnob: Knob | null;
  xValues: number[];
  yValues: number[] | null;
  asWritten: { x: number; y: number | null };
  cells: SweepCell[];
  benchmark: { full: CellStats | null; practice: CellStats | null; test: CellStats | null };
  grid: GridReading;
  walkForward: WalkForwardResult | null;
  /** Why there's no walk-forward test, when there isn't one. */
  walkForwardSkipped?: string;
  runs: number;
  ms: number;
}

export type SweepStatus = "queued" | "running" | "complete" | "failed";

/** Stored in the `sweeps` collection. */
export interface Sweep {
  _id: string;
  strategyId: string;
  strategyVersionId: string;
  strategyVersion: number;
  strategyName: string;
  status: SweepStatus;
  jobId: string;
  request: Omit<SweepPayload, "sweepId" | "strategyVersionId">;
  xKnob: Knob;
  yKnob: Knob | null;
  result?: SweepResult;
  error?: string;
  createdAt: Date;
  finishedAt?: Date;
}

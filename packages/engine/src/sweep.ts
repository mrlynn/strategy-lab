import type {
  CellStats,
  Condition,
  GridReading,
  IndicatorSpec,
  Knob,
  Num,
  Operand,
  ParameterSpec,
  PeriodMetrics,
  ReadingLevel,
  RunMetrics,
  StrategySpec,
  SweepAxis,
  SweepCell,
  SweepResult,
  WalkForwardFold,
  WalkForwardOptions,
  WalkForwardPoint,
  WalkForwardResult,
} from "@strategy-lab/shared";
import { MAX_SWEEP_CELLS, MAX_SWEEP_VALUES } from "@strategy-lab/shared";
import { ENGINE_VERSION, runBacktest, type BacktestInput } from "./backtest";
import { TRADING_DAYS_PER_YEAR } from "./metrics";
import { describeCondition, describeIndicator } from "./spec/describe";

/*
 * Settings grids and walk-forward tests.
 *
 * A grid runs the same rules once per combination of one or two numbers and
 * keeps a few numbers per square. A walk-forward test is arithmetic on those
 * same runs: each year it picks the square that did best in the years before
 * (reading only equity up to that point, which the engine guarantees never
 * saw later prices) and then counts only what that square did the next year.
 */

// ---------- Knobs: the numbers a grid can move ----------

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** A round step that gives about `count` values between min and max. */
function niceStep(span: number, count: number, integer: boolean): number {
  const raw = span / Math.max(count - 1, 1);
  if (raw <= 0) return integer ? 1 : 0.5;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  return integer ? Math.max(1, Math.round(step)) : step;
}

function suggestRange(
  value: number,
  kind: Knob["kind"],
  integer: boolean,
): { min: number; max: number; step: number } {
  if (kind === "level" && value > 0 && value < 100) {
    // RSI-style levels: 15 points either way, in steps of 5.
    return { min: Math.max(5, value - 15), max: Math.min(95, value + 15), step: 5 };
  }
  const lo = value * 0.5;
  const hi = value * 1.5;
  let min = integer ? Math.max(kind === "days" ? 2 : 1, Math.round(lo)) : lo;
  let max = integer ? Math.max(min + 1, Math.round(hi)) : hi;
  const step = niceStep(max - min, 7, integer);
  min = Math.max(integer ? 1 : step, Math.floor(min / step) * step);
  max = Math.ceil(max / step) * step;
  return { min, max, step };
}

interface LiteralSite {
  knob: Knob;
  /** Puts { param: key } where the number was. */
  replace: (spec: StrategySpec) => void;
}

const isLiteral = (n: Num | undefined): n is number | undefined => typeof n !== "object";

function literalSites(spec: StrategySpec): LiteralSite[] {
  const out: LiteralSite[] = [];
  const params: Record<string, number> = {};
  for (const [k, p] of Object.entries(spec.parameters ?? {})) params[k] = p.default;

  const add = (
    key: string,
    label: string,
    kind: Knob["kind"],
    value: number,
    integer: boolean,
    replace: LiteralSite["replace"],
  ) => {
    if (!Number.isFinite(value) || value <= 0) return;
    out.push({
      knob: { key, label, kind, default: value, integer, ...suggestRange(value, kind, integer) },
      replace,
    });
  };

  // Indicator lengths.
  for (const [name, ind] of Object.entries(spec.indicators)) {
    const what = describeIndicator(ind, params, spec.indicators);
    const field = (
      f: "period" | "fast" | "slow" | "signal" | "stdDev",
      dflt: number | undefined,
      label: string,
      kind: Knob["kind"] = "days",
    ) => {
      const v = (ind as unknown as Record<string, Num | undefined>)[f];
      if (!isLiteral(v)) return;
      const value = v ?? dflt;
      if (value === undefined) return;
      add(`ind:${name}:${f}`, label, kind, value, kind === "days", (s) => {
        (s.indicators[name] as unknown as Record<string, Num>)[f] = { param: `ind:${name}:${f}` };
      });
    };
    const t: IndicatorSpec["type"] = ind.type;
    if (t === "macd") {
      field("fast", 12, `MACD fast line: days`);
      field("slow", 26, `MACD slow line: days`);
      field("signal", 9, `MACD signal line: days`);
    } else if (t === "bbands") {
      field("period", 20, `Bollinger Bands: days`);
      field("stdDev", 2, `Bollinger Bands: width (std devs)`, "multiple");
    } else if (t === "rsi" || t === "atr") {
      field("period", 14, `${capital(what)}: days`);
    } else {
      field("period", undefined, `${capital(what)}: days`);
    }
  }

  // Stops.
  const stops = spec.stops ?? {};
  for (const [name, word] of [
    ["stopLoss", "Stop-loss"],
    ["takeProfit", "Take-profit"],
    ["trailingStop", "Trailing stop"],
  ] as const) {
    const d = stops[name];
    if (!d) continue;
    if (d.type === "percent" && isLiteral(d.value))
      add(`stop:${name}`, `${word}: % below`, "percent", d.value as number, false, (s) => {
        (s.stops![name] as { value: Num }).value = { param: `stop:${name}` };
      });
    if (d.type === "atr" && isLiteral(d.multiple))
      add(`stop:${name}`, `${word}: ATR multiple`, "multiple", d.multiple as number, false, (s) => {
        (s.stops![name] as { multiple: Num }).multiple = { param: `stop:${name}` };
      });
  }
  if (stops.timeStop && isLiteral(stops.timeStop.maxBars))
    add(
      "stop:timeStop",
      "Most days to hold",
      "days",
      stops.timeStop.maxBars as number,
      true,
      (s) => {
        s.stops!.timeStop!.maxBars = { param: "stop:timeStop" };
      },
    );

  // Plain numbers in the rules, like the 30 in "RSI is below 30".
  const walk = (
    c: Condition,
    path: string,
    side: "Buy" | "Sell",
    get: (s: StrategySpec) => Condition,
  ) => {
    const operand = (o: Operand, slot: string) => {
      if (!("const" in o)) return;
      const key = `rule:${path}:${slot}`;
      const said = describeCondition(c, spec, params);
      add(
        key,
        `${side} rule: the ${o.const} in "${said}"`,
        "level",
        o.const,
        Number.isInteger(o.const),
        (s) => {
          (get(s) as unknown as Record<string, Operand>)[slot] = { param: key };
        },
      );
    };
    switch (c.op) {
      case "gt":
      case "gte":
      case "lt":
      case "lte":
      case "eq":
      case "crossesAbove":
      case "crossesBelow":
        operand(c.left, "left");
        operand(c.right, "right");
        break;
      case "between":
        operand(c.low, "low");
        operand(c.high, "high");
        break;
      case "all":
      case "any":
        c.of.forEach((x, i) =>
          walk(x, `${path}.${i}`, side, (s) => (get(s) as { of: Condition[] }).of[i]!),
        );
        break;
      case "not":
      case "persisted":
        walk(c.of, `${path}.0`, side, (s) => (get(s) as { of: Condition }).of);
        break;
      default:
        break;
    }
  };
  spec.rules.entry.forEach((c, i) => walk(c, `entry.${i}`, "Buy", (s) => s.rules.entry[i]!));
  spec.rules.exit.forEach((c, i) => walk(c, `exit.${i}`, "Sell", (s) => s.rules.exit[i]!));
  return out;
}

/** Where a declared parameter is used, in words: "50-day simple moving average", "trailing stop %". */
function parameterUse(spec: StrategySpec, key: string): string | null {
  const params: Record<string, number> = {};
  for (const [k, p] of Object.entries(spec.parameters ?? {})) params[k] = p.default;
  const isIt = (n: unknown) =>
    typeof n === "object" && n !== null && (n as { param?: string }).param === key;
  for (const ind of Object.values(spec.indicators))
    if (Object.values(ind).some(isIt)) return describeIndicator(ind, params, spec.indicators);
  const stops = spec.stops ?? {};
  for (const [name, word] of [
    ["stopLoss", "stop-loss"],
    ["takeProfit", "take-profit"],
    ["trailingStop", "trailing stop"],
  ] as const) {
    const d = stops[name];
    if (d && Object.values(d).some(isIt))
      return d.type === "percent" ? `${word} %` : `${word}, ATR multiple`;
  }
  if (stops.timeStop && isIt(stops.timeStop.maxBars)) return "most days to hold";
  return null;
}

function declaredKnobs(spec: StrategySpec): Knob[] {
  return Object.entries(spec.parameters ?? {}).map(([key, p]) => {
    const integer = p.integer === true;
    const kind: Knob["kind"] = integer ? "days" : "number";
    const guess = suggestRange(p.default, kind, integer);
    const min = p.min ?? guess.min;
    const max = p.max ?? guess.max;
    return {
      key,
      label:
        p.description ?? (parameterUse(spec, key) ? `${key} (${parameterUse(spec, key)})` : key),
      kind,
      default: p.default,
      min,
      max,
      step: p.step ?? niceStep(max - min, 7, integer),
      integer,
    };
  });
}

/** Every number in the strategy a settings grid could move. */
export function findKnobs(spec: StrategySpec): Knob[] {
  return [...declaredKnobs(spec), ...literalSites(spec).map((s) => s.knob)];
}

/**
 * The strategy with the chosen typed-in numbers turned into parameters, so a
 * grid can set them. Declared parameters keep their names; ranges are widened
 * to fit the values the grid will try.
 */
export function parameterize(spec: StrategySpec, axes: readonly SweepAxis[]): StrategySpec {
  const out = JSON.parse(JSON.stringify(spec)) as StrategySpec;
  out.parameters = { ...(out.parameters ?? {}) };
  const sites = new Map(literalSites(spec).map((s) => [s.knob.key, s]));
  for (const axis of axes) {
    const lo = Math.min(...axis.values);
    const hi = Math.max(...axis.values);
    const declared = out.parameters[axis.key];
    if (declared) {
      out.parameters[axis.key] = {
        ...declared,
        min: Math.min(declared.min ?? lo, lo),
        max: Math.max(declared.max ?? hi, hi),
      };
      continue;
    }
    const site = sites.get(axis.key);
    if (!site) throw new Error(`This strategy has no number called "${axis.key}" to try.`);
    site.replace(out);
    const p: ParameterSpec = {
      default: site.knob.default,
      min: Math.min(lo, site.knob.default),
      max: Math.max(hi, site.knob.default),
      description: site.knob.label,
    };
    if (site.knob.integer) p.integer = true;
    out.parameters[axis.key] = p;
  }
  return out;
}

/** min, min+step, ... max, capped at MAX_SWEEP_VALUES. */
export function axisValues(min: number, max: number, step: number, integer: boolean): number[] {
  if (!(step > 0) || !(max >= min)) return [min];
  const out: number[] = [];
  for (let i = 0; i < 1000 && out.length < MAX_SWEEP_VALUES; i++) {
    const v = min + i * step;
    if (v > max + 1e-9) break;
    const r = integer ? Math.round(v) : Math.round(v * 1e6) / 1e6;
    if (out.at(-1) !== r) out.push(r);
  }
  return out;
}

// ---------- Running the grid ----------

export function cellStats(m: RunMetrics | null | undefined): CellStats | null {
  if (!m) return null;
  return {
    totalReturn: m.totalReturn,
    cagr: m.cagr,
    maxDrawdown: m.maxDrawdown,
    sharpe: m.sharpe,
    tradeCount: m.tradeCount,
  };
}

function periodStats(m: PeriodMetrics) {
  return {
    full: cellStats(m.full),
    practice: cellStats(m.inSample),
    test: cellStats(m.outOfSample),
  };
}

export interface SweepRunInput extends Omit<
  BacktestInput,
  "parameters" | "onProgress" | "forward"
> {
  x: SweepAxis;
  y?: SweepAxis;
  onProgress?: (done: number, total: number) => void;
}

export interface SweepRunOutput {
  /** The original spec's numbers. */
  asWritten: { x: number; y: number | null };
  outOfSampleStart: string;
  range: { start: string; end: string };
  dates: string[];
  cells: SweepCell[];
  /** Account value per day for each cell (empty when the cell failed). */
  curves: number[][];
  asWrittenCurve: number[];
  benchmarkCurve: number[];
  initialCapital: number;
  benchmark: { full: CellStats | null; practice: CellStats | null; test: CellStats | null };
  runs: number;
}

/**
 * Runs the strategy once as written (to fix the practice/test split and the
 * calendar), then once per square. Every square uses the same split date so
 * squares are compared over the same days.
 */
export function runSweep(input: SweepRunInput): SweepRunOutput {
  const steps = sweepSteps(input);
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
}

/** Same as runSweep, but lets other work (like the worker's lease renewals) run between backtests. */
export async function runSweepAsync(
  input: SweepRunInput,
  pause: () => Promise<void>,
): Promise<SweepRunOutput> {
  const steps = sweepSteps(input);
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
    await pause();
  }
}

function* sweepSteps(input: SweepRunInput): Generator<void, SweepRunOutput> {
  const xs = input.x.values;
  const ys = input.y?.values ?? [null];
  if (!xs.length) throw new Error("Pick at least one value to try.");
  if (xs.length > MAX_SWEEP_VALUES || ys.length > MAX_SWEEP_VALUES)
    throw new Error(`Try at most ${MAX_SWEEP_VALUES} values on each side.`);
  if (xs.length * ys.length > MAX_SWEEP_CELLS)
    throw new Error(
      `That's ${xs.length * ys.length} combinations; the most is ${MAX_SWEEP_CELLS}.`,
    );
  if (input.y && input.y.key === input.x.key) throw new Error("Pick two different numbers to try.");

  const axes = input.y ? [input.x, input.y] : [input.x];
  const spec = parameterize(input.spec, axes);
  const { onProgress } = input;
  const base: Omit<BacktestInput, "spec"> = {
    bars: input.bars,
    actions: input.actions,
    range: input.range,
    ...(input.outOfSampleStart ? { outOfSampleStart: input.outOfSampleStart } : {}),
    ...(input.testShare != null ? { testShare: input.testShare } : {}),
  };
  const total = xs.length * ys.length + 1;

  const asWrittenRun = runBacktest({ ...base, spec });
  const oos = asWrittenRun.outOfSampleStart;
  const dates = asWrittenRun.equity.map((p) => p.date);
  const pos = new Map(dates.map((d, i) => [d, i]));
  const curveOf = (eq: readonly { date: string; equity: number }[]) => {
    const out = new Array<number>(dates.length).fill(NaN);
    for (const p of eq) {
      const i = pos.get(p.date);
      if (i !== undefined) out[i] = p.equity;
    }
    return out;
  };
  onProgress?.(1, total);

  const params = spec.parameters!;
  const asWritten = {
    x: params[input.x.key]!.default,
    y: input.y ? params[input.y.key]!.default : null,
  };

  const cells: SweepCell[] = [];
  const curves: number[][] = [];
  let done = 1;
  for (const y of ys) {
    for (const x of xs) {
      const overrides: Record<string, number> = { [input.x.key]: x };
      if (input.y && y !== null) overrides[input.y.key] = y;
      try {
        const r = runBacktest({ ...base, spec, parameters: overrides, outOfSampleStart: oos });
        cells.push({ x, y, ...periodStats(r.metrics) });
        curves.push(curveOf(r.equity));
      } catch (e) {
        cells.push({
          x,
          y,
          full: null,
          practice: null,
          test: null,
          error: (e instanceof Error ? e.message : String(e)).split("\n").slice(0, 2).join(" "),
        });
        curves.push([]);
      }
      onProgress?.(++done, total);
      yield;
    }
  }

  return {
    asWritten,
    outOfSampleStart: oos,
    range: asWrittenRun.range,
    dates,
    cells,
    curves,
    asWrittenCurve: curveOf(asWrittenRun.equity),
    benchmarkCurve: asWrittenRun.equity.map((p) => p.benchmark),
    initialCapital: asWrittenRun.initialCapital,
    benchmark: periodStats(asWrittenRun.benchmark.metrics),
    runs: total,
  };
}

// ---------- Reading the heatmap ----------

const pct = (v: number | null | undefined, digits = 1) =>
  v == null ? "n/a" : `${v >= 0 ? "+" : ""}${(v * 100).toFixed(digits)}%`;

/** Spearman rank correlation, ties averaged. Null when fewer than 4 pairs. */
export function rankAgreement(a: readonly number[], b: readonly number[]): number | null {
  const n = Math.min(a.length, b.length);
  if (n < 4) return null;
  const ranks = (xs: readonly number[]) => {
    const order = xs.map((v, i) => [v, i] as const).sort((p, q) => p[0] - q[0]);
    const r = new Array<number>(xs.length);
    for (let i = 0; i < order.length;) {
      let j = i;
      while (j + 1 < order.length && order[j + 1]![0] === order[i]![0]) j++;
      for (let k = i; k <= j; k++) r[order[k]![1]] = (i + j) / 2 + 1;
      i = j + 1;
    }
    return r;
  };
  const ra = ranks(a.slice(0, n));
  const rb = ranks(b.slice(0, n));
  const mean = (n + 1) / 2;
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < n; i++) {
    num += (ra[i]! - mean) * (rb[i]! - mean);
    da += (ra[i]! - mean) ** 2;
    db += (rb[i]! - mean) ** 2;
  }
  return da && db ? num / Math.sqrt(da * db) : null;
}

const growth = (s: CellStats | null | undefined) => s?.cagr ?? s?.totalReturn ?? null;

/** Plain-words reading of a grid: does the best-looking square hold up, and is it a lone peak? */
export function readGrid(input: {
  cells: readonly SweepCell[];
  xValues: readonly number[];
  yValues: readonly number[] | null;
  asWritten: { x: number; y: number | null };
  benchmarkTest: CellStats | null;
  benchmarkSymbol: string;
  describe: (c: { x: number; y: number | null }) => string;
}): GridReading {
  const ok = input.cells.filter((c) => c.practice && c.test);
  const details: string[] = [];
  if (ok.length < 2) {
    return {
      level: "info",
      headline: "Not enough squares ran to read the grid.",
      details: [
        "Most combinations either failed or didn't have both a practice and a test period. Try a longer date range or fewer extreme values.",
      ],
      bestPractice: null,
      bestPracticeTestRank: null,
      profitableShare: null,
      beatHoldShare: null,
      agreement: null,
      neighbourShare: null,
    };
  }

  const byPractice = [...ok].sort(
    (a, b) => (growth(b.practice) ?? -1) - (growth(a.practice) ?? -1),
  );
  const byTest = [...ok].sort((a, b) => (growth(b.test) ?? -1) - (growth(a.test) ?? -1));
  const best = byPractice[0]!;
  const testRank = byTest.indexOf(best) + 1;
  const profitable = ok.filter((c) => c.test!.totalReturn > 0).length / ok.length;
  const holdTest = growth(input.benchmarkTest);
  const beatHold =
    holdTest == null
      ? null
      : ok.filter((c) => (growth(c.test) ?? -1) > holdTest).length / ok.length;
  const agreement = rankAgreement(
    ok.map((c) => growth(c.practice) ?? 0),
    ok.map((c) => growth(c.test) ?? 0),
  );

  // Neighbours: the squares touching the best one (including diagonals).
  const xi = input.xValues.indexOf(best.x);
  const yi = input.yValues ? input.yValues.indexOf(best.y!) : 0;
  const near = ok.filter((c) => {
    if (c === best) return false;
    const cx = input.xValues.indexOf(c.x);
    const cy = input.yValues ? input.yValues.indexOf(c.y!) : 0;
    return Math.abs(cx - xi) <= 1 && Math.abs(cy - yi) <= 1;
  });
  const bestG = growth(best.practice) ?? 0;
  const nearAvg = near.length
    ? near.reduce((a, c) => a + (growth(c.practice) ?? 0), 0) / near.length
    : null;
  const neighbourShare = nearAvg != null && bestG > 0 ? nearAvg / bestG : null;

  const bestTest = growth(best.test);
  const asW = ok.find((c) => c.x === input.asWritten.x && c.y === input.asWritten.y);

  details.push(
    `The best-looking square in practice was ${input.describe(best)}: ${pct(growth(best.practice))} a year in practice, then ${pct(bestTest)} a year in the test period (${ordinal(testRank)} of ${ok.length} squares there).`,
  );
  if (asW && asW !== best)
    details.push(
      `As written (${input.describe(asW)}) it made ${pct(growth(asW.practice))} a year in practice and ${pct(growth(asW.test))} in the test period.`,
    );
  details.push(
    `${Math.round(profitable * 100)}% of the squares made money in the test period` +
      (beatHold != null
        ? `, and ${Math.round(beatHold * 100)}% beat just holding ${input.benchmarkSymbol} (${pct(holdTest)} a year).`
        : "."),
  );
  if (agreement != null)
    details.push(
      agreement >= 0.5
        ? "Squares that ranked high in practice mostly ranked high in the test too, so the grid's pattern carried over."
        : agreement >= 0.1
          ? "Squares that ranked high in practice only loosely ranked high in the test: some of the pattern was luck."
          : "How a square did in practice said almost nothing about how it did in the test. The pattern in the practice heatmap is mostly noise.",
    );
  if (neighbourShare != null)
    details.push(
      neighbourShare < 0.6
        ? "The best square is a lone peak: the settings right next to it did much worse. Lone peaks are usually luck."
        : profitable >= 0.5
          ? "The best square sits on a broad hill: its neighbours did nearly as well, which is what a real pattern looks like."
          : "In practice the best square sat on a broad hill of good neighbours, but the whole hill sank in the test period, so the pattern itself didn't last.",
    );

  const lonePeak = neighbourShare != null && neighbourShare < 0.6;
  const collapsed = bestTest != null && bestTest <= 0;
  const weakTest = profitable < 0.5;
  const top = testRank <= Math.max(1, Math.ceil(ok.length / 3));

  let level: ReadingLevel;
  let headline: string;
  if (collapsed || (lonePeak && !top)) {
    level = "warning";
    headline = collapsed
      ? "The best-looking setting lost money once it met data it wasn't picked on."
      : "The best-looking setting is a lone peak that didn't hold up. Picking it would be fitting the past.";
  } else if (weakTest || lonePeak || (agreement != null && agreement < 0.1)) {
    level = "caution";
    headline = weakTest
      ? "Most settings didn't make money in the test period. Treat any single square with suspicion."
      : "The grid is patchy: some of what looks good here is probably luck.";
  } else {
    level = "good";
    headline = "Good settings cluster together and still worked in the test period.";
  }
  return {
    level,
    headline,
    details,
    bestPractice: { x: best.x, y: best.y },
    bestPracticeTestRank: testRank,
    profitableShare: profitable,
    beatHoldShare: beatHold,
    agreement,
    neighbourShare,
  };
}

function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" }[n % 10] ?? "th");
  return `${n}${s}`;
}

// ---------- Walk-forward ----------

/** Growth over [a, b] of a daily value series; `a` counts from the close before it. */
function windowReturn(v: readonly number[], a: number, b: number, base: number): number | null {
  const start = a > 0 ? v[a - 1]! : base;
  const end = v[b]!;
  if (!Number.isFinite(start) || !Number.isFinite(end) || start <= 0) return null;
  return end / start - 1;
}

/** Mean daily return over its spread, scaled to a year (0% risk-free). */
function windowSteadiness(v: readonly number[], a: number, b: number, base: number): number | null {
  const rs: number[] = [];
  let prev = a > 0 ? v[a - 1]! : base;
  for (let i = a; i <= b; i++) {
    const x = v[i]!;
    if (!Number.isFinite(x) || !Number.isFinite(prev) || prev <= 0) return null;
    rs.push(x / prev - 1);
    prev = x;
  }
  if (rs.length < 2) return null;
  const mean = rs.reduce((s, r) => s + r, 0) / rs.length;
  const sd = Math.sqrt(rs.reduce((s, r) => s + (r - mean) ** 2, 0) / (rs.length - 1));
  if (sd === 0) return mean > 0 ? Infinity : 0;
  return (mean / sd) * Math.sqrt(TRADING_DAYS_PER_YEAR);
}

const annualize = (total: number, days: number) =>
  days > 0 && total > -1 ? (1 + total) ** (TRADING_DAYS_PER_YEAR / days) - 1 : null;

/**
 * Year-by-year replay. For each calendar year with `trainYears` full years of
 * history before it: pick the square that did best over those years, then
 * record how that square did during the year. Nothing in a pick reads a price
 * from the year it trades.
 */
export function walkForward(input: {
  dates: readonly string[];
  cells: readonly SweepCell[];
  curves: readonly (readonly number[])[];
  asWritten: { x: number; y: number | null };
  asWrittenCurve: readonly number[];
  benchmarkCurve: readonly number[];
  initialCapital: number;
  options: WalkForwardOptions;
  describe: (c: { x: number; y: number | null }) => string;
  benchmarkSymbol: string;
}): WalkForwardResult | { skipped: string } {
  const { dates, cells, curves, options } = input;
  const trainYears = Math.max(1, Math.round(options.trainYears));
  if (!dates.length) return { skipped: "There are no trading days in the range." };

  const years = [...new Set(dates.map((d) => d.slice(0, 4)))];
  const firstYearIdx = new Map<string, number>();
  const lastYearIdx = new Map<string, number>();
  dates.forEach((d, i) => {
    const y = d.slice(0, 4);
    if (!firstYearIdx.has(y)) firstYearIdx.set(y, i);
    lastYearIdx.set(y, i);
  });
  // A year counts as "full" for training if the data starts by mid-January.
  const firstFullYear = dates[0]!.slice(5) <= "01-15" ? Number(years[0]) : Number(years[0]) + 1;
  // A test year needs about a month of trading to say anything.
  const testYears = years.filter(
    (y) =>
      Number(y) - trainYears >= firstFullYear &&
      lastYearIdx.get(y)! - firstYearIdx.get(y)! + 1 >= 20,
  );
  if (!testYears.length)
    return {
      skipped: `A walk-forward test needs at least ${trainYears + 1} years of history (${trainYears} to pick from, 1 to test). Use a longer date range or fewer practice years.`,
    };

  const usable = cells
    .map((c, i) => ({ c, curve: curves[i]! }))
    .filter((e) => e.curve.length === dates.length);
  if (!usable.length) return { skipped: "None of the settings ran." };
  const isAsWritten = (c: { x: number; y: number | null }) =>
    c.x === input.asWritten.x && c.y === input.asWritten.y;

  const base = input.initialCapital;
  const folds: WalkForwardFold[] = [];
  let wf = 1;
  let aw = 1;
  let hold = 1;
  let practiceLog = 0;
  let practiceDays = 0;
  let switches = 0;
  let prevPick: { x: number; y: number | null } | null = null;
  const curve: WalkForwardPoint[] = [];
  const firstTestIdx = firstYearIdx.get(testYears[0]!)!;
  const lastTestIdx = lastYearIdx.get(testYears.at(-1)!)!;

  for (const year of testYears) {
    const a = firstYearIdx.get(year)!;
    const b = lastYearIdx.get(year)!;
    const ta = firstYearIdx.get(String(Number(year) - trainYears))!;
    const tb = a - 1;
    let pick = usable[0]!;
    let pickScore = -Infinity;
    for (const e of usable) {
      const score =
        options.pickBy === "steady"
          ? windowSteadiness(e.curve, ta, tb, base)
          : windowReturn(e.curve, ta, tb, base);
      if (score == null) continue;
      // Ties go to the setting as written, so "no edge" doesn't mean a random switch.
      if (score > pickScore || (score === pickScore && isAsWritten(e.c))) {
        pick = e;
        pickScore = score;
      }
    }
    const trainReturn = windowReturn(pick.curve, ta, tb, base) ?? 0;
    const testReturn = windowReturn(pick.curve, a, b, base) ?? 0;
    const asWrittenReturn = windowReturn(input.asWrittenCurve, a, b, base) ?? 0;
    const holdReturn = windowReturn(input.benchmarkCurve, a, b, base) ?? 0;
    const pickXY = { x: pick.c.x, y: pick.c.y };
    if (prevPick && (prevPick.x !== pickXY.x || prevPick.y !== pickXY.y)) switches++;
    prevPick = pickXY;
    practiceLog += Math.log(1 + trainReturn);
    practiceDays += tb - ta + 1;

    // Daily curve, $1 at the start of the first test year.
    for (let i = a; i <= b; i++) {
      const r = (v: readonly number[]) => {
        const p = i > 0 ? v[i - 1]! : base;
        return p > 0 && Number.isFinite(v[i]!) ? v[i]! / p : 1;
      };
      wf *= r(pick.curve);
      aw *= r(input.asWrittenCurve);
      hold *= r(input.benchmarkCurve);
      curve.push({ date: dates[i]!, walkForward: wf, asWritten: aw, hold });
    }

    const partial = b === dates.length - 1 && dates[b]!.slice(5) < "12-20";
    folds.push({
      label: partial ? `${year} (so far)` : year,
      trainStart: dates[ta]!,
      trainEnd: dates[tb]!,
      testStart: dates[a]!,
      testEnd: dates[b]!,
      pick: pickXY,
      trainReturn,
      testReturn,
      asWrittenReturn,
      holdReturn,
    });
  }

  // The single square that did best over all the test years, chosen after the fact.
  let hind = usable[0]!;
  let hindTotal = -Infinity;
  for (const e of usable) {
    const r = windowReturn(e.curve, firstTestIdx, lastTestIdx, base);
    if (r != null && r > hindTotal) {
      hind = e;
      hindTotal = r;
    }
  }
  const days = lastTestIdx - firstTestIdx + 1;
  const total = { walkForward: wf - 1, asWritten: aw - 1, hold: hold - 1, hindsight: hindTotal };
  const annual = {
    walkForward: annualize(total.walkForward, days),
    asWritten: annualize(total.asWritten, days),
    hold: annualize(total.hold, days),
    hindsight: annualize(total.hindsight, days),
    practice: practiceDays
      ? Math.exp((practiceLog / practiceDays) * TRADING_DAYS_PER_YEAR) - 1
      : null,
  };
  const kept =
    annual.practice != null && annual.practice > 0 && annual.walkForward != null
      ? annual.walkForward / annual.practice
      : null;

  const n = folds.length;
  const wonYears = folds.filter((f) => f.testReturn > f.holdReturn).length;
  const details: string[] = [];
  details.push(
    `Each year from ${folds[0]!.label} to ${folds.at(-1)!.label} it picked the setting that ${options.pickBy === "steady" ? "grew most steadily" : "made the most"} over the ${trainYears} year${trainYears === 1 ? "" : "s"} before, then traded it for that year only.`,
  );
  details.push(
    `Traded that way it grew ${pct(annual.walkForward)} a year. Just holding ${input.benchmarkSymbol} grew ${pct(annual.hold)} a year over the same ${n} year${n === 1 ? "" : "s"}; the settings as written grew ${pct(annual.asWritten)}.`,
  );
  if (annual.practice != null)
    details.push(
      `When they were picked, those settings had been growing ${pct(annual.practice)} a year. ${
        kept == null
          ? ""
          : kept >= 0.7
            ? "Most of that carried into the year after."
            : kept > 0
              ? `Only about ${Math.round(kept * 100)}% of that carried into the year after: the rest was the past flattering itself.`
              : "None of it carried into the year after."
      }`.trim(),
    );
  details.push(
    `The best single setting in hindsight (${input.describe(hind.c)}) made ${pct(annual.hindsight)} a year over those years, but you could only have known that afterwards. That gap is what picking settings from the past costs.`,
  );
  details.push(
    `It beat just holding ${input.benchmarkSymbol} in ${wonYears} of ${n} year${n === 1 ? "" : "s"}, and changed setting ${switches} time${switches === 1 ? "" : "s"}.`,
  );
  if (usable.length === 1)
    details.push(
      "With only one setting there's nothing to pick, so this is a plain year-by-year replay.",
    );

  const wfA = annual.walkForward ?? -1;
  const holdA = annual.hold ?? 0;
  let level: ReadingLevel;
  let headline: string;
  if (wfA <= 0) {
    level = "warning";
    headline = "Picking settings from the past and trading them forward lost money.";
  } else if (wfA < holdA) {
    level = "caution";
    headline = `Traded forward it made money, but less than just holding ${input.benchmarkSymbol}.`;
  } else if (kept != null && kept < 0.4) {
    level = "caution";
    headline = "It beat holding, but most of what the past promised didn't show up the year after.";
  } else {
    level = "good";
    headline = `Picking settings from the past and trading them forward still beat holding ${input.benchmarkSymbol}.`;
  }

  return {
    trainYears,
    pickBy: options.pickBy,
    folds,
    annual,
    total,
    hindsightPick: { x: hind.c.x, y: hind.c.y },
    kept,
    switches,
    curve,
    level,
    headline,
    details,
  };
}

/** Thin a daily curve to at most `max` points, keeping the first and last. */
export function thinCurve<T>(points: readonly T[], max = 600): T[] {
  if (points.length <= max) return [...points];
  const step = (points.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, i) => points[Math.round(i * step)]!);
}

// ---------- Putting it together ----------

const knobValue = (k: Knob, v: number) =>
  k.kind === "percent"
    ? `${v}%`
    : k.kind === "days" && !/days/i.test(k.label)
      ? `${v} days`
      : String(v);

/** "Days in the short average 20, Days in the long average 50" */
export function describeSquare(xKnob: Knob, yKnob: Knob | null) {
  return (c: { x: number; y: number | null }) =>
    yKnob && c.y !== null
      ? `${xKnob.label} ${knobValue(xKnob, c.x)}, ${yKnob.label} ${knobValue(yKnob, c.y)}`
      : `${xKnob.label} ${knobValue(xKnob, c.x)}`;
}

/** Runs a grid and both readings: what the worker stores. */
export type SettingsGridInput = SweepRunInput & {
  xKnob: Knob;
  yKnob: Knob | null;
  walkForward: WalkForwardOptions;
};

export function settingsGrid(input: SettingsGridInput): SweepResult {
  const t0 = Date.now();
  return gridReport(input, runSweep(input), t0);
}

/** `pause` should wait a tick (e.g. setImmediate) so timers and I/O get a turn between backtests. */
export async function settingsGridAsync(
  input: SettingsGridInput,
  pause: () => Promise<void>,
): Promise<SweepResult> {
  const t0 = Date.now();
  return gridReport(input, await runSweepAsync(input, pause), t0);
}

function gridReport(input: SettingsGridInput, run: SweepRunOutput, t0: number): SweepResult {
  const describe = describeSquare(input.xKnob, input.yKnob);
  const xValues = [...input.x.values];
  const yValues = input.y ? [...input.y.values] : null;
  const grid = readGrid({
    cells: run.cells,
    xValues,
    yValues,
    asWritten: run.asWritten,
    benchmarkTest: run.benchmark.test,
    benchmarkSymbol: input.spec.benchmark,
    describe,
  });
  const wf = walkForward({
    dates: run.dates,
    cells: run.cells,
    curves: run.curves,
    asWritten: run.asWritten,
    asWrittenCurve: run.asWrittenCurve,
    benchmarkCurve: run.benchmarkCurve,
    initialCapital: run.initialCapital,
    options: input.walkForward,
    describe,
    benchmarkSymbol: input.spec.benchmark,
  });
  const walk = "skipped" in wf ? null : { ...wf, curve: thinCurve(wf.curve) };
  return {
    engineVersion: ENGINE_VERSION,
    range: run.range,
    outOfSampleStart: run.outOfSampleStart,
    benchmarkSymbol: input.spec.benchmark,
    xKnob: input.xKnob,
    yKnob: input.yKnob,
    xValues,
    yValues,
    asWritten: run.asWritten,
    cells: run.cells,
    benchmark: run.benchmark,
    grid,
    walkForward: walk,
    ...("skipped" in wf ? { walkForwardSkipped: wf.skipped } : {}),
    runs: run.runs,
    ms: Date.now() - t0,
  };
}

import {
  INDICATOR_OUTPUTS,
  type Condition,
  type IndicatorSpec,
  type Num,
  type Operand,
  type StrategySpec,
} from "@strategy-lab/shared";

/**
 * Checks a strategy document before it's saved or run. Messages are written
 * for a person reading them in the editor: they say what's wrong and how to
 * fix it, and point at the exact spot with a path like `rules.entry[0].left`.
 */

export interface Issue {
  path: string;
  message: string;
}

export interface ValidationResult {
  ok: boolean;
  errors: Issue[];
  warnings: Issue[];
  /** Bars of history needed before every rule can be evaluated. */
  maxLookback: number;
  spec?: StrategySpec;
}

const PRICE_FIELDS = ["open", "high", "low", "close", "volume", "hl2", "hlc3"];
const POSITION_FIELDS = [
  "entryPrice",
  "barsHeld",
  "highestCloseSinceEntry",
  "lowestCloseSinceEntry",
  "unrealizedPct",
];
const COMPARE = ["gt", "gte", "lt", "lte", "eq"];
const ARITH = ["add", "sub", "mul", "div"];
const INDICATOR_DEFAULTS: Record<string, Record<string, number>> = {
  rsi: { period: 14 },
  atr: { period: 14 },
  macd: { fast: 12, slow: 26, signal: 9 },
  bbands: { period: 20, stdDev: 2 },
};

type Ctx = {
  errors: Issue[];
  warnings: Issue[];
  params: Record<string, number>;
  indicators: Record<string, IndicatorSpec>;
};

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

export function validateStrategy(input: unknown): ValidationResult {
  const ctx: Ctx = { errors: [], warnings: [], params: {}, indicators: {} };
  const err = (path: string, message: string) => ctx.errors.push({ path, message });
  const fail = (): ValidationResult => ({
    ok: false,
    errors: ctx.errors,
    warnings: ctx.warnings,
    maxLookback: 0,
  });

  if (!isObj(input)) {
    err("", "The strategy must be a JSON object, starting with {.");
    return fail();
  }
  const s = input;

  if (s.schemaVersion !== 1)
    err("schemaVersion", 'Set "schemaVersion": 1 (the only format version so far).');

  // Universe
  if (!isObj(s.universe))
    err("universe", 'Add a universe, e.g. { "type": "symbols", "symbols": ["SPY"] }.');
  else if (s.universe.type === "symbols") {
    const syms = s.universe.symbols;
    if (!Array.isArray(syms) || syms.length === 0)
      err("universe.symbols", 'List at least one ticker symbol to trade, e.g. ["SPY", "QQQ"].');
    else
      syms.forEach((x, i) => {
        if (typeof x !== "string" || !/^[A-Z][A-Z0-9.-]{0,9}$/.test(x))
          err(
            `universe.symbols[${i}]`,
            `"${String(x)}" doesn't look like a ticker. Use upper case, like "SPY".`,
          );
      });
  } else if (s.universe.type === "named") {
    err(
      "universe.type",
      'Named universes aren\'t supported yet. Use { "type": "symbols", "symbols": [...] }.',
    );
  } else err("universe.type", 'universe.type must be "symbols".');

  // Parameters
  if (s.parameters !== undefined) {
    if (!isObj(s.parameters)) err("parameters", "parameters must be an object of named numbers.");
    else
      for (const [name, p] of Object.entries(s.parameters)) {
        const path = `parameters.${name}`;
        if (!isObj(p) || typeof p.default !== "number" || !Number.isFinite(p.default)) {
          err(path, `Give "${name}" a numeric default, e.g. { "default": 50 }.`);
          continue;
        }
        if (typeof p.min === "number" && p.default < p.min)
          err(path, `default ${p.default} is below min ${p.min}.`);
        if (typeof p.max === "number" && p.default > p.max)
          err(path, `default ${p.default} is above max ${p.max}.`);
        if (p.integer === true && !Number.isInteger(p.default))
          err(path, `"${name}" is marked integer but its default isn't a whole number.`);
        ctx.params[name] = p.default;
      }
  }

  const resolve = (
    n: unknown,
    path: string,
    kind: "period" | "positive" | "nonneg",
  ): number | null => {
    let v: unknown = n;
    if (isObj(n) && typeof n.param === "string") {
      if (!(n.param in ctx.params)) {
        err(path, `Parameter "${n.param}" isn't declared. Add it under "parameters".`);
        return null;
      }
      v = ctx.params[n.param];
    }
    if (typeof v !== "number" || !Number.isFinite(v)) {
      err(path, 'Expected a number or { "param": "name" }.');
      return null;
    }
    if (kind === "period" && (!Number.isInteger(v) || v < 1)) {
      err(path, `Needs a whole number of days, 1 or more (got ${v}).`);
      return null;
    }
    if (kind === "positive" && !(v > 0)) {
      err(path, `Must be above 0 (got ${v}).`);
      return null;
    }
    if (kind === "nonneg" && v < 0) {
      err(path, `Can't be negative (got ${v}).`);
      return null;
    }
    return v;
  };

  // Indicators: shape first, then lookback via the dependency graph.
  const indicatorLookback: Record<string, number> = {};
  if (!isObj(s.indicators)) err("indicators", "Add an indicators object (it can be empty: {}).");
  else {
    ctx.indicators = s.indicators as Record<string, IndicatorSpec>;
    for (const [name, raw] of Object.entries(s.indicators)) {
      const path = `indicators.${name}`;
      if (!isObj(raw) || typeof raw.type !== "string" || !(raw.type in INDICATOR_OUTPUTS)) {
        err(
          path,
          `Unknown indicator type. Use one of: ${Object.keys(INDICATOR_OUTPUTS).join(", ")}.`,
        );
        continue;
      }
      if (raw.type === "atr" && raw.source !== undefined)
        ctx.warnings.push({
          path: `${path}.source`,
          message: "ATR always uses high, low and close; source is ignored.",
        });
      if (raw.source !== undefined && raw.type !== "atr") {
        const src = raw.source;
        if (typeof src === "string") {
          if (!PRICE_FIELDS.includes(src))
            err(
              `${path}.source`,
              `source must be one of ${PRICE_FIELDS.join(", ")}, or { "ref": "otherIndicator" }.`,
            );
        } else if (isObj(src) && typeof src.ref === "string") {
          checkRef(ctx, src.ref, src.output, `${path}.source`);
        } else
          err(`${path}.source`, 'source must be a price field like "close" or { "ref": "name" }.');
      }
    }
    // Cycle check + lookback.
    const state: Record<string, "visiting" | "done"> = {};
    const visit = (name: string, trail: string[]): number => {
      if (state[name] === "done") return indicatorLookback[name] ?? 0;
      if (state[name] === "visiting") {
        err(
          `indicators.${name}`,
          `Indicators refer to each other in a loop: ${[...trail, name].join(" → ")}.`,
        );
        return 0;
      }
      const spec = ctx.indicators[name] as unknown as Record<string, unknown> | undefined;
      if (!spec || !isObj(spec) || !(String(spec.type) in INDICATOR_OUTPUTS)) return 0;
      state[name] = "visiting";
      const path = `indicators.${name}`;
      const src = spec.source;
      const base =
        isObj(src) && typeof src.ref === "string" && src.ref in ctx.indicators
          ? visit(src.ref, [...trail, name])
          : 1;
      const d = INDICATOR_DEFAULTS[spec.type as string] ?? {};
      const num = (key: string, kind: "period" | "positive" = "period") =>
        spec[key] === undefined && d[key] !== undefined
          ? d[key]!
          : (resolve(spec[key], `${path}.${key}`, kind) ?? 1);
      let lb = base;
      switch (spec.type) {
        case "sma":
        case "highest":
        case "lowest":
          lb = base + num("period") - 1;
          break;
        case "bbands":
          lb = base + num("period") - 1;
          num("stdDev", "positive");
          break;
        case "rsi":
        case "atr":
          lb = base + num("period");
          break;
        case "ema":
          lb = base + 3 * num("period") - 1;
          break;
        case "macd": {
          const f = num("fast");
          const sl = num("slow");
          const sg = num("signal");
          if (f >= sl) err(path, `fast (${f}) must be shorter than slow (${sl}).`);
          lb = base + 3 * Math.max(f, sl) + sg - 1;
          break;
        }
      }
      indicatorLookback[name] = lb;
      state[name] = "done";
      return lb;
    };
    for (const name of Object.keys(ctx.indicators)) visit(name, []);
  }

  // Rules
  let ruleLookback = 1;
  const operand = (
    o: unknown,
    path: string,
    side: "entry" | "exit" | "sizing" | "rank",
  ): number => {
    if (!isObj(o)) {
      err(
        path,
        'Expected a value like { "price": "close" }, { "ref": "sma50" } or { "const": 30 }.',
      );
      return 1;
    }
    const offset = o.offset;
    let off = 0;
    if (offset !== undefined) {
      if (typeof offset !== "number" || !Number.isInteger(offset))
        err(`${path}.offset`, "offset must be a whole number of days back.");
      else if (offset < 0)
        err(
          `${path}.offset`,
          "offset can't be negative: that would read the future (look-ahead). Use 0 for today, 1 for yesterday.",
        );
      else off = offset;
    }
    if ("price" in o) {
      if (!PRICE_FIELDS.includes(String(o.price)))
        err(`${path}.price`, `price must be one of ${PRICE_FIELDS.join(", ")}.`);
      return 1 + off;
    }
    if ("ref" in o) {
      if (typeof o.ref !== "string") {
        err(`${path}.ref`, "ref must be an indicator name.");
        return 1;
      }
      checkRef(ctx, o.ref, o.output, path);
      return (indicatorLookback[o.ref] ?? 1) + off;
    }
    if ("const" in o) {
      if (typeof o.const !== "number" || !Number.isFinite(o.const))
        err(`${path}.const`, "const must be a number.");
      return 1;
    }
    if ("param" in o) {
      resolve(o, path, "nonneg");
      return 1;
    }
    if ("position" in o) {
      if (!POSITION_FIELDS.includes(String(o.position)))
        err(`${path}.position`, `position must be one of ${POSITION_FIELDS.join(", ")}.`);
      if (side === "entry" || side === "rank")
        err(
          path,
          "Position values (like entryPrice) only exist while holding, so they can only be used in exit rules.",
        );
      return 1;
    }
    if ("op" in o && ARITH.includes(String(o.op))) {
      if (!Array.isArray(o.args) || o.args.length !== 2) {
        err(`${path}.args`, `"${String(o.op)}" takes exactly two values in args.`);
        return 1;
      }
      return Math.max(
        operand(o.args[0], `${path}.args[0]`, side),
        operand(o.args[1], `${path}.args[1]`, side),
      );
    }
    err(
      path,
      'Not a recognised value. Use price, ref, const, param, position, or { "op": "add"|"sub"|"mul"|"div", "args": [a, b] }.',
    );
    return 1;
  };

  const condition = (c: unknown, path: string, side: "entry" | "exit"): number => {
    if (!isObj(c) || typeof c.op !== "string") {
      err(path, 'Expected a condition like { "op": "gt", "left": ..., "right": ... }.');
      return 1;
    }
    const op = c.op;
    if (COMPARE.includes(op)) {
      const l = operand(c.left, `${path}.left`, side);
      const r = operand(c.right, `${path}.right`, side);
      warnSelfBreakout(ctx, c as Condition, path);
      return Math.max(l, r);
    }
    if (op === "crossesAbove" || op === "crossesBelow")
      return (
        Math.max(operand(c.left, `${path}.left`, side), operand(c.right, `${path}.right`, side)) + 1
      );
    if (op === "between")
      return Math.max(
        operand(c.value, `${path}.value`, side),
        operand(c.low, `${path}.low`, side),
        operand(c.high, `${path}.high`, side),
      );
    if (op === "rising" || op === "falling") {
      const bars = c.bars;
      if (typeof bars !== "number" || !Number.isInteger(bars) || bars < 1)
        err(`${path}.bars`, "bars must be a whole number, 1 or more.");
      return operand(c.value, `${path}.value`, side) + (typeof bars === "number" ? bars : 1);
    }
    if (op === "all" || op === "any") {
      if (!Array.isArray(c.of) || c.of.length === 0) {
        err(`${path}.of`, `"${op}" needs a non-empty list of conditions in "of".`);
        return 1;
      }
      return Math.max(...c.of.map((x, i) => condition(x, `${path}.of[${i}]`, side)));
    }
    if (op === "not") return condition(c.of, `${path}.of`, side);
    if (op === "persisted") {
      const bars = c.bars;
      if (typeof bars !== "number" || !Number.isInteger(bars) || bars < 1)
        err(`${path}.bars`, "bars must be a whole number, 1 or more.");
      return condition(c.of, `${path}.of`, side) + (typeof bars === "number" ? bars - 1 : 0);
    }
    err(
      `${path}.op`,
      `Unknown operator "${op}". Use gt, gte, lt, lte, eq, crossesAbove, crossesBelow, between, rising, falling, all, any, not or persisted.`,
    );
    return 1;
  };

  if (!isObj(s.rules)) err("rules", 'Add rules: { "entry": [...], "exit": [...] }.');
  else {
    const { entry, exit } = s.rules;
    if (!Array.isArray(entry) || entry.length === 0)
      err("rules.entry", "Add at least one entry (buy) condition.");
    else
      entry.forEach(
        (c, i) =>
          (ruleLookback = Math.max(ruleLookback, condition(c, `rules.entry[${i}]`, "entry"))),
      );
    if (!Array.isArray(exit))
      err("rules.exit", "rules.exit must be a list (it may be empty if stops handle exits).");
    else
      exit.forEach(
        (c, i) => (ruleLookback = Math.max(ruleLookback, condition(c, `rules.exit[${i}]`, "exit"))),
      );
  }

  // Sizing
  if (!isObj(s.sizing)) err("sizing", 'Add sizing, e.g. { "type": "percentEquity", "value": 10 }.');
  else {
    const t = s.sizing.type;
    if (!["percentEquity", "fixedNotional", "fixedShares", "riskPercent"].includes(String(t)))
      err(
        "sizing.type",
        "sizing.type must be percentEquity, fixedNotional, fixedShares or riskPercent.",
      );
    const v = resolve(s.sizing.value, "sizing.value", "positive");
    if ((t === "percentEquity" || t === "riskPercent") && v != null && v > 100)
      err("sizing.value", "A percentage can't be above 100.");
    if (t === "riskPercent")
      ruleLookback = Math.max(
        ruleLookback,
        operand(s.sizing.stopDistance, "sizing.stopDistance", "sizing"),
      );
    if (
      s.sizing.rounding !== undefined &&
      s.sizing.rounding !== "whole" &&
      s.sizing.rounding !== "fractional"
    )
      err("sizing.rounding", 'rounding must be "whole" or "fractional".');
  }

  // Portfolio
  if (!isObj(s.portfolio))
    err("portfolio", 'Add portfolio, e.g. { "initialCapital": 100000, "maxPositions": 10 }.');
  else {
    if (typeof s.portfolio.initialCapital !== "number" || !(s.portfolio.initialCapital > 0))
      err("portfolio.initialCapital", "Starting money must be a number above 0.");
    const mp = s.portfolio.maxPositions;
    if (typeof mp !== "number" || !Number.isInteger(mp) || mp < 1)
      err("portfolio.maxPositions", "maxPositions must be a whole number, 1 or more.");
    if (s.portfolio.rankBy !== undefined) {
      const rb = s.portfolio.rankBy;
      if (!isObj(rb) || (rb.order !== "asc" && rb.order !== "desc"))
        err("portfolio.rankBy", 'rankBy needs { "value": ..., "order": "asc" | "desc" }.');
      else
        ruleLookback = Math.max(ruleLookback, operand(rb.value, "portfolio.rankBy.value", "rank"));
    }
  }

  // Stops
  let hasStop = false;
  if (s.stops !== undefined) {
    if (!isObj(s.stops)) err("stops", "stops must be an object.");
    else
      for (const [key, st] of Object.entries(s.stops)) {
        const path = `stops.${key}`;
        if (st === undefined) continue;
        hasStop = true;
        if (key === "timeStop") {
          if (!isObj(st)) err(path, 'timeStop needs { "maxBars": 20 }.');
          else resolve(st.maxBars, `${path}.maxBars`, "period");
          continue;
        }
        if (!["stopLoss", "takeProfit", "trailingStop"].includes(key)) {
          err(path, `Unknown stop "${key}". Use stopLoss, takeProfit, trailingStop or timeStop.`);
          continue;
        }
        if (!isObj(st)) {
          err(
            path,
            'A stop needs { "type": "percent", "value": 10 } or { "type": "atr", "ref": "atr14", "multiple": 2 }.',
          );
          continue;
        }
        if (st.type === "percent") {
          const v = resolve(st.value, `${path}.value`, "positive");
          if (v != null && v >= 100 && key !== "takeProfit")
            err(`${path}.value`, "A stop distance of 100% or more could never trigger.");
        } else if (st.type === "atr") {
          if (
            typeof st.ref !== "string" ||
            !(st.ref in ctx.indicators) ||
            ctx.indicators[st.ref]?.type !== "atr"
          )
            err(`${path}.ref`, "ref must name an indicator of type atr.");
          else ruleLookback = Math.max(ruleLookback, indicatorLookback[st.ref] ?? 1);
          resolve(st.multiple, `${path}.multiple`, "positive");
        } else err(`${path}.type`, 'type must be "percent" or "atr".');
        if (
          key === "trailingStop" &&
          st.anchor !== undefined &&
          st.anchor !== "highestClose" &&
          st.anchor !== "highestHigh"
        )
          err(`${path}.anchor`, 'anchor must be "highestClose" or "highestHigh".');
      }
  }

  // Validation rule 5: at least one way out.
  if (isObj(s.rules) && Array.isArray(s.rules.exit) && s.rules.exit.length === 0 && !hasStop)
    err(
      "rules.exit",
      "There's no way to sell: add an exit condition or a stop, or positions would be held forever.",
    );

  // Costs
  if (!isObj(s.costs))
    err("costs", 'Add costs, e.g. { "commission": { "perTrade": 0 }, "slippageBps": 5 }.');
  else {
    if (typeof s.costs.slippageBps !== "number" || s.costs.slippageBps < 0)
      err(
        "costs.slippageBps",
        "slippageBps must be 0 or more. 5 is a sensible default for big ETFs.",
      );
    else if (s.costs.slippageBps > 500)
      ctx.warnings.push({
        path: "costs.slippageBps",
        message: "Over 5% slippage per fill is extreme. Did you mean bps (1 bp = 0.01%)?",
      });
    if (!isObj(s.costs.commission))
      err("costs.commission", 'commission must be an object, e.g. { "perTrade": 0 }.');
    else
      for (const k of Object.keys(s.costs.commission)) {
        const v = s.costs.commission[k];
        if (!["perTrade", "perShare", "percent", "min"].includes(k))
          err(`costs.commission.${k}`, "Use perTrade, perShare, percent or min.");
        else if (typeof v !== "number" || v < 0)
          err(`costs.commission.${k}`, "Must be a number, 0 or more.");
      }
  }

  // Execution
  if (!isObj(s.execution))
    err("execution", 'Add execution: { "fillAt": "nextOpen", "stopTrigger": "close" }.');
  else {
    if (s.execution.fillAt !== "nextOpen")
      err("execution.fillAt", 'fillAt must be "nextOpen" (fill at the next day\'s open).');
    if (s.execution.stopTrigger !== "close" && s.execution.stopTrigger !== "intrabar")
      err("execution.stopTrigger", 'stopTrigger must be "close" or "intrabar".');
  }

  if (typeof s.benchmark !== "string" || !s.benchmark)
    err("benchmark", 'Set a benchmark ticker, usually "SPY".');

  const maxLookback = Math.max(ruleLookback, ...Object.values(indicatorLookback), 1);
  if (ctx.errors.length) return { ...fail(), maxLookback };
  return {
    ok: true,
    errors: [],
    warnings: ctx.warnings,
    maxLookback,
    spec: s as unknown as StrategySpec,
  };
}

function checkRef(ctx: Ctx, ref: string, output: unknown, path: string): void {
  const spec = ctx.indicators[ref];
  if (!spec) {
    const names = Object.keys(ctx.indicators);
    ctx.errors.push({
      path,
      message: `"${ref}" isn't a declared indicator.${names.length ? ` Declared: ${names.join(", ")}.` : ' Declare it under "indicators" first.'}`,
    });
    return;
  }
  const outputs: readonly string[] = INDICATOR_OUTPUTS[spec.type] ?? [];
  if (output !== undefined && !outputs.includes(String(output)))
    ctx.errors.push({
      path: `${path}.output`,
      message: `${spec.type} has outputs ${outputs.join(", ")}.`,
    });
  if (output === undefined && outputs.length > 1)
    ctx.errors.push({
      path,
      message: `${spec.type} has several lines (${outputs.join(", ")}). Pick one with "output".`,
    });
}

/** Spec section 5: close > highest(close, N) at offset 0 can never be true. */
function warnSelfBreakout(ctx: Ctx, c: Condition, path: string): void {
  if (!("left" in c)) return;
  const check = (a: Operand, b: Operand) => {
    if (!("price" in a) || !("ref" in b)) return;
    const ind = ctx.indicators[b.ref];
    if (!ind || (ind.type !== "highest" && ind.type !== "lowest")) return;
    const src = typeof ind.source === "string" ? ind.source : ind.source ? null : "close";
    if (src === a.price && (b.offset ?? 0) === 0 && (a.offset ?? 0) === 0)
      ctx.warnings.push({
        path,
        message: `${b.ref} includes today's ${a.price}, so comparing today's ${a.price} against it with gt/lt can never be true. Use "offset": 1 on ${b.ref} to compare against yesterday's channel.`,
      });
  };
  check(c.left, c.right);
  check(c.right, c.left);
}

/** Replace every { "param": name } with its value: defaults, then overrides. */
export function resolveParameters(
  spec: StrategySpec,
  overrides: Record<string, number> = {},
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, p] of Object.entries(spec.parameters ?? {})) out[k] = p.default;
  for (const [k, v] of Object.entries(overrides)) {
    if (!(k in out))
      throw new Error(
        `Unknown parameter "${k}". Declared: ${Object.keys(out).join(", ") || "none"}.`,
      );
    const p = spec.parameters![k]!;
    if ((p.min !== undefined && v < p.min) || (p.max !== undefined && v > p.max))
      throw new Error(
        `Parameter "${k}" = ${v} is outside its allowed range ${p.min ?? "-∞"} to ${p.max ?? "∞"}.`,
      );
    out[k] = v;
  }
  return out;
}

export function num(n: Num, params: Record<string, number>): number {
  if (typeof n === "number") return n;
  const v = params[n.param];
  if (v === undefined) throw new Error(`Parameter "${n.param}" isn't declared.`);
  return v;
}

/** Keys sorted, no whitespace: two specs with the same meaning give the same string. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (isObj(value)) {
    const keys = Object.keys(value)
      .filter((k) => value[k] !== undefined)
      .sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

"use client";

import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlined";
import Autocomplete from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import FormControlLabel from "@mui/material/FormControlLabel";
import IconButton from "@mui/material/IconButton";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { DEFAULT_ETF_UNIVERSE } from "@strategy-lab/engine";
import type {
  Condition,
  IndicatorSpec,
  IndicatorType,
  Num,
  PriceField,
  StrategySpec,
  Stops,
} from "@strategy-lab/shared";
import { useState } from "react";
import { Term } from "@/components/Term";
import { ETF_NAMES } from "@/lib/format";
import { ConditionEditor, NumField } from "./fields";
import {
  INDICATOR_FIELDS,
  INDICATOR_LABELS,
  defaultIndicator,
  freshName,
  isUsed,
  renameRef,
} from "./spec-helpers";

type Update = (fn: (s: StrategySpec) => StrategySpec) => void;

/** A ticker from the My stocks page whose prices are downloaded. */
export interface MyStockOption {
  symbol: string;
  name?: string;
}

/** A softly tinted, rounded well that groups one indicator or one condition. */
const INSET = {
  p: { xs: 1.5, sm: 2 },
  borderRadius: 3,
  bgcolor: "rgba(var(--mui-palette-text-primaryChannel) / 0.035)",
} as const;

function Section({
  title,
  help,
  children,
}: {
  title: React.ReactNode;
  help?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardContent sx={{ p: { xs: 2.5, sm: 3.5 }, "&:last-child": { pb: { xs: 2.5, sm: 3.5 } } }}>
        <Typography variant="h2" gutterBottom>
          {title}
        </Typography>
        {help && (
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5, maxWidth: 620 }}>
            {help}
          </Typography>
        )}
        {children}
      </CardContent>
    </Card>
  );
}

export function RuleBuilder({
  spec,
  update,
  myStocks = [],
}: {
  spec: StrategySpec;
  update: Update;
  myStocks?: MyStockOption[];
}) {
  return (
    <Stack spacing={3}>
      <UniverseSection spec={spec} update={update} myStocks={myStocks} />
      <IndicatorsSection spec={spec} update={update} />
      {Object.keys(spec.parameters ?? {}).length > 0 && (
        <ParametersSection spec={spec} update={update} />
      )}
      <RulesSection kind="entry" spec={spec} update={update} />
      <RulesSection kind="exit" spec={spec} update={update} />
      <StopsSection spec={spec} update={update} />
      <MoneySection spec={spec} update={update} myStocks={myStocks} />
    </Stack>
  );
}

function UniverseSection({
  spec,
  update,
  myStocks,
}: {
  spec: StrategySpec;
  update: Update;
  myStocks: MyStockOption[];
}) {
  if (spec.universe.type !== "symbols")
    return (
      <Section title="What it trades">
        <Typography variant="body2">
          Named universe “{spec.universe.id}”. Edit it in JSON.
        </Typography>
      </Section>
    );
  const symbols = spec.universe.symbols;
  const names: Record<string, string> = { ...ETF_NAMES };
  for (const m of myStocks) names[m.symbol] = `${m.name ?? m.symbol} (my stocks)`;
  const options = [...new Set([...myStocks.map((m) => m.symbol), ...DEFAULT_ETF_UNIVERSE])];
  const setSymbols = (v: string[]) =>
    update((s) => ({
      ...s,
      universe: {
        type: "symbols",
        symbols: [...new Set(v.map((x) => x.trim().toUpperCase()).filter(Boolean))],
      },
    }));
  return (
    <Section
      title={
        <>
          What it trades (<Term k="universe">universe</Term>)
        </>
      }
      help={
        <>
          The tickers the rules run on. The default list is <Term k="etf">ETFs</Term>, funds that
          hold many companies, so one company&apos;s bad news can&apos;t sink you. Stocks you added
          on the My stocks page are listed first. Each ticker is checked separately every day.
        </>
      }
    >
      <Autocomplete
        multiple
        freeSolo
        options={options}
        value={symbols}
        onChange={(_, v) => setSymbols(v)}
        renderOption={(props, option) => {
          const { key, ...rest } = props as typeof props & { key: string };
          return (
            <li key={key} {...rest}>
              <b style={{ width: 48, display: "inline-block" }}>{option}</b>
              <Typography variant="body2" color="text.secondary" component="span">
                {names[option] ?? ""}
              </Typography>
            </li>
          );
        }}
        renderInput={(params) => (
          <TextField {...params} size="small" label="Tickers" placeholder="Add a ticker" />
        )}
      />
      {myStocks.length > 0 && (
        <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
          <Button
            size="small"
            onClick={() => setSymbols([...symbols, ...myStocks.map((m) => m.symbol)])}
          >
            Add all my stocks
          </Button>
          <Button size="small" onClick={() => setSymbols(myStocks.map((m) => m.symbol))}>
            Only my stocks
          </Button>
        </Stack>
      )}
      <Stack direction="row" spacing={1} sx={{ mt: 1, flexWrap: "wrap", rowGap: 0.5 }}>
        {symbols.map((s) => (
          <Typography key={s} variant="caption" color="text.secondary">
            <b>{s}</b> {names[s] ?? "(not downloaded yet: add it on the My stocks page)"}
            {" · "}
          </Typography>
        ))}
      </Stack>
    </Section>
  );
}

function IndicatorsSection({ spec, update }: { spec: StrategySpec; update: Update }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const entries = Object.entries(spec.indicators);

  const add = (type: IndicatorType) => {
    setAnchor(null);
    update((s) => ({
      ...s,
      indicators: { ...s.indicators, [freshName(type, s.indicators)]: defaultIndicator(type) },
    }));
  };
  const setInd = (name: string, ind: IndicatorSpec) =>
    update((s) => ({ ...s, indicators: { ...s.indicators, [name]: ind } }));

  const commitRename = (from: string) => {
    const to = (names[from] ?? from).trim().replace(/[^A-Za-z0-9_]/g, "");
    setNames(({ [from]: _drop, ...rest }) => {
      void _drop;
      return rest;
    });
    if (!to || to === from || to in spec.indicators) return;
    update((s) => renameRef(s, from, to));
  };

  return (
    <Section
      title={
        <>
          <Term k="indicator">Indicators</Term>
        </>
      }
      help="Numbers calculated from recent prices, like a 50-day average. Give each a short name; the rules below refer to them by that name."
    >
      <Stack spacing={1.5}>
        {entries.length === 0 && (
          <Typography variant="body2" color="text.secondary">
            None yet. Rules can still compare prices with fixed numbers.
          </Typography>
        )}
        {entries.map(([name, ind]) => {
          const used = isUsed(spec, "ref", name);
          const hasSource = ind.type !== "atr";
          const src = "source" in ind ? ind.source : undefined;
          return (
            <Stack
              key={name}
              direction="row"
              spacing={1}
              sx={{ ...INSET, alignItems: "flex-start" }}
            >
              <Stack
                direction="row"
                useFlexGap
                spacing={1}
                sx={{ flexGrow: 1, alignItems: "flex-start", flexWrap: "wrap", rowGap: 1.5 }}
              >
                <TextField
                  size="small"
                  label="Name"
                  value={names[name] ?? name}
                  onChange={(e) => setNames((n) => ({ ...n, [name]: e.target.value }))}
                  onBlur={() => commitRename(name)}
                  onKeyDown={(e) => e.key === "Enter" && commitRename(name)}
                  sx={{ width: 120 }}
                />
                <TextField
                  select
                  size="small"
                  label="Type"
                  value={ind.type}
                  onChange={(e) => setInd(name, defaultIndicator(e.target.value as IndicatorType))}
                  sx={{ width: 210 }}
                >
                  {Object.entries(INDICATOR_LABELS).map(([k, l]) => (
                    <MenuItem key={k} value={k}>
                      {l}
                    </MenuItem>
                  ))}
                </TextField>
                {INDICATOR_FIELDS[ind.type].map((f) => (
                  <NumField
                    key={f.key}
                    label={f.label}
                    spec={spec}
                    width={90}
                    value={(ind as unknown as Record<string, Num | undefined>)[f.key] ?? f.dflt}
                    onChange={(v) => setInd(name, { ...ind, [f.key]: v } as IndicatorSpec)}
                  />
                ))}
                {hasSource && (typeof src === "string" || src === undefined) && (
                  <TextField
                    select
                    size="small"
                    label="Of"
                    value={src ?? "close"}
                    onChange={(e) =>
                      setInd(name, {
                        ...ind,
                        source: e.target.value as PriceField,
                      } as IndicatorSpec)
                    }
                    sx={{ width: 100 }}
                  >
                    {["close", "open", "high", "low", "volume"].map((p) => (
                      <MenuItem key={p} value={p}>
                        {p}
                      </MenuItem>
                    ))}
                  </TextField>
                )}
                {hasSource && src !== undefined && typeof src === "object" && (
                  <Chip size="small" label={`of ${src.ref}`} sx={{ mt: 1 }} />
                )}
              </Stack>
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ mt: 1, whiteSpace: "nowrap" }}
              >
                <Term k={ind.type}>About</Term>
              </Typography>
              <Tooltip
                title={used ? "A rule uses this. Remove it from the rules first." : "Remove"}
              >
                <span>
                  <IconButton
                    size="small"
                    disabled={used}
                    aria-label={`Remove ${name}`}
                    onClick={() =>
                      update((s) => {
                        const { [name]: _gone, ...rest } = s.indicators;
                        void _gone;
                        return { ...s, indicators: rest };
                      })
                    }
                  >
                    <DeleteOutlineIcon fontSize="small" />
                  </IconButton>
                </span>
              </Tooltip>
            </Stack>
          );
        })}
      </Stack>
      <Button startIcon={<AddIcon />} sx={{ mt: 2 }} onClick={(e) => setAnchor(e.currentTarget)}>
        Add indicator
      </Button>
      <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)}>
        {Object.entries(INDICATOR_LABELS).map(([k, l]) => (
          <MenuItem key={k} onClick={() => add(k as IndicatorType)}>
            {l}
          </MenuItem>
        ))}
      </Menu>
    </Section>
  );
}

function ParametersSection({ spec, update }: { spec: StrategySpec; update: Update }) {
  const params = spec.parameters ?? {};
  return (
    <Section
      title={<Term k="parameter">Parameters</Term>}
      help="Named numbers used in several places. Changing one here changes it everywhere. Be careful: trying lots of values and keeping the best one is how overfitting happens."
    >
      <Stack spacing={1.5}>
        {Object.entries(params).map(([name, p]) => (
          <Stack
            key={name}
            direction="row"
            useFlexGap
            spacing={1.5}
            sx={{ alignItems: "center", flexWrap: "wrap", rowGap: 1 }}
          >
            <Typography sx={{ width: 110, fontWeight: 600 }}>{name}</Typography>
            <TextField
              size="small"
              type="number"
              label="Value"
              value={p.default}
              onChange={(e) =>
                update((s) => ({
                  ...s,
                  parameters: {
                    ...s.parameters,
                    [name]: { ...p, default: Number(e.target.value) || 0 },
                  },
                }))
              }
              sx={{ width: 100, flexShrink: 0 }}
            />
            <Typography variant="body2" color="text.secondary" sx={{ flex: "1 1 220px" }}>
              {p.description ?? ""}
              {p.min !== undefined && p.max !== undefined
                ? ` (sensible range ${p.min} to ${p.max})`
                : ""}
            </Typography>
          </Stack>
        ))}
      </Stack>
    </Section>
  );
}

function RulesSection({
  kind,
  spec,
  update,
}: {
  kind: "entry" | "exit";
  spec: StrategySpec;
  update: Update;
}) {
  const list = spec.rules[kind];
  const set = (fn: (l: Condition[]) => Condition[]) =>
    update((s) => ({ ...s, rules: { ...s.rules, [kind]: fn(s.rules[kind]) } }));
  const firstInd = Object.keys(spec.indicators)[0];
  const blank: Condition = {
    op: kind === "entry" ? "gt" : "lt",
    left: { price: "close" },
    right: firstInd ? { ref: firstInd } : { const: 0 },
  };
  return (
    <Section
      title={
        kind === "entry" ? (
          <>
            <Term k="entryRule">Buy</Term> when ALL of these are true
          </>
        ) : (
          <>
            <Term k="exitRule">Sell</Term> when ANY of these is true
          </>
        )
      }
      help={
        kind === "entry"
          ? "Checked after each day's close for every ticker you don't own yet. If all are true, the buy happens at the next day's opening price."
          : "Checked after each day's close for every ticker you own. If any is true, the sale happens at the next day's open. You can leave this empty if a stop (below) handles selling."
      }
    >
      <Stack spacing={1.5}>
        {list.length === 0 && (
          <Typography variant="body2" color="text.secondary">
            {kind === "entry"
              ? "No buy conditions yet. Add at least one."
              : "No sell conditions. Positions are only sold by stops."}
          </Typography>
        )}
        {list.map((c, i) => (
          <Box key={i} sx={INSET}>
            <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 1.5 }}>
              <Chip
                size="small"
                color={i === 0 ? "default" : "primary"}
                label={
                  i === 0
                    ? kind === "entry"
                      ? "Buy if"
                      : "Sell if"
                    : kind === "entry"
                      ? "And"
                      : "Or"
                }
                sx={{ fontWeight: 600 }}
              />
              <Typography variant="caption" color="text.secondary">
                Condition {i + 1}
              </Typography>
              <Box sx={{ flexGrow: 1 }} />
              <IconButton
                size="small"
                color="error"
                aria-label={`Remove condition ${i + 1}`}
                onClick={() => set((l) => l.filter((_, j) => j !== i))}
              >
                <DeleteOutlineIcon fontSize="small" />
              </IconButton>
            </Stack>
            <ConditionEditor
              value={c}
              spec={spec}
              allowPosition={kind === "exit"}
              onChange={(nc) => set((l) => l.map((x, j) => (j === i ? nc : x)))}
            />
          </Box>
        ))}
      </Stack>
      <Button startIcon={<AddIcon />} sx={{ mt: 2 }} onClick={() => set((l) => [...l, blank])}>
        Add {kind === "entry" ? "buy" : "sell"} condition
      </Button>
    </Section>
  );
}

const STOP_INFO: {
  key: keyof Stops;
  label: string;
  unit: string;
  dflt: number;
}[] = [
  {
    key: "stopLoss",
    label: "Stop loss: sell if the close falls this far below the price paid",
    unit: "%",
    dflt: 8,
  },
  {
    key: "trailingStop",
    label: "Trailing stop: sell if the close falls this far below its best close since buying",
    unit: "%",
    dflt: 10,
  },
  {
    key: "takeProfit",
    label: "Take profit: sell once the close rises this far above the price paid",
    unit: "%",
    dflt: 25,
  },
  {
    key: "timeStop",
    label: "Time stop: sell after holding this many trading days",
    unit: "days",
    dflt: 20,
  },
];

function StopsSection({ spec, update }: { spec: StrategySpec; update: Update }) {
  const stops = spec.stops ?? {};
  const setStop = (key: keyof Stops, v: Stops[keyof Stops] | undefined) =>
    update((s) => {
      const next: Stops = { ...(s.stops ?? {}) };
      if (v === undefined) delete next[key];
      else (next as Record<string, unknown>)[key] = v;
      const { stops: _old, ...rest } = s;
      void _old;
      return Object.keys(next).length ? { ...rest, stops: next } : rest;
    });
  return (
    <Section
      title="Stops"
      help="Automatic sells that don't depend on your sell rules. They're checked at each day's close and sell at the next open, so the real sale price can be worse than the stop level if the price gaps down overnight."
    >
      <Stack spacing={1.5}>
        {STOP_INFO.map((info) => {
          const cur = stops[info.key];
          const on = cur !== undefined;
          const isAtr = on && info.key !== "timeStop" && (cur as { type: string }).type === "atr";
          return (
            <Stack key={info.key} direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
              <FormControlLabel
                sx={{ flexGrow: 1, mr: 0 }}
                control={
                  <Switch
                    checked={on}
                    onChange={(e) =>
                      setStop(
                        info.key,
                        e.target.checked
                          ? info.key === "timeStop"
                            ? { maxBars: info.dflt }
                            : info.key === "trailingStop"
                              ? { type: "percent", value: info.dflt, anchor: "highestClose" }
                              : { type: "percent", value: info.dflt }
                          : undefined,
                      )
                    }
                  />
                }
                label={
                  <Typography variant="body2">
                    <Term k={info.key}>{info.label.split(":")[0]}</Term>:{info.label.split(":")[1]}
                  </Typography>
                }
              />
              {on && isAtr && <Chip size="small" label="ATR-based (edit in JSON)" />}
              {on && !isAtr && (
                <NumField
                  label={info.unit}
                  spec={spec}
                  width={90}
                  value={
                    info.key === "timeStop"
                      ? (cur as { maxBars: Num }).maxBars
                      : (cur as { value: Num }).value
                  }
                  onChange={(v) =>
                    setStop(
                      info.key,
                      info.key === "timeStop"
                        ? { maxBars: v }
                        : ({ ...(cur as object), value: v } as Stops["stopLoss"]),
                    )
                  }
                />
              )}
            </Stack>
          );
        })}
      </Stack>
    </Section>
  );
}

function MoneySection({
  spec,
  update,
  myStocks,
}: {
  spec: StrategySpec;
  update: Update;
  myStocks: MyStockOption[];
}) {
  const sz = spec.sizing;
  return (
    <Section
      title="Money: size, costs and the comparison"
      help="How much each buy uses, what trading costs, and which fund to compare against."
    >
      <Stack spacing={2}>
        <Stack
          direction="row"
          spacing={1.5}
          sx={{ alignItems: "center", flexWrap: "wrap", rowGap: 1.5 }}
        >
          <TextField
            select
            size="small"
            label={<Term k="sizing">Each buy uses</Term>}
            value={sz.type}
            onChange={(e) => {
              const t = e.target.value as "percentEquity" | "fixedNotional" | "fixedShares";
              update((s) => ({
                ...s,
                sizing: {
                  type: t,
                  value: t === "percentEquity" ? 10 : t === "fixedNotional" ? 10000 : 100,
                  rounding: "whole",
                },
              }));
            }}
            sx={{ width: 210 }}
          >
            <MenuItem value="percentEquity">A percent of the account</MenuItem>
            <MenuItem value="fixedNotional">A fixed dollar amount</MenuItem>
            <MenuItem value="fixedShares">A fixed number of shares</MenuItem>
            <MenuItem value="riskPercent" disabled>
              Risk-based (edit in JSON)
            </MenuItem>
          </TextField>
          {sz.type !== "riskPercent" && (
            <NumField
              label={
                sz.type === "percentEquity" ? "%" : sz.type === "fixedNotional" ? "$" : "shares"
              }
              spec={spec}
              value={sz.value}
              onChange={(v) =>
                update((s) => ({
                  ...s,
                  sizing: { ...s.sizing, value: v } as StrategySpec["sizing"],
                }))
              }
            />
          )}
          <TextField
            size="small"
            type="number"
            label={<Term k="maxPositions">Max positions</Term>}
            value={spec.portfolio.maxPositions}
            onChange={(e) =>
              update((s) => ({
                ...s,
                portfolio: {
                  ...s.portfolio,
                  maxPositions: Math.max(1, Math.floor(Number(e.target.value) || 1)),
                },
              }))
            }
            sx={{ width: 130 }}
          />
          <TextField
            size="small"
            type="number"
            label={<Term k="initialCapital">Starting money ($)</Term>}
            value={spec.portfolio.initialCapital}
            onChange={(e) =>
              update((s) => ({
                ...s,
                portfolio: { ...s.portfolio, initialCapital: Number(e.target.value) || 0 },
              }))
            }
            sx={{ width: 170 }}
          />
        </Stack>
        {sz.type === "percentEquity" &&
          typeof sz.value === "number" &&
          sz.value * spec.portfolio.maxPositions > 100 && (
            <Typography variant="body2" color="warning.main">
              {sz.value}% × {spec.portfolio.maxPositions} positions is more than 100% of the
              account, so later buys will be cut down to the cash that&apos;s left.
            </Typography>
          )}
        <Stack
          direction="row"
          spacing={1.5}
          sx={{ alignItems: "center", flexWrap: "wrap", rowGap: 1.5 }}
        >
          <TextField
            size="small"
            type="number"
            label={<Term k="commission">Commission per trade ($)</Term>}
            value={spec.costs.commission.perTrade ?? 0}
            onChange={(e) =>
              update((s) => ({
                ...s,
                costs: {
                  ...s.costs,
                  commission: { ...s.costs.commission, perTrade: Number(e.target.value) || 0 },
                },
              }))
            }
            sx={{ width: 200 }}
          />
          <TextField
            size="small"
            type="number"
            label={<Term k="slippage">Slippage (bps)</Term>}
            value={spec.costs.slippageBps}
            onChange={(e) =>
              update((s) => ({
                ...s,
                costs: { ...s.costs, slippageBps: Number(e.target.value) || 0 },
              }))
            }
            helperText={`${(spec.costs.slippageBps / 100).toFixed(2)}% worse price per fill`}
            sx={{ width: 160 }}
          />
          <TextField
            select
            size="small"
            label={<Term k="benchmark">Compare with</Term>}
            value={spec.benchmark}
            onChange={(e) => update((s) => ({ ...s, benchmark: e.target.value }))}
            sx={{ width: 150 }}
          >
            {[
              ...new Set([
                spec.benchmark,
                ...DEFAULT_ETF_UNIVERSE,
                ...myStocks.map((m) => m.symbol),
              ]),
            ].map((t) => (
              <MenuItem key={t} value={t}>
                {t}
              </MenuItem>
            ))}
          </TextField>
        </Stack>
      </Stack>
    </Section>
  );
}

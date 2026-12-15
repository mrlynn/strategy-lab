"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import FormControlLabel from "@mui/material/FormControlLabel";
import MenuItem from "@mui/material/MenuItem";
import Radio from "@mui/material/Radio";
import RadioGroup from "@mui/material/RadioGroup";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { axisValues } from "@strategy-lab/engine";
import {
  MAX_SWEEP_CELLS,
  MAX_SWEEP_VALUES,
  type Knob,
  type WalkForwardPick,
} from "@strategy-lab/shared";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { startGrid } from "@/app/grids/actions";
import { Term } from "@/components/Term";

interface Side {
  key: string;
  from: string;
  to: string;
  step: string;
}

const sideFor = (k: Knob | undefined): Side =>
  k
    ? { key: k.key, from: String(k.min), to: String(k.max), step: String(k.step) }
    : { key: "", from: "", to: "", step: "" };

function valuesOf(side: Side, knob: Knob | undefined): number[] {
  if (!knob) return [];
  const from = Number(side.from);
  const to = Number(side.to);
  const step = Number(side.step);
  if (![from, to, step].every(Number.isFinite) || step <= 0 || to < from) return [];
  return axisValues(from, to, step, knob.integer);
}

/** How many values a range would give before the cap, so the form can warn. */
function rawCount(side: Side): number {
  const from = Number(side.from);
  const to = Number(side.to);
  const step = Number(side.step);
  if (![from, to, step].every(Number.isFinite) || step <= 0 || to < from) return 0;
  return Math.floor((to - from) / step + 1e-9) + 1;
}

const unit = (k: Knob) =>
  k.kind === "days" ? "days" : k.kind === "percent" ? "%" : k.kind === "multiple" ? "×" : "";

function SidePicker({
  title,
  knobs,
  side,
  onChange,
  optional,
  exclude,
}: {
  title: string;
  knobs: Knob[];
  side: Side;
  onChange: (s: Side) => void;
  optional?: boolean;
  exclude?: string;
}) {
  const knob = knobs.find((k) => k.key === side.key);
  const values = valuesOf(side, knob);
  const tooMany = rawCount(side) > MAX_SWEEP_VALUES;
  return (
    <Stack spacing={1.5}>
      <TextField
        select
        label={title}
        value={side.key}
        onChange={(e) =>
          onChange(sideFor(knobs.find((k) => k.key === e.target.value)) ?? { ...side, key: "" })
        }
        fullWidth
      >
        {optional && (
          <MenuItem value="">
            <em>Nothing: just one number (a single row of squares)</em>
          </MenuItem>
        )}
        {knobs
          .filter((k) => k.key !== exclude)
          .map((k) => (
            <MenuItem key={k.key} value={k.key}>
              {k.label} (now {k.default}
              {unit(k) === "%" ? "%" : unit(k) ? ` ${unit(k)}` : ""})
            </MenuItem>
          ))}
      </TextField>
      {knob && (
        <>
          <Stack direction="row" spacing={1.5}>
            {(["from", "to", "step"] as const).map((f) => (
              <TextField
                key={f}
                label={f === "from" ? "From" : f === "to" ? "To" : "Step"}
                type="number"
                size="small"
                value={side[f]}
                onChange={(e) => onChange({ ...side, [f]: e.target.value })}
                slotProps={{ htmlInput: { step: knob.integer ? 1 : "any", min: 0 } }}
                sx={{ flex: 1 }}
              />
            ))}
          </Stack>
          <Typography variant="caption" color={tooMany ? "error" : "text.secondary"}>
            {values.length
              ? `Tries ${values.join(", ")}${tooMany ? ` (cut to ${MAX_SWEEP_VALUES}; use a bigger step)` : ""}.`
              : "Check the range: the step has to be above zero and From below To."}
          </Typography>
        </>
      )}
    </Stack>
  );
}

/** The "try many settings" form: one or two numbers, their ranges, dates and the walk-forward options. */
export function GridSetup({
  strategyId,
  knobs,
  coverage,
}: {
  strategyId: string;
  knobs: Knob[];
  coverage: { first: string | null; last: string | null };
}) {
  const router = useRouter();
  const [x, setX] = useState<Side>(sideFor(knobs[0]));
  const [y, setY] = useState<Side>(sideFor(knobs[1]));
  const [start, setStart] = useState(coverage.first ?? "2016-01-04");
  const [end, setEnd] = useState(coverage.last ?? new Date().toISOString().slice(0, 10));
  const [trainYears, setTrainYears] = useState("3");
  const [pickBy, setPickBy] = useState<WalkForwardPick>("growth");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const xKnob = knobs.find((k) => k.key === x.key);
  const yKnob = knobs.find((k) => k.key === y.key);
  const xs = valuesOf(x, xKnob);
  const ys = yKnob ? valuesOf(y, yKnob) : [];
  const cells = xs.length * (yKnob ? ys.length : 1);
  const years = useMemo(() => {
    const a = Date.parse(start);
    const b = Date.parse(end);
    return Number.isFinite(a) && Number.isFinite(b) ? (b - a) / (365.25 * 86_400_000) : 0;
  }, [start, end]);
  const testYears = Math.max(0, Math.floor(years) - Number(trainYears));

  const submit = () => {
    setError(null);
    startTransition(async () => {
      const r = await startGrid({
        strategyId,
        range: { start, end },
        x: { key: x.key, values: xs },
        ...(yKnob ? { y: { key: y.key, values: ys } } : {}),
        trainYears: Number(trainYears),
        pickBy,
      });
      if (r.ok) router.push(`/grids/${r.sweepId}`);
      else setError(r.error);
    });
  };

  return (
    <Stack spacing={3}>
      <Box>
        <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
          1. Which numbers should it try?
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Pick one or two numbers from the rules. Every combination becomes one square on the{" "}
          <Term k="heatmap">heatmap</Term>, and each square is a full backtest. The ranges start
          about half and one and a half times the current value.
        </Typography>
        <Box
          sx={{
            display: "grid",
            gap: 3,
            gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
          }}
        >
          <SidePicker
            title="Across (first number)"
            knobs={knobs}
            side={x}
            onChange={setX}
            {...(y.key ? { exclude: y.key } : {})}
          />
          <SidePicker
            title="Down (second number)"
            knobs={knobs}
            side={y}
            onChange={setY}
            optional
            exclude={x.key}
          />
        </Box>
      </Box>

      <Box>
        <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
          2. Over which years?
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Use as much history as you have: the walk-forward test needs several years. The usual{" "}
          <Term k="outOfSample">test period</Term> (the last part, kept back) still applies to the
          heatmap.
        </Typography>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
          <TextField
            label="Start"
            type="date"
            value={start}
            onChange={(e) => setStart(e.target.value)}
            slotProps={{ inputLabel: { shrink: true } }}
          />
          <TextField
            label="End"
            type="date"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
            slotProps={{ inputLabel: { shrink: true } }}
          />
        </Stack>
      </Box>

      <Box>
        <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
          3. How should the <Term k="walkForward">walk-forward test</Term> pick?
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Each year it looks back over the <Term k="practicePeriod">practice years</Term>, picks the
          square that did best there, and then only counts how that square did in the year after.
          That&apos;s what you could really have done.
        </Typography>
        <Stack
          direction={{ xs: "column", sm: "row" }}
          spacing={3}
          sx={{ alignItems: "flex-start" }}
        >
          <TextField
            select
            label="Practice years"
            value={trainYears}
            onChange={(e) => setTrainYears(e.target.value)}
            sx={{ minWidth: 180 }}
            helperText={
              testYears > 0
                ? `About ${testYears} year${testYears === 1 ? "" : "s"} to test`
                : "Too few years: use a longer range"
            }
          >
            {[1, 2, 3, 4, 5].map((n) => (
              <MenuItem key={n} value={String(n)}>
                {n} year{n === 1 ? "" : "s"}
              </MenuItem>
            ))}
          </TextField>
          <RadioGroup value={pickBy} onChange={(e) => setPickBy(e.target.value as WalkForwardPick)}>
            <FormControlLabel
              value="growth"
              control={<Radio />}
              label="The one that made the most money"
            />
            <FormControlLabel
              value="steady"
              control={<Radio />}
              label={
                <>
                  The one that grew most steadily (best <Term k="sharpe">Sharpe ratio</Term>)
                </>
              }
            />
          </RadioGroup>
        </Stack>
      </Box>

      {error && <Alert severity="error">{error}</Alert>}
      {cells > MAX_SWEEP_CELLS && (
        <Alert severity="warning">
          That&apos;s {cells} squares; the most is {MAX_SWEEP_CELLS}. Use a bigger step or fewer
          values.
        </Alert>
      )}
      <Stack direction="row" spacing={2} sx={{ alignItems: "center" }}>
        <Button
          variant="contained"
          size="large"
          disabled={pending || !cells || cells > MAX_SWEEP_CELLS}
          onClick={submit}
        >
          {pending ? "Starting…" : `Run ${cells + 1} backtests`}
        </Button>
        <Typography variant="body2" color="text.secondary">
          {cells} square{cells === 1 ? "" : "s"} plus the rules as written. It runs in the
          background; most grids take under a minute.
        </Typography>
      </Stack>
    </Stack>
  );
}

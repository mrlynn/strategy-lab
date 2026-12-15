"use client";

import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { alpha, useTheme } from "@mui/material/styles";
import type { CellStats, Knob, SweepCell } from "@strategy-lab/shared";
import { useState } from "react";
import { Term } from "@/components/Term";
import { FIGURE } from "@/fonts";
import { day, fixed, signedPct } from "@/lib/format";

type Metric = "cagr" | "maxDrawdown" | "sharpe";

const METRICS: { key: Metric; label: string; term: string }[] = [
  { key: "cagr", label: "Growth per year", term: "cagr" },
  { key: "maxDrawdown", label: "Worst drop", term: "maxDrawdown" },
  { key: "sharpe", label: "Steadiness", term: "sharpe" },
];

const value = (s: CellStats | null, m: Metric): number | null =>
  s == null
    ? null
    : m === "cagr"
      ? (s.cagr ?? s.totalReturn)
      : m === "sharpe"
        ? s.sharpe
        : s.maxDrawdown;

const show = (v: number | null, m: Metric) =>
  v == null ? "—" : m === "sharpe" ? fixed(v, 2) : signedPct(v, m === "cagr" ? 1 : 0);

const knobUnit = (k: Knob, v: number) =>
  k.kind === "percent" ? `${v}%` : k.kind === "multiple" ? `${v}×` : String(v);

/**
 * Two heatmaps side by side: the practice years (what you'd tune on) and the
 * kept-back test years (what actually counts). Each square is one backtest.
 * Green made money, red lost it; for "worst drop" lighter is better.
 */
export function Heatmaps({
  cells,
  xKnob,
  yKnob,
  xValues,
  yValues,
  asWritten,
  bestPractice,
  benchmark,
  benchmarkSymbol,
  range,
  outOfSampleStart,
}: {
  cells: SweepCell[];
  xKnob: Knob;
  yKnob: Knob | null;
  xValues: number[];
  yValues: number[] | null;
  asWritten: { x: number; y: number | null };
  bestPractice: { x: number; y: number | null } | null;
  benchmark: { practice: CellStats | null; test: CellStats | null };
  benchmarkSymbol: string;
  range: { start: string; end: string };
  outOfSampleStart: string;
}) {
  const [metric, setMetric] = useState<Metric>("cagr");
  const ys = yValues ?? [null];
  const at = new Map(cells.map((c) => [`${c.x}|${c.y}`, c]));
  // One color scale for both maps, so the same color means the same number.
  const all = cells.flatMap((c) => [value(c.practice, metric), value(c.test, metric)]);
  const scale = Math.max(1e-9, ...all.map((v) => Math.abs(v ?? 0)));

  return (
    <Stack spacing={2}>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={2}
        sx={{ alignItems: { sm: "center" }, justifyContent: "space-between" }}
      >
        <Typography variant="body2" color="text.secondary" sx={{ maxWidth: "80ch" }}>
          Each square is one full backtest. <b>Across:</b> {xKnob.label}.
          {yKnob && (
            <>
              {" "}
              <b>Down:</b> {yKnob.label}.
            </>
          )}{" "}
          The dashed outline is the rules as written; the star is the best square in practice.
        </Typography>
        <ToggleButtonGroup
          size="small"
          exclusive
          value={metric}
          onChange={(_, v: Metric | null) => v && setMetric(v)}
        >
          {METRICS.map((m) => (
            <ToggleButton key={m.key} value={m.key} sx={{ textTransform: "none", px: 1.5 }}>
              {m.label}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      </Stack>
      <Box
        sx={{
          display: "grid",
          gap: 3,
          // Side by side only when both maps fit; wide grids stack.
          gridTemplateColumns:
            xValues.length <= 7 ? { xs: "1fr", lg: "1fr 1fr" } : { xs: "1fr", xl: "1fr 1fr" },
        }}
      >
        {(["practice", "test"] as const).map((period) => (
          <Box key={period} sx={{ minWidth: 0 }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
              {period === "practice" ? (
                <>
                  <Term k="inSample">Practice years</Term>: {day(range.start)} to{" "}
                  {day(outOfSampleStart)}
                </>
              ) : (
                <>
                  <Term k="outOfSample">Test years</Term>: {day(outOfSampleStart)} to{" "}
                  {day(range.end)}
                </>
              )}
            </Typography>
            <Typography variant="caption" color="text.secondary" component="p" sx={{ mb: 1 }}>
              {period === "practice"
                ? "What you'd look at while tuning. Flattering by design."
                : "Kept back and never tuned on. This is the one that counts."}{" "}
              Just holding {benchmarkSymbol}:{" "}
              <Box component="span" sx={FIGURE}>
                {show(value(benchmark[period], metric), metric)}
              </Box>
              {metric === "cagr" ? " a year" : ""}.
            </Typography>
            <Box sx={{ overflowX: "auto" }}>
              <Box
                role="grid"
                aria-label={`${period === "practice" ? "Practice" : "Test"} heatmap`}
                sx={{
                  display: "grid",
                  gridTemplateColumns: `${yKnob ? "auto " : ""}repeat(${xValues.length}, minmax(48px, 1fr))`,
                  gap: "3px",
                  minWidth: xValues.length * 51 + (yKnob ? 50 : 0),
                }}
              >
                {yKnob && <Box />}
                {xValues.map((x) => (
                  <Typography
                    key={`h${x}`}
                    variant="caption"
                    color="text.secondary"
                    sx={{
                      ...FIGURE,
                      textAlign: "center",
                      fontWeight: x === asWritten.x ? 700 : 400,
                    }}
                  >
                    {knobUnit(xKnob, x)}
                  </Typography>
                ))}
                {ys.map((y) => [
                  yKnob ? (
                    <Typography
                      key={`r${y}`}
                      variant="caption"
                      color="text.secondary"
                      sx={{
                        ...FIGURE,
                        alignSelf: "center",
                        textAlign: "right",
                        pr: 1,
                        fontWeight: y === asWritten.y ? 700 : 400,
                      }}
                    >
                      {knobUnit(yKnob, y!)}
                    </Typography>
                  ) : null,
                  ...xValues.map((x) => {
                    const c = at.get(`${x}|${y}`);
                    return (
                      <Square
                        key={`${x}|${y}`}
                        cell={c ?? null}
                        stats={c ? c[period] : null}
                        metric={metric}
                        scale={scale}
                        isAsWritten={x === asWritten.x && y === asWritten.y}
                        isBest={!!bestPractice && x === bestPractice.x && y === bestPractice.y}
                        xKnob={xKnob}
                        yKnob={yKnob}
                        periodWord={period === "practice" ? "practice years" : "test years"}
                      />
                    );
                  }),
                ])}
              </Box>
            </Box>
          </Box>
        ))}
      </Box>
      <Legend metric={metric} scale={scale} />
    </Stack>
  );
}

function useColor() {
  const theme = useTheme();
  return (v: number | null, metric: Metric, scale: number) => {
    if (v == null) return theme.palette.action.disabledBackground;
    const t = Math.min(1, Math.abs(v) / scale);
    // Worst drop is always negative: deeper (closer to -scale) is worse, so it shades red only.
    const good = metric === "maxDrawdown" ? false : v > 0;
    const base = good ? theme.palette.success.main : theme.palette.error.main;
    return alpha(base, 0.12 + t * 0.78);
  };
}

function Square({
  cell,
  stats,
  metric,
  scale,
  isAsWritten,
  isBest,
  xKnob,
  yKnob,
  periodWord,
}: {
  cell: SweepCell | null;
  stats: CellStats | null;
  metric: Metric;
  scale: number;
  isAsWritten: boolean;
  isBest: boolean;
  xKnob: Knob;
  yKnob: Knob | null;
  periodWord: string;
}) {
  const theme = useTheme();
  const color = useColor();
  const v = value(stats, metric);
  const strong = v != null && Math.abs(v) / scale > 0.55;
  const title = cell ? (
    <Box sx={{ p: 0.5 }}>
      <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
        {xKnob.label}: {knobUnit(xKnob, cell.x)}
        {yKnob && cell.y != null && (
          <>
            <br />
            {yKnob.label}: {knobUnit(yKnob, cell.y)}
          </>
        )}
      </Typography>
      {cell.error ? (
        <Typography variant="body2">Couldn&apos;t run: {cell.error}</Typography>
      ) : stats ? (
        <Typography variant="body2" component="div" sx={{ mt: 0.5 }}>
          In the {periodWord}: {signedPct(stats.cagr ?? stats.totalReturn)} a year, worst drop{" "}
          {signedPct(stats.maxDrawdown, 0)}, steadiness {fixed(stats.sharpe)}, {stats.tradeCount}{" "}
          trade{stats.tradeCount === 1 ? "" : "s"}.
          {isAsWritten && <div>This is the rules as written.</div>}
          {isBest && <div>★ Best square in the practice years.</div>}
        </Typography>
      ) : (
        <Typography variant="body2">No result for this stretch.</Typography>
      )}
    </Box>
  ) : (
    ""
  );
  return (
    <Tooltip title={title} arrow enterDelay={100}>
      <Box
        role="gridcell"
        tabIndex={0}
        sx={{
          position: "relative",
          height: 44,
          borderRadius: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          bgcolor: color(v, metric, scale),
          color: strong ? "#fff" : "text.primary",
          outline: isAsWritten ? `2px dashed ${theme.palette.text.primary}` : "none",
          outlineOffset: -2,
          cursor: "default",
          "&:focus-visible": { boxShadow: `0 0 0 2px ${theme.palette.primary.main}` },
        }}
      >
        <Typography variant="caption" sx={{ ...FIGURE, fontSize: 11.5, fontWeight: 600 }}>
          {cell?.error ? "×" : show(v, metric)}
        </Typography>
        {isBest && (
          <Box
            component="span"
            aria-label="Best in practice"
            sx={{ position: "absolute", top: 1, right: 4, fontSize: 11, lineHeight: 1 }}
          >
            ★
          </Box>
        )}
      </Box>
    </Tooltip>
  );
}

function Legend({ metric, scale }: { metric: Metric; scale: number }) {
  const color = useColor();
  const stops = metric === "maxDrawdown" ? [-1, -0.5, -0.1] : [-1, -0.4, 0.4, 1];
  const words =
    metric === "maxDrawdown"
      ? "Darker red = a deeper fall you'd have had to sit through."
      : metric === "sharpe"
        ? "Greener = steadier growth (more return for each bump along the way); red = lost money."
        : "Greener = grew faster; red = lost money. The color scale is the same on both maps.";
  return (
    <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
      <Stack direction="row" spacing={0.5}>
        {stops.map((s) => (
          <Box
            key={s}
            sx={{
              width: 22,
              height: 12,
              borderRadius: 0.5,
              bgcolor: color(s * scale, metric, scale),
            }}
          />
        ))}
      </Stack>
      <Typography variant="caption" color="text.secondary">
        {words} <Term k="heatmap">How to read a heatmap</Term>
      </Typography>
    </Stack>
  );
}

"use client";

import Box from "@mui/material/Box";
import Dialog from "@mui/material/Dialog";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import IconButton from "@mui/material/IconButton";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import CloseIcon from "@mui/icons-material/Close";
import OpenInFullIcon from "@mui/icons-material/OpenInFull";
import { BarChart } from "@mui/x-charts/BarChart";
import { ChartsReferenceLine } from "@mui/x-charts/ChartsReferenceLine";
import { LineChart } from "@mui/x-charts/LineChart";
import { PieChart } from "@mui/x-charts/PieChart";
import type { ChartDataset, ChartUnit } from "@strategy-lab/shared";
import { useMemo, useState } from "react";
import { ChartSignature } from "@/components/brand/ChartSignature";

/**
 * Categorical colors in a fixed order (validated for color-blind separation),
 * stepped separately for light and dark. A series keeps its slot by position.
 */
const SERIES = {
  light: ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"],
  dark: ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"],
};

const toDate = (d: string) => new Date(`${d}T00:00:00Z`);

function fmt(unit: ChartUnit, v: number | null, compact = false): string {
  if (v == null || !Number.isFinite(v)) return "";
  if (unit === "percent") return `${v > 0 ? "+" : ""}${(v * 100).toFixed(compact ? 0 : 1)}%`;
  if (unit === "money") {
    const a = Math.abs(v);
    const s =
      compact && a >= 1e6
        ? `${(a / 1e6).toFixed(1)}M`
        : compact && a >= 1e4
          ? `${Math.round(a / 1e3)}K`
          : a.toLocaleString("en-US", { maximumFractionDigits: a >= 100 ? 0 : 2 });
    return `${v < 0 ? "−" : ""}$${s}`;
  }
  return v.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function fmtDay(d: Date, long: boolean) {
  return d.toLocaleDateString("en-US", {
    month: "short",
    ...(long ? { day: "numeric" } : {}),
    year: "numeric",
    timeZone: "UTC",
  });
}

function Plot({ d, height }: { d: ChartDataset; height: number }) {
  const theme = useTheme();
  const colors = SERIES[theme.palette.mode === "dark" ? "dark" : "light"];
  const muted = theme.palette.text.secondary;
  const x = useMemo(() => (d.kind === "lines" ? d.x.map(toDate) : []), [d]);

  if (d.kind === "lines") {
    let slot = 0;
    return (
      <LineChart
        height={height}
        skipAnimation
        margin={{ right: 12 }}
        xAxis={[
          {
            scaleType: "time",
            data: x,
            valueFormatter: (v: Date, ctx) => fmtDay(v, ctx.location === "tooltip"),
          },
        ]}
        yAxis={[{ valueFormatter: (v: number) => fmt(d.unit, v, true), width: 64 }]}
        series={d.series.map((s, i) => ({
          id: `s${i}`,
          label: s.label,
          data: s.values,
          showMark: false,
          connectNulls: true,
          color: s.muted ? muted : colors[slot++ % colors.length],
          valueFormatter: (v: number | null) => fmt(d.unit, v),
          ...(d.area && i === 0 ? { area: true } : {}),
        }))}
        hideLegend={d.series.length < 2}
        sx={{
          "& .MuiLineChart-line": { strokeWidth: 2 },
          "& .MuiLineChart-area": { fillOpacity: 0.22 },
        }}
      >
        {d.baseline != null && (
          <ChartsReferenceLine
            y={d.baseline}
            lineStyle={{ strokeDasharray: "4 4", stroke: theme.palette.divider }}
          />
        )}
        {d.shadeFrom && (
          <ChartsReferenceLine
            x={toDate(d.shadeFrom)}
            label={d.shadeLabel ?? ""}
            labelAlign="start"
            lineStyle={{ strokeDasharray: "4 4", stroke: theme.palette.text.secondary }}
            labelStyle={{ fontSize: 11, fill: theme.palette.text.secondary }}
          />
        )}
        <ChartSignature />
      </LineChart>
    );
  }

  if (d.kind === "bars") {
    const rows = d.categories.length;
    return (
      <BarChart
        height={
          d.horizontal ? Math.max(height, rows * (d.series.length > 1 ? 34 : 26) + 70) : height
        }
        skipAnimation
        layout={d.horizontal ? "horizontal" : "vertical"}
        borderRadius={4}
        margin={{ right: 12 }}
        {...(d.horizontal
          ? {
              yAxis: [{ scaleType: "band" as const, data: d.categories, width: 150 }],
              xAxis: [{ valueFormatter: (v: number) => fmt(d.unit, v, true) }],
            }
          : {
              xAxis: [{ scaleType: "band" as const, data: d.categories }],
              yAxis: [{ valueFormatter: (v: number) => fmt(d.unit, v, true), width: 64 }],
            })}
        series={d.series.map((s, i) => ({
          id: `s${i}`,
          label: s.label,
          data: s.values,
          color: colors[i % colors.length],
          valueFormatter: (v: number | null) => fmt(d.unit, v),
        }))}
        hideLegend={d.series.length < 2}
      >
        <ChartsReferenceLine
          {...(d.horizontal ? { x: 0 } : { y: 0 })}
          lineStyle={{ stroke: theme.palette.divider }}
        />
        <ChartSignature />
      </BarChart>
    );
  }

  const total = d.slices.reduce((s, x) => s + x.value, 0) || 1;
  return (
    <PieChart
      height={height}
      skipAnimation
      series={[
        {
          data: d.slices.map((s, i) => ({
            id: i,
            value: s.value,
            label: s.label,
            color: s.label === "Other" ? muted : colors[i % colors.length],
          })),
          innerRadius: "55%",
          paddingAngle: 1,
          cornerRadius: 3,
          arcLabel: (item) =>
            item.value / total >= 0.08 ? `${Math.round((item.value / total) * 100)}%` : "",
          valueFormatter: (item) =>
            `${fmt(d.unit, item.value)} (${((item.value / total) * 100).toFixed(1)}%)`,
        },
      ]}
      sx={{ "& .MuiPieChart-arcLabel": { fill: "#fff", fontSize: 12, fontWeight: 600 } }}
    >
      <ChartSignature />
    </PieChart>
  );
}

/** One chart inside an answer, drawn from data a lookup produced. Click to enlarge. */
export function AnswerChart({ d, caption }: { d: ChartDataset; caption?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Paper variant="outlined" sx={{ p: 1.5, mb: 1.5 }}>
      <Stack direction="row" sx={{ alignItems: "flex-start", gap: 1 }}>
        <Box sx={{ flexGrow: 1 }}>
          {caption && (
            <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
              {caption}
            </Typography>
          )}
          <Typography variant="subtitle2">{d.title}</Typography>
        </Box>
        <Tooltip title="Enlarge">
          <IconButton size="small" onClick={() => setOpen(true)} aria-label="Enlarge chart">
            <OpenInFullIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      </Stack>
      <Plot d={d} height={240} />
      {d.note && (
        <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
          {d.note}
        </Typography>
      )}
      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="lg" fullWidth>
        <DialogTitle sx={{ pr: 6 }}>
          {d.title}
          <IconButton
            onClick={() => setOpen(false)}
            aria-label="Close"
            sx={{ position: "absolute", right: 12, top: 12 }}
          >
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent>
          <Plot d={d} height={520} />
          {d.note && (
            <Typography variant="body2" color="text.secondary">
              {d.note}
            </Typography>
          )}
        </DialogContent>
      </Dialog>
    </Paper>
  );
}

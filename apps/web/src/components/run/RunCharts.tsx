"use client";

import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import { ChartsReferenceLine } from "@mui/x-charts/ChartsReferenceLine";
import { LineChart } from "@mui/x-charts/LineChart";
import { useMemo } from "react";
import { ChartSignature } from "@/components/brand/ChartSignature";

export interface ChartPoint {
  date: string;
  equity: number;
  benchmark: number;
  ddStrategy: number;
  ddBenchmark: number;
}

const toDate = (d: string) => new Date(`${d}T00:00:00Z`);
const shortMoney = (v: number) =>
  Math.abs(v) >= 1e6 ? `$${(v / 1e6).toFixed(2)}M` : `$${Math.round(v / 1000)}k`;
const fmtDay = (d: Date) =>
  d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
const dollars = (v: number | null) =>
  v == null ? "" : `$${Math.round(v).toLocaleString("en-US")}`;
const percent = (v: number | null) => (v == null ? "" : `${(v * 100).toFixed(1)}%`);

/** Account value and drawdown over time, strategy against the benchmark. */
export function RunCharts({
  points,
  outOfSampleStart,
  benchmark,
}: {
  points: ChartPoint[];
  outOfSampleStart: string;
  benchmark: string;
}) {
  const theme = useTheme();
  const x = useMemo(() => points.map((p) => toDate(p.date)), [points]);
  const oos = toDate(outOfSampleStart);
  const xAxis = [
    {
      id: "time",
      scaleType: "time" as const,
      data: x,
      valueFormatter: (d: Date, ctx: { location: string }) =>
        ctx.location === "tick" ? String(d.getUTCFullYear()) : fmtDay(d),
    },
  ];
  const testLine = (
    <ChartsReferenceLine
      x={oos}
      label="Test period starts"
      labelAlign="start"
      lineStyle={{ strokeDasharray: "6 4", stroke: theme.palette.text.secondary }}
      labelStyle={{ fontSize: 12, fill: theme.palette.text.secondary }}
    />
  );
  return (
    <Box>
      <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
        Account value
      </Typography>
      <Typography variant="body2" color="text.secondary">
        What the starting money grew into, day by day, against simply buying {benchmark} on day one
        and holding it. Left of the dashed line is the training period, right of it the test period.
      </Typography>
      <LineChart
        height={320}
        skipAnimation
        xAxis={xAxis}
        yAxis={[{ valueFormatter: (v: number) => shortMoney(v), width: 60 }]}
        series={[
          {
            id: "strategy",
            label: "Strategy",
            data: points.map((p) => p.equity),
            showMark: false,
            color: theme.palette.primary.main,
            valueFormatter: dollars,
          },
          {
            id: "benchmark",
            label: `Holding ${benchmark}`,
            data: points.map((p) => p.benchmark),
            showMark: false,
            color: theme.palette.text.secondary,
            valueFormatter: dollars,
          },
        ]}
      >
        {testLine}
        <ChartSignature />
      </LineChart>

      <Typography variant="subtitle1" sx={{ fontWeight: 600, mt: 3 }}>
        Drawdown: how far below its last high
      </Typography>
      <Typography variant="body2" color="text.secondary">
        0% means the account was at a new high that day. The deepest dip is the max drawdown: the
        worst loss you would have had to sit through.
      </Typography>
      <LineChart
        height={220}
        skipAnimation
        xAxis={xAxis}
        yAxis={[{ valueFormatter: (v: number) => `${Math.round(v * 100)}%`, width: 60, max: 0 }]}
        series={[
          {
            id: "dds",
            label: "Strategy",
            data: points.map((p) => p.ddStrategy),
            showMark: false,
            area: true,
            baseline: "max",
            color: theme.palette.error.main,
            valueFormatter: percent,
          },
          {
            id: "ddb",
            label: `Holding ${benchmark}`,
            data: points.map((p) => p.ddBenchmark),
            showMark: false,
            color: theme.palette.text.secondary,
            valueFormatter: percent,
          },
        ]}
        sx={{ "& .MuiLineChart-area": { fillOpacity: 0.25 } }}
      >
        {testLine}
        <ChartSignature />
      </LineChart>
    </Box>
  );
}

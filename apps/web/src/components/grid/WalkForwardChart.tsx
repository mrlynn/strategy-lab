"use client";

import Box from "@mui/material/Box";
import { useTheme } from "@mui/material/styles";
import { LineChart } from "@mui/x-charts/LineChart";
import type { WalkForwardPoint } from "@strategy-lab/shared";
import { useMemo } from "react";
import { ChartSignature } from "@/components/brand/ChartSignature";

const toDate = (d: string) => new Date(`${d}T00:00:00Z`);
const fmtDay = (d: Date) =>
  d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
const dollars = (v: number | null) => (v == null ? "" : `$${v.toFixed(2)}`);

/** $1 traded through the test years: the walk-forward picks, the rules as written, and holding the benchmark. */
export function WalkForwardChart({
  points,
  benchmark,
}: {
  points: WalkForwardPoint[];
  benchmark: string;
}) {
  const theme = useTheme();
  const x = useMemo(() => points.map((p) => toDate(p.date)), [points]);
  // One tick per year, on the first day of each year.
  const ticks = useMemo(() => {
    const out: Date[] = [];
    for (let i = 0; i < x.length; i++)
      if (i === 0 || x[i]!.getUTCFullYear() !== x[i - 1]!.getUTCFullYear()) out.push(x[i]!);
    return out;
  }, [x]);
  return (
    <Box>
      <LineChart
        height={300}
        skipAnimation
        xAxis={[
          {
            scaleType: "time",
            data: x,
            tickInterval: ticks,
            valueFormatter: (d: Date, ctx: { location: string }) =>
              ctx.location === "tick" ? String(d.getUTCFullYear()) : fmtDay(d),
          },
        ]}
        yAxis={[{ valueFormatter: (v: number) => `$${v.toFixed(2)}`, width: 56 }]}
        series={[
          {
            id: "wf",
            label: "Walk-forward picks",
            data: points.map((p) => p.walkForward),
            showMark: false,
            color: theme.palette.primary.main,
            valueFormatter: dollars,
          },
          {
            id: "aw",
            label: "Rules as written",
            data: points.map((p) => p.asWritten),
            showMark: false,
            color: theme.palette.warning.main,
            valueFormatter: dollars,
          },
          {
            id: "hold",
            label: `Holding ${benchmark}`,
            data: points.map((p) => p.hold),
            showMark: false,
            color: theme.palette.text.secondary,
            valueFormatter: dollars,
          },
        ]}
      >
        <ChartSignature />
      </LineChart>
    </Box>
  );
}

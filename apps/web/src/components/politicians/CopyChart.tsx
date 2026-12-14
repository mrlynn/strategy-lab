"use client";

import { useTheme } from "@mui/material/styles";
import { LineChart } from "@mui/x-charts/LineChart";
import { useMemo } from "react";
import { ChartSignature } from "@/components/brand/ChartSignature";

const toDate = (d: string) => new Date(`${d}T00:00:00Z`);
const fmtDay = (d: Date) =>
  d.toLocaleDateString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" });
const dollars = (v: number | null) =>
  v == null ? "" : `$${Math.round(v).toLocaleString("en-US")}`;

/** Copying their reported trades, against the same days in SPY and their own (secret) timing. */
export function CopyChart({
  points,
}: {
  points: { date: string; copied: number; matched: number; theirTiming: number }[];
}) {
  const theme = useTheme();
  const x = useMemo(() => points.map((p) => toDate(p.date)), [points]);
  return (
    <LineChart
      height={300}
      skipAnimation
      xAxis={[{ scaleType: "time", data: x, valueFormatter: (d: Date) => fmtDay(d) }]}
      yAxis={[{ valueFormatter: (v: number) => dollars(v), width: 80 }]}
      series={[
        {
          id: "copied",
          label: "Copying their reports",
          data: points.map((p) => p.copied),
          showMark: false,
          color: theme.palette.primary.main,
          valueFormatter: dollars,
        },
        {
          id: "matched",
          label: "Same days in SPY",
          data: points.map((p) => p.matched),
          showMark: false,
          color: theme.palette.text.secondary,
          valueFormatter: dollars,
        },
        {
          id: "theirs",
          label: "At their own trade dates (not possible)",
          data: points.map((p) => p.theirTiming),
          showMark: false,
          color: theme.palette.warning.main,
          valueFormatter: dollars,
        },
      ]}
    >
      <ChartSignature />
    </LineChart>
  );
}

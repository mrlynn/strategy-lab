"use client";

import Box from "@mui/material/Box";
import { useTheme } from "@mui/material/styles";
import { LineChart } from "@mui/x-charts/LineChart";
import { useMemo } from "react";
import { ChartSignature } from "@/components/brand/ChartSignature";

const toDate = (d: string) => new Date(`${d}T00:00:00Z`);
const fmtDay = (d: Date) =>
  d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const dollars = (v: number | null) =>
  v == null ? "" : `$${Math.round(v).toLocaleString("en-US")}`;

/** The pot's value each day against the same money held in SPY. */
export function PotChart({
  points,
  amount,
}: {
  points: { date: string; equity: number; benchmark: number }[];
  amount: number;
}) {
  const theme = useTheme();
  const x = useMemo(() => points.map((p) => toDate(p.date)), [points]);
  return (
    <Box>
      <LineChart
        height={280}
        skipAnimation
        xAxis={[
          {
            scaleType: "time",
            data: x,
            valueFormatter: (d: Date) => fmtDay(d),
          },
        ]}
        yAxis={[{ valueFormatter: (v: number) => dollars(v), width: 72 }]}
        series={[
          {
            id: "pot",
            label: "Pot",
            data: points.map((p) => p.equity),
            showMark: points.length < 30,
            color: theme.palette.primary.main,
            valueFormatter: dollars,
          },
          {
            id: "spy",
            label: "Same money in SPY",
            data: points.map((p) => p.benchmark),
            showMark: false,
            color: theme.palette.text.secondary,
            valueFormatter: dollars,
          },
          {
            id: "start",
            label: "Starting amount",
            data: points.map(() => amount),
            showMark: false,
            color: theme.palette.divider,
            valueFormatter: dollars,
          },
        ]}
      >
        <ChartSignature />
      </LineChart>
    </Box>
  );
}

"use client";

import Box from "@mui/material/Box";
import { useTheme } from "@mui/material/styles";
import { LineChart } from "@mui/x-charts/LineChart";
import { useMemo } from "react";

export interface PricePoint {
  date: string;
  close: number;
  avg200: number | null;
}

const toDate = (d: string) => new Date(`${d}T00:00:00Z`);
const fmtDay = (d: Date) =>
  d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
const usd = (v: number | null) => (v == null ? "" : `$${v.toFixed(2)}`);

/** Adjusted daily close with its 200-day average. */
export function StockChart({ points, symbol }: { points: PricePoint[]; symbol: string }) {
  const theme = useTheme();
  const x = useMemo(() => points.map((p) => toDate(p.date)), [points]);
  return (
    <Box sx={{ width: "100%", height: 360 }}>
      <LineChart
        xAxis={[
          {
            scaleType: "time",
            data: x,
            valueFormatter: (d: Date, ctx: { location: string }) =>
              ctx.location === "tick" ? String(d.getUTCFullYear()) : fmtDay(d),
          },
        ]}
        yAxis={[{ valueFormatter: (v: number) => `$${Math.round(v)}`, width: 56 }]}
        series={[
          {
            id: "close",
            label: `${symbol} price`,
            data: points.map((p) => p.close),
            showMark: false,
            valueFormatter: usd,
            color: theme.palette.primary.main,
          },
          {
            id: "avg",
            label: "200-day average",
            data: points.map((p) => p.avg200),
            showMark: false,
            valueFormatter: usd,
            color: theme.palette.text.secondary,
          },
        ]}
        grid={{ horizontal: true }}
        margin={{ right: 16 }}
      />
    </Box>
  );
}

"use client";

import Box from "@mui/material/Box";
import { LineChart } from "@mui/x-charts/LineChart";
import { ChartSignature } from "@/components/brand/ChartSignature";

export interface GoalChartLine {
  id: string;
  label: string;
  color: string;
  /** Share of past starts that had reached the goal by year 1, 2, 3... (null = too few). */
  shares: (number | null)[];
}

const pctText = (v: number | null) =>
  v == null ? "not enough history" : `${Math.round(v * 100)}%`;

/** "Share of past starts that reached the goal by year N", one line per path. */
export function GoalChart({ lines, years }: { lines: GoalChartLine[]; years: number[] }) {
  return (
    <Box sx={{ width: "100%" }}>
      <LineChart
        height={300}
        skipAnimation
        xAxis={[
          {
            data: years,
            scaleType: "point",
            valueFormatter: (y: number) => `${y} yr${y === 1 ? "" : "s"}`,
            label: "Years after starting",
          },
        ]}
        yAxis={[
          {
            min: 0,
            max: 1,
            valueFormatter: (v: number) => `${Math.round(v * 100)}%`,
            width: 52,
          },
        ]}
        series={lines.map((l) => ({
          id: l.id,
          label: l.label,
          data: l.shares,
          color: l.color,
          connectNulls: false,
          showMark: true,
          valueFormatter: pctText,
        }))}
        grid={{ horizontal: true }}
      >
        <ChartSignature />
      </LineChart>
    </Box>
  );
}

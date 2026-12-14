"use client";

import Box from "@mui/material/Box";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import { ChartsReferenceLine } from "@mui/x-charts/ChartsReferenceLine";
import { LineChart } from "@mui/x-charts/LineChart";
import { useMemo } from "react";
import { Term } from "@/components/Term";
import { pct, signedPct } from "@/lib/format";
import { growthStats, rebase } from "@/lib/growth";
import { ChartSignature } from "@/components/brand/ChartSignature";

export interface GrowthLine {
  symbol: string;
  label: string;
  /** Adjusted closes aligned to the chart's dates. */
  closes: (number | null)[];
  /** Draw thicker: the stock the page is about. */
  highlight?: boolean;
}

const toDate = (d: string) => new Date(`${d}T00:00:00Z`);
const fmtDay = (d: Date) =>
  d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
const price = (v: number | null | undefined) => (v == null ? "—" : `$${v.toFixed(2)}`);
/** Change since the first day shown, as a signed percent. Never shown as a price. */
const change = (v: number | null | undefined) =>
  v == null || !Number.isFinite(v)
    ? "—"
    : `${v > 0 ? "+" : ""}${Math.round(v * 100).toLocaleString("en-US")}%`;

/**
 * How much each line rose or fell since the window's first day, in percent,
 * plus a table with the real start and end prices. Deliberately not drawn in
 * dollars: a "growth of $100" axis reads like a share price.
 */
export function GrowthChart({
  dates,
  lines,
  from,
  height = 360,
}: {
  dates: string[];
  lines: GrowthLine[];
  from: number;
  height?: number;
}) {
  const x = useMemo(() => dates.slice(from).map(toDate), [dates, from]);
  const rebased = useMemo(
    () =>
      lines.map((l) => {
        const values = rebase(l.closes, from);
        const window = l.closes.slice(from).filter((v): v is number => v != null);
        return {
          ...l,
          values,
          changes: values.map((v) => (v == null ? null : v / 100 - 1)),
          startPrice: window[0],
          endPrice: window.at(-1),
        };
      }),
    [lines, from],
  );
  const rows = rebased
    .map((l) => ({ ...l, stats: growthStats(l.values) }))
    .sort((a, b) => (b.stats.totalReturn ?? -Infinity) - (a.stats.totalReturn ?? -Infinity));
  // A price can't fall more than 100%, so don't let the axis pad below that.
  const lowest = Math.min(0, ...rebased.flatMap((l) => l.changes.filter((v) => v != null)));
  const yMin = Math.max(-1, lowest - 0.05);
  const multiYear = dates.length - from > 1000; // about 4 years: label ticks by year
  const yearsShown = (dates.length - from) / 252;

  return (
    <>
      <Box sx={{ width: "100%", height }}>
        <LineChart
          xAxis={[
            {
              scaleType: "time",
              ...(multiYear ? { tickNumber: Math.ceil(yearsShown) } : {}),
              data: x,
              valueFormatter: (d: Date, ctx: { location: string }) =>
                ctx.location === "tick"
                  ? multiYear
                    ? String(d.getUTCFullYear())
                    : d.toLocaleDateString("en-US", {
                        month: "short",
                        year: "numeric",
                        timeZone: "UTC",
                      })
                  : fmtDay(d),
            },
          ]}
          yAxis={[
            {
              min: yMin,
              valueFormatter: (v: number) => change(v),
              width: 84,
              label: "Change since start",
            },
          ]}
          series={rebased.map((l) => ({
            id: l.symbol,
            label: l.label,
            data: l.changes,
            showMark: false,
            connectNulls: true,
            valueFormatter: change,
          }))}
          sx={
            Object.fromEntries(
              rebased
                .filter((l) => l.highlight)
                .map((l) => [`& path[data-series="${l.symbol}"]`, { strokeWidth: 3 }]),
            ) as Record<string, Record<string, string | number>>
          }
          grid={{ horizontal: true }}
          margin={{ right: 16 }}
        >
          <ChartsReferenceLine y={0} lineStyle={{ strokeDasharray: "4 4" }} />
          <ChartSignature />
        </LineChart>
      </Box>
      <Table size="small" sx={{ mt: 1 }}>
        <TableHead>
          <TableRow>
            <TableCell>Ticker</TableCell>
            <TableCell align="right">Price at start</TableCell>
            <TableCell align="right">Price now</TableCell>
            <TableCell align="right">
              <Term k="totalReturn">Return</Term>
            </TableCell>
            <TableCell align="right">
              <Term k="cagr">Per year</Term>
            </TableCell>
            <TableCell align="right">
              <Term k="maxDrawdown">Worst drop</Term>
            </TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.symbol} selected={r.highlight}>
              <TableCell sx={{ fontWeight: r.highlight ? 700 : 400 }}>{r.label}</TableCell>
              <TableCell align="right">{price(r.startPrice)}</TableCell>
              <TableCell align="right">{price(r.endPrice)}</TableCell>
              <TableCell align="right">{change(r.stats.totalReturn)}</TableCell>
              <TableCell align="right">{signedPct(r.stats.cagr)}</TableCell>
              <TableCell align="right">{pct(r.stats.maxDrawdown)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </>
  );
}

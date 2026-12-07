"use client";

import Box from "@mui/material/Box";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import { LineChart } from "@mui/x-charts/LineChart";
import { useMemo } from "react";
import { Term } from "@/components/Term";
import { pct, signedPct } from "@/lib/format";
import { growthStats, rebase } from "@/lib/growth";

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
const dollars = (v: number | null) => (v == null ? "" : `$${v.toFixed(0)}`);

/** Growth of $100 for each line from the window's first day, plus a stats table. */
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
    () => lines.map((l) => ({ ...l, values: rebase(l.closes, from) })),
    [lines, from],
  );
  const rows = rebased
    .map((l) => ({ ...l, stats: growthStats(l.values) }))
    .sort((a, b) => (b.stats.totalReturn ?? -Infinity) - (a.stats.totalReturn ?? -Infinity));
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
          yAxis={[{ valueFormatter: (v: number) => `$${Math.round(v)}`, width: 56 }]}
          series={rebased.map((l) => ({
            id: l.symbol,
            label: l.label,
            data: l.values,
            showMark: false,
            connectNulls: true,
            valueFormatter: dollars,
          }))}
          sx={Object.fromEntries(
            rebased
              .filter((l) => l.highlight)
              .map((l) => [`& path[data-series="${l.symbol}"]`, { strokeWidth: 3 }]),
          )}
          grid={{ horizontal: true }}
          margin={{ right: 16 }}
        />
      </Box>
      <Table size="small" sx={{ mt: 1 }}>
        <TableHead>
          <TableRow>
            <TableCell>Ticker</TableCell>
            <TableCell align="right">$100 became</TableCell>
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
              <TableCell align="right">
                {r.stats.totalReturn == null ? "—" : dollars(100 * (1 + r.stats.totalReturn))}
              </TableCell>
              <TableCell align="right">{signedPct(r.stats.totalReturn, 0)}</TableCell>
              <TableCell align="right">{signedPct(r.stats.cagr)}</TableCell>
              <TableCell align="right">{pct(r.stats.maxDrawdown)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </>
  );
}

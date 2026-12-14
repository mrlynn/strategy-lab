"use client";

import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Grid from "@mui/material/Grid";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import { LineChart } from "@mui/x-charts/LineChart";
import { useMemo, useState } from "react";
import type { DateWindow } from "@/components/chart/TradingChart";
import { Term } from "@/components/Term";
import type { ChartData } from "@/lib/chart-types";
import { day, fixed, pct, signedPct } from "@/lib/format";
import { rangeStartIndex, type RangeId } from "@/lib/growth";
import {
  annualVol,
  bigMoveShare,
  dailyMoves,
  relation,
  rollingVol,
  underwater,
  worstDays,
} from "@/lib/risk";
import { fillForward } from "@/lib/whatif";
import { RangePicker } from "./RangePicker";
import { ChartSignature } from "@/components/brand/ChartSignature";

const toDate = (d: string) => new Date(`${d}T00:00:00Z`);

function shiftDays(d: string, days: number) {
  const t = toDate(d);
  t.setUTCDate(t.getUTCDate() + days);
  return t.toISOString().slice(0, 10);
}

/** How rough the ride has been: drops from highs, swings, worst days, link with the market. */
export function RiskView({ data, onShow }: { data: ChartData; onShow: (w: DateWindow) => void }) {
  const theme = useTheme();
  const [range, setRange] = useState<RangeId>("5y");
  const from = rangeStartIndex(data.dates, range);
  const sym = data.symbol;

  const tr = useMemo(() => data.c.map((v, i) => v * data.divFactor[i]!), [data]);
  const spy = useMemo(() => fillForward(data.spy), [data.spy]);
  const hasSpy = spy.some((v) => v != null);
  const moves = useMemo(() => dailyMoves(tr), [tr]);
  const spyMoves = useMemo(() => dailyMoves(spy), [spy]);

  const view = useMemo(() => {
    const dates = data.dates.slice(from);
    const mv = moves.slice(from);
    const smv = spyMoves.slice(from);
    const year = Math.max(from, data.dates.length - 252);
    return {
      x: dates.map(toDate),
      dd: underwater(tr, from),
      spyDd: hasSpy ? underwater(spy, from) : [],
      vol: rollingVol(moves, 63).slice(from),
      spyVol: hasSpy ? rollingVol(spyMoves, 63).slice(from) : [],
      volNow: annualVol(moves.slice(year)),
      spyVolNow: hasSpy ? annualVol(spyMoves.slice(year)) : null,
      rel: hasSpy ? relation(mv, smv) : null,
      big: bigMoveShare(mv, 0.03),
      spyBig: hasSpy ? bigMoveShare(smv, 0.03) : null,
      worst: worstDays(dates, mv, 8).map((w) => ({
        ...w,
        spy: smv[dates.indexOf(w.date)] ?? null,
      })),
    };
  }, [data.dates, from, moves, spyMoves, tr, spy, hasSpy]);

  const multiYear = view.x.length > 1000;
  const xAxis = [
    {
      scaleType: "time" as const,
      data: view.x,
      ...(multiYear ? { tickNumber: Math.ceil(view.x.length / 252) } : {}),
      valueFormatter: (d: Date, ctx: { location: string }) =>
        ctx.location === "tick"
          ? multiYear
            ? String(d.getUTCFullYear())
            : d.toLocaleDateString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" })
          : day(d.toISOString()),
    },
  ];
  const fmtPct = (v: number | null) => (v == null ? "" : `${Math.round(v * 100)}%`);
  const stats = [
    {
      label: <Term k="volatility">Volatility, past year</Term>,
      value: pct(view.volNow, 0),
      sub: view.spyVolNow == null ? "" : `S&P 500: ${pct(view.spyVolNow, 0)}`,
    },
    {
      label: <Term k="beta">Beta</Term>,
      value: fixed(view.rel?.beta),
      sub: "1 = moves like the market",
    },
    {
      label: <Term k="correlation">Moves with the market</Term>,
      value: fixed(view.rel?.correlation),
      sub: "Correlation, −1 to 1",
    },
    {
      label: "Days moving 3%+",
      value: pct(view.big, 0),
      sub: view.spyBig == null ? "" : `S&P 500: ${pct(view.spyBig, 0)}`,
    },
  ];

  return (
    <Stack spacing={2}>
      <Stack direction="row" sx={{ alignItems: "center", gap: 2, flexWrap: "wrap" }}>
        <Typography variant="body2" color="text.secondary">
          Show the last
        </Typography>
        <RangePicker value={range} onChange={setRange} />
      </Stack>
      <Grid container spacing={2}>
        {stats.map((s, i) => (
          <Grid key={i} size={{ xs: 6, md: 3 }}>
            <Typography variant="body2" color="text.secondary">
              {s.label}
            </Typography>
            <Typography variant="h5" sx={{ fontWeight: 600 }}>
              {s.value}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {s.sub}
            </Typography>
          </Grid>
        ))}
      </Grid>

      <Box>
        <Typography variant="subtitle2">How far below its high</Typography>
        <Typography variant="body2" color="text.secondary">
          0% means a new high. The deeper and wider each dip, the longer your money sat below its
          best value: a {sym} holder lived through every one of these. This is called a{" "}
          <Term k="maxDrawdown">drawdown</Term> chart.
        </Typography>
        <Box sx={{ width: "100%", height: 240 }}>
          <LineChart
            xAxis={xAxis}
            yAxis={[{ max: 0, valueFormatter: (v: number) => fmtPct(v), width: 56 }]}
            series={[
              {
                id: "dd",
                label: sym,
                data: view.dd,
                area: true,
                showMark: false,
                color: theme.palette.error.main,
                valueFormatter: fmtPct,
              },
              ...(hasSpy
                ? [
                    {
                      id: "spydd",
                      label: "S&P 500 (SPY)",
                      data: view.spyDd,
                      showMark: false,
                      color: theme.palette.secondary.main,
                      valueFormatter: fmtPct,
                    },
                  ]
                : []),
            ]}
            sx={{ "& .MuiLineChart-area": { fillOpacity: 0.3 } }}
            grid={{ horizontal: true }}
            margin={{ right: 12 }}
          >
            <ChartSignature />
          </LineChart>
        </Box>
      </Box>

      <Box>
        <Typography variant="subtitle2">How jumpy, over time</Typography>
        <Typography variant="body2" color="text.secondary">
          <Term k="volatility">Volatility</Term> over the previous 3 months, as a yearly figure.
          Spikes are nervous stretches; divide by 16 for a typical day&apos;s move.
        </Typography>
        <Box sx={{ width: "100%", height: 220 }}>
          <LineChart
            xAxis={xAxis}
            yAxis={[{ min: 0, valueFormatter: (v: number) => fmtPct(v), width: 56 }]}
            series={[
              {
                id: "vol",
                label: sym,
                data: view.vol,
                showMark: false,
                color: theme.palette.primary.main,
                valueFormatter: fmtPct,
              },
              ...(hasSpy
                ? [
                    {
                      id: "spyvol",
                      label: "S&P 500 (SPY)",
                      data: view.spyVol,
                      showMark: false,
                      color: theme.palette.secondary.main,
                      valueFormatter: fmtPct,
                    },
                  ]
                : []),
            ]}
            grid={{ horizontal: true }}
            margin={{ right: 12 }}
          >
            <ChartSignature />
          </LineChart>
        </Box>
      </Box>

      <Box>
        <Typography variant="subtitle2">Worst single days</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          The biggest one-day falls in this stretch. When the S&amp;P 500 fell a lot the same day it
          was the whole market; when it didn&apos;t, it was news about {sym} itself (often a
          quarterly earnings report).
        </Typography>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Day</TableCell>
              <TableCell align="right">{sym}</TableCell>
              <TableCell align="right">S&amp;P 500 same day</TableCell>
              <TableCell />
            </TableRow>
          </TableHead>
          <TableBody>
            {view.worst.map((w) => (
              <TableRow key={w.date}>
                <TableCell>{day(w.date)}</TableCell>
                <TableCell align="right" sx={{ color: "error.main" }}>
                  {signedPct(w.move)}
                </TableCell>
                <TableCell align="right">{signedPct(w.spy)}</TableCell>
                <TableCell align="right">
                  <Button
                    size="small"
                    onClick={() =>
                      onShow({ from: shiftDays(w.date, -45), to: shiftDays(w.date, 45) })
                    }
                  >
                    Show
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Box>
    </Stack>
  );
}

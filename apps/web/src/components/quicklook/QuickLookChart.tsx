"use client";

import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import { LineChart } from "@mui/x-charts/LineChart";
import { useMemo, useState } from "react";
import { signedPct } from "@/lib/format";
import { ChartSignature } from "@/components/brand/ChartSignature";

const RANGES = [
  { key: "1M", label: "1 month", bars: 21 },
  { key: "6M", label: "6 months", bars: 126 },
  { key: "1Y", label: "1 year", bars: 252 },
  { key: "5Y", label: "5 years", bars: 5 * 252 },
] as const;
type RangeKey = (typeof RANGES)[number]["key"];

const toDate = (d: string) => new Date(`${d}T00:00:00Z`);
const fmt = (d: Date, opts: Intl.DateTimeFormatOptions) =>
  d.toLocaleDateString("en-US", { ...opts, timeZone: "UTC" });

/**
 * A small price chart for the quick look. It plots the change since the first
 * day shown, so the hover reads "+12% since Mar 3" rather than a price that
 * dividends and splits have adjusted.
 */
export function QuickLookChart({
  symbol,
  dates,
  closes,
}: {
  symbol: string;
  dates: string[];
  closes: number[];
}) {
  const [range, setRange] = useState<RangeKey>("1Y");
  const theme = useTheme();
  const r = RANGES.find((x) => x.key === range)!;
  const { x, y, total, start } = useMemo(() => {
    const from = Math.max(0, dates.length - r.bars - 1);
    const base = closes[from]!;
    const ys = closes.slice(from).map((c) => c / base - 1);
    return {
      x: dates.slice(from).map(toDate),
      y: ys,
      total: ys.at(-1) ?? 0,
      start: dates[from]!,
    };
  }, [dates, closes, r.bars]);
  const color = total >= 0 ? theme.palette.success.main : theme.palette.error.main;
  const longRange = r.bars > 300;

  return (
    <Box>
      <Stack direction="row" sx={{ alignItems: "center", mb: 0.5 }}>
        <Typography variant="body2" color="text.secondary" sx={{ flexGrow: 1 }}>
          <Box component="span" sx={{ color, fontWeight: 600 }}>
            {signedPct(total, 1)}
          </Box>{" "}
          since {fmt(toDate(start), { month: "short", day: "numeric", year: "numeric" })}
        </Typography>
        <ToggleButtonGroup
          size="small"
          exclusive
          value={range}
          onChange={(_e, v: RangeKey | null) => v && setRange(v)}
          aria-label="Chart range"
        >
          {RANGES.map((o) => (
            <ToggleButton
              key={o.key}
              value={o.key}
              aria-label={o.label}
              disabled={o.bars > dates.length + 21 && o.key !== "1M"}
              sx={{ px: 1, py: 0.25, fontSize: 12 }}
            >
              {o.key}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      </Stack>
      <Box sx={{ height: 170, mx: -1 }}>
        <LineChart
          aria-label={`${symbol} over the past ${r.label}`}
          hideLegend
          margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
          grid={{ horizontal: true }}
          xAxis={[
            {
              scaleType: "time",
              data: x,
              tickNumber: 4,
              height: 24,
              valueFormatter: (d: Date, ctx: { location: string }) =>
                ctx.location === "tick"
                  ? longRange
                    ? String(d.getUTCFullYear())
                    : fmt(d, { month: "short", day: "numeric" })
                  : fmt(d, { weekday: "short", month: "short", day: "numeric", year: "numeric" }),
            },
          ]}
          yAxis={[
            {
              position: "right",
              width: 48,
              tickNumber: 3,
              valueFormatter: (v: number) => signedPct(v, 0),
            },
          ]}
          series={[
            {
              id: symbol,
              data: y,
              color,
              area: true,
              baseline: "min",
              showMark: false,
              label: `Change since ${fmt(toDate(start), { month: "short", day: "numeric", year: "numeric" })}`,
              valueFormatter: (v: number | null) => signedPct(v, 1),
            },
          ]}
          sx={{
            "& .MuiLineChart-area": { fillOpacity: 0.14 },
            "& .MuiLineChart-line": { strokeWidth: 2 },
          }}
        >
          <ChartSignature />
        </LineChart>
      </Box>
    </Box>
  );
}

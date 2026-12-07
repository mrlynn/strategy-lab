"use client";

import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import FormControlLabel from "@mui/material/FormControlLabel";
import Grid from "@mui/material/Grid";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import { ChartsReferenceLine } from "@mui/x-charts/ChartsReferenceLine";
import { LineChart } from "@mui/x-charts/LineChart";
import { useMemo, useState } from "react";
import { Term } from "@/components/Term";
import { rangeStartIndex, type RangeId } from "@/lib/growth";
import { GrowthChart, type GrowthLine } from "./GrowthChart";
import { RangePicker } from "./RangePicker";

export interface ExplorerData {
  symbol: string;
  dates: string[];
  close: number[];
  sma50: (number | null)[];
  sma200: (number | null)[];
  bbUpper: (number | null)[];
  bbLower: (number | null)[];
  rsi14: (number | null)[];
  /** Funds and other stocks to compare with, closes aligned to `dates`. */
  compare: { symbol: string; label: string; group: string; closes: (number | null)[] }[];
}

type IndicatorId = "sma50" | "sma200" | "bbands" | "rsi";

const INDICATORS: { id: IndicatorId; label: string; term: string; what: string }[] = [
  {
    id: "sma50",
    label: "50-day average",
    term: "sma",
    what: "The average close of the last 50 trading days (about 2 months): the medium-term trend. Price above it usually means the recent trend is up.",
  },
  {
    id: "sma200",
    label: "200-day average",
    term: "sma",
    what: "The average close of the last 200 trading days (about 10 months): the long-term trend. Many investors treat a fall below it as a warning sign.",
  },
  {
    id: "bbands",
    label: "Bollinger Bands",
    term: "bbands",
    what: "Two dashed lines around the 20-day average that spread apart when the stock is jumpy and squeeze together when it's calm. Closes outside it are unusually big moves.",
  },
  {
    id: "rsi",
    label: "RSI",
    term: "rsi",
    what: "A 0 to 100 score of how much the last 14 days were up versus down. Over 70 means it rose fast (“overbought”), under 30 means it fell fast (“oversold”). A rule of thumb, not a forecast.",
  },
];

const toDate = (d: string) => new Date(`${d}T00:00:00Z`);
const fmtDay = (d: Date) =>
  d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
const usd = (v: number | null) => (v == null ? "" : `$${v.toFixed(2)}`);

/** Price chart with optional indicators, and a comparison with market funds. */
export function StockExplorer({ data }: { data: ExplorerData }) {
  const theme = useTheme();
  const [range, setRange] = useState<RangeId>("5y");
  const [on, setOn] = useState<Record<IndicatorId, boolean>>({
    sma50: false,
    sma200: true,
    bbands: false,
    rsi: false,
  });
  const [picked, setPicked] = useState<string[]>(() =>
    data.compare.some((c) => c.symbol === "SPY") ? ["SPY"] : [],
  );

  const from = rangeStartIndex(data.dates, range);
  const x = useMemo(() => data.dates.slice(from).map(toDate), [data.dates, from]);
  const cut = <T,>(a: T[]) => a.slice(from);
  const multiYear = data.dates.length - from > 1000; // about 4 years: label ticks by year
  const yearsShown = (data.dates.length - from) / 252;
  const xAxis = [
    {
      id: "time",
      scaleType: "time" as const,
      ...(multiYear ? { tickNumber: Math.ceil(yearsShown) } : {}),
      data: x,
      valueFormatter: (d: Date, ctx: { location: string }) =>
        ctx.location === "tick"
          ? multiYear
            ? String(d.getUTCFullYear())
            : d.toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" })
          : fmtDay(d),
    },
  ];

  const muted = theme.palette.text.secondary;
  const series = [
    {
      id: "close",
      label: `${data.symbol} price`,
      data: cut(data.close),
      showMark: false,
      valueFormatter: usd,
      color: theme.palette.primary.main,
    },
    ...(on.sma50
      ? [
          {
            id: "sma50",
            label: "50-day average",
            data: cut(data.sma50),
            showMark: false,
            valueFormatter: usd,
            color: theme.palette.warning.main,
          },
        ]
      : []),
    ...(on.sma200
      ? [
          {
            id: "sma200",
            label: "200-day average",
            data: cut(data.sma200),
            showMark: false,
            valueFormatter: usd,
            color: muted,
          },
        ]
      : []),
    ...(on.bbands
      ? [
          {
            id: "bbUpper",
            label: "Upper band",
            data: cut(data.bbUpper),
            showMark: false,
            valueFormatter: usd,
            color: theme.palette.secondary.main,
          },
          {
            id: "bbLower",
            label: "Lower band",
            data: cut(data.bbLower),
            showMark: false,
            valueFormatter: usd,
            color: theme.palette.secondary.main,
          },
        ]
      : []),
  ];

  const lines: GrowthLine[] = [
    { symbol: data.symbol, label: data.symbol, closes: data.close, highlight: true },
    ...data.compare
      .filter((c) => picked.includes(c.symbol))
      .map((c) => ({ symbol: c.symbol, label: c.label, closes: c.closes })),
  ];
  const groups = [...new Set(data.compare.map((c) => c.group))];

  return (
    <Stack spacing={3}>
      <Stack direction="row" sx={{ alignItems: "center", gap: 2, flexWrap: "wrap" }}>
        <Typography variant="body2" color="text.secondary">
          Show the last
        </Typography>
        <RangePicker value={range} onChange={setRange} />
      </Stack>

      <Card>
        <CardContent>
          <Typography variant="h2" gutterBottom>
            Price and signals
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            Tick an <Term k="indicator">indicator</Term> to draw it. Each is a different way of
            summarising recent prices; none of them predicts the future.
          </Typography>
          <Grid container spacing={1} sx={{ mb: 1 }}>
            {INDICATORS.map((ind) => (
              <Grid key={ind.id} size={{ xs: 12, md: 6 }}>
                <FormControlLabel
                  sx={{ alignItems: "flex-start", m: 0 }}
                  control={
                    <Checkbox
                      size="small"
                      checked={on[ind.id]}
                      onChange={(e) => setOn((o) => ({ ...o, [ind.id]: e.target.checked }))}
                      sx={{ pt: 0.25 }}
                    />
                  }
                  label={
                    <Box>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        <Term k={ind.term}>{ind.label}</Term>
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {ind.what}
                      </Typography>
                    </Box>
                  }
                />
              </Grid>
            ))}
          </Grid>
          <Box sx={{ width: "100%", height: 360 }}>
            <LineChart
              xAxis={xAxis}
              yAxis={[{ valueFormatter: (v: number) => `$${Math.round(v)}`, width: 56 }]}
              series={series}
              sx={{
                '& path[data-series="bbUpper"], & path[data-series="bbLower"]': {
                  strokeDasharray: "4 3",
                },
              }}
              grid={{ horizontal: true }}
              margin={{ right: 16 }}
            />
          </Box>
          {on.rsi && (
            <>
              <Typography variant="subtitle2" sx={{ mt: 2 }}>
                RSI (14 days)
              </Typography>
              <Box sx={{ width: "100%", height: 180 }}>
                <LineChart
                  xAxis={xAxis}
                  yAxis={[{ min: 0, max: 100, width: 56 }]}
                  series={[
                    {
                      id: "rsi",
                      label: "RSI",
                      data: cut(data.rsi14),
                      showMark: false,
                      valueFormatter: (v: number | null) => (v == null ? "" : v.toFixed(0)),
                      color: theme.palette.info.main,
                    },
                  ]}
                  hideLegend
                  margin={{ right: 16 }}
                >
                  {[30, 70].map((y) => (
                    <ChartsReferenceLine
                      key={y}
                      y={y}
                      label={y === 70 ? "70: rose fast" : "30: fell fast"}
                      labelAlign="end"
                      lineStyle={{ strokeDasharray: "4 4", stroke: muted }}
                      labelStyle={{ fontSize: 11, fill: muted }}
                    />
                  ))}
                </LineChart>
              </Box>
            </>
          )}
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            Prices are <Term k="adjustedPrice">adjusted</Term> for splits and dividends, so older
            prices look lower than what was quoted at the time.
          </Typography>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Typography variant="h2" gutterBottom>
            Compared with the market
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Each line shows how much it rose or fell, in percent, since the first day shown, so a
            $30 stock and a $500 fund can share one chart. Dividends count as reinvested. The table
            shows each one&apos;s price on the first and last day (older prices are adjusted for
            splits and dividends). Pick what to compare with:
          </Typography>
          <Stack spacing={1} sx={{ mb: 2 }}>
            {groups.map((g) => (
              <Stack
                key={g}
                direction="row"
                sx={{ flexWrap: "wrap", gap: 1, alignItems: "center" }}
              >
                <Typography variant="caption" color="text.secondary" sx={{ width: 110 }}>
                  {g}
                </Typography>
                {data.compare
                  .filter((c) => c.group === g)
                  .map((c) => {
                    const sel = picked.includes(c.symbol);
                    return (
                      <Chip
                        key={c.symbol}
                        label={c.label}
                        size="small"
                        color={sel ? "primary" : "default"}
                        variant={sel ? "filled" : "outlined"}
                        onClick={() =>
                          setPicked((p) =>
                            sel ? p.filter((s) => s !== c.symbol) : [...p, c.symbol],
                          )
                        }
                      />
                    );
                  })}
              </Stack>
            ))}
          </Stack>
          <GrowthChart dates={data.dates} lines={lines} from={from} />
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            Beating the S&amp;P 500 over one stretch doesn&apos;t mean a stock will keep doing it.
            Compare the worst drop too: a stock that grew more but fell much harder along the way
            was a bumpier ride.
          </Typography>
        </CardContent>
      </Card>
    </Stack>
  );
}

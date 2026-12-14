"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Grid from "@mui/material/Grid";
import InputAdornment from "@mui/material/InputAdornment";
import Slider from "@mui/material/Slider";
import Stack from "@mui/material/Stack";
import { useTheme } from "@mui/material/styles";
import Tab from "@mui/material/Tab";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Tabs from "@mui/material/Tabs";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { LineChart } from "@mui/x-charts/LineChart";
import {
  impliedYearlyChange,
  projectVests,
  sharesText,
  type VestEvent,
} from "@strategy-lab/shared";
import { useMemo, useState, type ReactNode } from "react";
import { day, money, signedPct } from "@/lib/format";
import { ChartSignature } from "@/components/brand/ChartSignature";

/** "Schedule" and "What if" tabs on a stock award card. */
export function AwardTabs({ schedule, whatIf }: { schedule: ReactNode; whatIf: ReactNode }) {
  const [tab, setTab] = useState(0);
  return (
    <Box>
      <Tabs value={tab} onChange={(_, v: number) => setTab(v)} sx={{ mb: 2 }}>
        <Tab label="Vesting schedule" />
        <Tab label="What if the price changes?" />
      </Tabs>
      {tab === 0 ? schedule : whatIf}
    </Box>
  );
}

const PRESETS: { label: string; value: number }[] = [
  { label: "Falls 20% a year", value: -0.2 },
  { label: "Stays the same", value: 0 },
  { label: "Rises 10% a year", value: 0.1 },
  { label: "Rises 25% a year", value: 0.25 },
  { label: "Rises 50% a year", value: 0.5 },
];

const num = (s: string) => {
  const n = Number(s.replace(/[$,\s]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
};
const toDate = (d: string) => new Date(`${d}T00:00:00Z`);
const dollarsShort = (v: number) =>
  Math.abs(v) >= 1e6
    ? `$${(v / 1e6).toFixed(1)}M`
    : Math.abs(v) >= 1e3
      ? `$${Math.round(v / 1e3)}k`
      : `$${Math.round(v)}`;

/**
 * Play with the future price: pick a yearly change (or a price by the last
 * vest) and see what each batch would be worth on its vest day.
 */
export function AwardWhatIf({
  symbol,
  vests,
  today,
  price,
  priceNote,
}: {
  priceNote: string;
  symbol: string;
  vests: VestEvent[];
  today: string;
  price: number | null;
}) {
  const theme = useTheme();
  const [start, setStart] = useState(price == null ? "" : price.toFixed(2));
  const [change, setChange] = useState(0.1);
  const [target, setTarget] = useState("");
  const [tax, setTax] = useState(0.35);
  const startPrice = num(start);
  const future = vests.filter((v) => v.date > today);
  const lastDate = future.at(-1)?.date ?? null;

  const p = useMemo(
    () => (startPrice ? projectVests(vests, today, startPrice, change, tax) : null),
    [vests, today, startPrice, change, tax],
  );

  if (!future.length)
    return <Typography color="text.secondary">Every batch has already vested.</Typography>;

  const applyTarget = (s: string) => {
    setTarget(s);
    const t = num(s);
    if (t && startPrice && lastDate) {
      const g = impliedYearlyChange(startPrice, t, today, lastDate);
      if (g != null) setChange(Math.max(-0.9, Math.min(3, g)));
    }
  };
  const pickChange = (g: number) => {
    setChange(g);
    setTarget("");
  };
  const lastPrice = p?.rows.at(-1)?.price ?? null;
  const diff = p ? p.totalValue - p.flatValue : null;

  return (
    <Stack spacing={2.5}>
      <Alert severity="info" variant="outlined">
        A make-believe calculator, not a forecast. Nobody knows what {symbol} will cost on each vest
        day. Try a few very different answers, including a fall, to see the range of what you might
        get.
      </Alert>

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: 3 }}>
          <TextField
            label="Price today"
            size="small"
            fullWidth
            value={start}
            onChange={(e) => setStart(e.target.value)}
            helperText={priceNote}
            slotProps={{
              input: { startAdornment: <InputAdornment position="start">$</InputAdornment> },
              htmlInput: { inputMode: "decimal" },
            }}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <Typography variant="body2" gutterBottom>
            Price change each year: <b>{signedPct(change, 0)}</b>
          </Typography>
          <Slider
            value={Math.round(change * 100)}
            min={-50}
            max={100}
            step={1}
            onChange={(_, v) => pickChange((v as number) / 100)}
            marks={[{ value: -50 }, { value: 0, label: "0%" }, { value: 50 }, { value: 100 }]}
            valueLabelDisplay="auto"
            valueLabelFormat={(v) => `${v > 0 ? "+" : ""}${v}%`}
            aria-label="Yearly price change"
          />
          <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }}>
            {PRESETS.map((pr) => (
              <Chip
                key={pr.label}
                label={pr.label}
                size="small"
                color={Math.abs(change - pr.value) < 0.0005 && !target ? "primary" : "default"}
                onClick={() => pickChange(pr.value)}
              />
            ))}
          </Stack>
        </Grid>
        <Grid size={{ xs: 12, md: 3 }}>
          <TextField
            label={lastDate ? `Or: price by ${day(lastDate)}` : "Or: price at the end"}
            size="small"
            fullWidth
            value={target}
            onChange={(e) => applyTarget(e.target.value)}
            helperText="Sets the yearly change to get there"
            slotProps={{
              input: { startAdornment: <InputAdornment position="start">$</InputAdornment> },
              htmlInput: { inputMode: "decimal" },
            }}
          />
        </Grid>
      </Grid>

      {!p ? (
        <Typography color="text.secondary">Type today&apos;s price to start.</Typography>
      ) : (
        <>
          <Grid container spacing={2}>
            {[
              {
                label: "Worth on the vest days",
                value: money(p.totalValue, 0),
                sub: `${sharesText(p.totalShares)} shares still to vest`,
              },
              {
                label: "Compared with today's price",
                value: `${diff! >= 0 ? "+" : "−"}${money(Math.abs(diff!), 0)}`,
                sub: `${money(p.flatValue, 0)} if the price stays at ${money(startPrice)}`,
              },
              {
                label: `After setting aside ${Math.round(tax * 100)}% for tax`,
                value: money(p.afterTax, 0),
                sub: "A rough guess, see below",
              },
              {
                label: lastDate ? `${symbol} price on ${day(lastDate)}` : "Price at the end",
                value: money(lastPrice),
                sub: `${signedPct(change, 0)} a year from ${money(startPrice)}`,
              },
            ].map((m) => (
              <Grid key={m.label} size={{ xs: 6, md: 3 }}>
                <Typography variant="body2" color="text.secondary">
                  {m.label}
                </Typography>
                <Typography variant="h5" sx={{ fontWeight: 600 }}>
                  {m.value}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {m.sub}
                </Typography>
              </Grid>
            ))}
          </Grid>

          <Box>
            <Typography variant="body2" color="text.secondary">
              Value received so far, adding up batch by batch
            </Typography>
            <LineChart
              height={260}
              skipAnimation
              xAxis={[
                {
                  scaleType: "time",
                  data: p.rows.map((r) => toDate(r.date)),
                  valueFormatter: (d: Date) =>
                    d.toLocaleDateString("en-US", {
                      month: "short",
                      year: "numeric",
                      timeZone: "UTC",
                    }),
                },
              ]}
              yAxis={[{ valueFormatter: (v: number) => dollarsShort(v), width: 64 }]}
              series={[
                {
                  id: "whatif",
                  label: `Your what-if (${signedPct(change, 0)} a year)`,
                  data: p.rows.map((r) => r.runningValue),
                  color: theme.palette.secondary.main,
                  valueFormatter: (v) => (v == null ? "" : money(v, 0)),
                },
                {
                  id: "flat",
                  label: "Price stays the same",
                  data: p.rows.reduce<number[]>(
                    (acc, r) => [...acc, (acc.at(-1) ?? 0) + r.flatValue],
                    [],
                  ),
                  color: theme.palette.text.secondary,
                  showMark: false,
                  valueFormatter: (v) => (v == null ? "" : money(v, 0)),
                },
              ]}
            >
              <ChartSignature />
            </LineChart>
          </Box>

          <Box sx={{ overflowX: "auto" }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Vest date</TableCell>
                  <TableCell align="right">Shares</TableCell>
                  <TableCell align="right">Price that day</TableCell>
                  <TableCell align="right">Batch worth</TableCell>
                  <TableCell align="right">Running total</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {p.rows.map((r) => (
                  <TableRow key={r.date}>
                    <TableCell>{day(r.date)}</TableCell>
                    <TableCell align="right">{sharesText(r.shares)}</TableCell>
                    <TableCell align="right">{money(r.price)}</TableCell>
                    <TableCell align="right">{money(r.value, 0)}</TableCell>
                    <TableCell align="right">{money(r.runningValue, 0)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>

          <Box sx={{ maxWidth: 520 }}>
            <Typography variant="body2" gutterBottom>
              Set aside for tax: <b>{Math.round(tax * 100)}%</b>
            </Typography>
            <Slider
              value={Math.round(tax * 100)}
              min={0}
              max={55}
              step={1}
              onChange={(_, v) => setTax((v as number) / 100)}
              valueLabelDisplay="auto"
              valueLabelFormat={(v) => `${v}%`}
              aria-label="Share set aside for tax"
            />
            <Typography variant="caption" color="text.secondary">
              Vested shares count as pay on the day they arrive, so income tax and payroll tax are
              due on their value then. Your employer usually keeps back some shares to cover it.
              Between federal, state and payroll taxes many people end up around 30 to 45%. This is
              a rough slider to see the effect, not tax advice; a tax professional can give you your
              real number. Any rise after a batch vests is taxed separately, when you sell.
            </Typography>
          </Box>
        </>
      )}
    </Stack>
  );
}

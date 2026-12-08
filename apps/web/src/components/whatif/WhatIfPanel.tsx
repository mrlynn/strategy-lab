"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Grid from "@mui/material/Grid";
import InputAdornment from "@mui/material/InputAdornment";
import Slider from "@mui/material/Slider";
import Stack from "@mui/material/Stack";
import Tab from "@mui/material/Tab";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Tabs from "@mui/material/Tabs";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import { LineChart } from "@mui/x-charts/LineChart";
import { useMemo, useState } from "react";
import { Term } from "@/components/Term";
import type { ChartData } from "@/lib/chart-types";
import { day, int, money, pct, signedPct } from "@/lib/format";
import {
  HISTORIC_PERIODS,
  backToLevel,
  betaLast,
  changeBetween,
  dropEpisodes,
  fillForward,
  gainToRecover,
  indexOnOrAfter,
  indexOnOrBefore,
  lumpSum,
  monthlyInvesting,
  worstDropBetween,
} from "@/lib/whatif";
import type { DateWindow } from "@/components/chart/TradingChart";

type TabId = "once" | "monthly" | "drop" | "past";

const toDate = (d: string) => new Date(`${d}T00:00:00Z`);
const yearsBack = (last: string, years: number, first: string) => {
  const d = toDate(last);
  d.setUTCFullYear(d.getUTCFullYear() - years);
  const s = d.toISOString().slice(0, 10);
  return s < first ? first : s;
};
const whole = (v: number) => money(v, 0);
const colored = (v: number | null | undefined, text: string) => (
  <Box
    component="span"
    sx={{ color: v == null ? undefined : v >= 0 ? "success.main" : "error.main", fontWeight: 700 }}
  >
    {text}
  </Box>
);

function MoneyField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <TextField
      label={label}
      size="small"
      type="number"
      value={value || ""}
      onChange={(e) => onChange(Math.max(0, Number(e.target.value)))}
      slotProps={{
        input: { startAdornment: <InputAdornment position="start">$</InputAdornment> },
        htmlInput: { min: 0, step: 100 },
      }}
      sx={{ width: 170 }}
    />
  );
}

function DateField({
  label,
  value,
  onChange,
  min,
  max,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  min: string;
  max: string;
}) {
  return (
    <TextField
      label={label}
      size="small"
      type="date"
      value={value}
      onChange={(e) => e.target.value && onChange(e.target.value)}
      slotProps={{ inputLabel: { shrink: true }, htmlInput: { min, max } }}
      sx={{ width: 170 }}
    />
  );
}

function Stat({
  label,
  value,
  sub,
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  sub?: React.ReactNode;
}) {
  return (
    <Box>
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
      <Typography variant="h5" sx={{ fontWeight: 600 }}>
        {value}
      </Typography>
      {sub && (
        <Typography variant="caption" color="text.secondary">
          {sub}
        </Typography>
      )}
    </Box>
  );
}

/** Dollar lines over time for a what-if: always labelled as the value of your money. */
function ValueChart({
  dates,
  lines,
}: {
  dates: string[];
  lines: { id: string; label: string; data: number[]; color: string; dashed?: boolean }[];
}) {
  const x = useMemo(() => dates.map(toDate), [dates]);
  const multiYear = dates.length > 600;
  return (
    <Box sx={{ width: "100%", height: 260 }}>
      <LineChart
        xAxis={[
          {
            scaleType: "time",
            data: x,
            ...(multiYear ? { tickNumber: Math.ceil(dates.length / 252) } : {}),
            valueFormatter: (d: Date, ctx: { location: string }) =>
              ctx.location === "tick"
                ? multiYear
                  ? String(d.getUTCFullYear())
                  : d.toLocaleDateString("en-US", {
                      month: "short",
                      year: "2-digit",
                      timeZone: "UTC",
                    })
                : day(d.toISOString()),
          },
        ]}
        yAxis={[
          {
            width: 72,
            valueFormatter: (v: number) =>
              v >= 1e6
                ? `$${(v / 1e6).toFixed(1)}M`
                : v >= 1e3
                  ? `$${Math.round(v / 1e3)}k`
                  : `$${Math.round(v)}`,
          },
        ]}
        series={lines.map((l) => ({
          id: l.id,
          label: l.label,
          data: l.data,
          color: l.color,
          showMark: false,
          valueFormatter: (v: number | null) => (v == null ? "" : whole(v)),
        }))}
        sx={
          Object.fromEntries(
            lines
              .filter((l) => l.dashed)
              .map((l) => [`& path[data-series="${l.id}"]`, { strokeDasharray: "5 4" }]),
          ) as Record<string, Record<string, string | number>>
        }
        grid={{ horizontal: true }}
        margin={{ right: 12 }}
      />
    </Box>
  );
}

/** Your real position, from What I own. */
export interface OwnedPosition {
  shares: number;
  costPerShare: number | null;
  value: number | null;
}

/** "What if" scenarios for one stock, next to the S&P 500. */
export function WhatIfPanel({
  data,
  onShow,
  suggested,
  owned = null,
}: {
  data: ChartData;
  /** Show a date window on the main chart. */
  onShow: (w: DateWindow) => void;
  /** The window currently on the main chart, offered as a starting date. */
  suggested?: DateWindow | null;
  /** When you own it, the drop test starts from your real shares. */
  owned?: OwnedPosition | null;
}) {
  const theme = useTheme();
  const first = data.dates[0]!;
  const last = data.dates.at(-1)!;
  const sym = data.symbol;
  // What-ifs use prices with dividends reinvested, like a real holding would.
  const tr = useMemo(() => data.c.map((v, i) => v * data.divFactor[i]!), [data]);
  const spy = useMemo(() => fillForward(data.spy), [data.spy]);
  const hasSpy = spy.some((v) => v != null);

  const [tab, setTab] = useState<TabId>("once");
  const [amount, setAmount] = useState(10_000);
  const [start, setStart] = useState(() => yearsBack(last, 5, first));
  const [end, setEnd] = useState(last);
  const [monthly, setMonthly] = useState(500);
  const [mStart, setMStart] = useState(() => yearsBack(last, 5, first));
  const [holdMode, setHoldMode] = useState<"dollars" | "shares">(owned ? "shares" : "dollars");
  const [holding, setHolding] = useState(owned ? owned.shares : 10_000);
  const usingMine = owned != null && holdMode === "shares" && holding === owned.shares;
  const [drop, setDrop] = useState(20);

  const si = Math.max(0, indexOnOrAfter(data.dates, start));
  const ei = Math.max(si, indexOnOrBefore(data.dates, end));
  const once = useMemo(
    () => lumpSum(data.dates, tr, si, ei, amount),
    [data.dates, tr, si, ei, amount],
  );
  const onceSpy = useMemo(
    () => (hasSpy ? lumpSum(data.dates, spy, si, ei, amount) : null),
    [data.dates, spy, si, ei, amount, hasSpy],
  );

  const mi = Math.max(0, indexOnOrAfter(data.dates, mStart));
  const dca = useMemo(
    () => monthlyInvesting(data.dates, tr, mi, data.dates.length - 1, monthly),
    [data.dates, tr, mi, monthly],
  );
  const dcaSpy = useMemo(
    () => (hasSpy ? monthlyInvesting(data.dates, spy, mi, data.dates.length - 1, monthly) : null),
    [data.dates, spy, mi, monthly, hasSpy],
  );

  const lastPrice = data.c.at(-1)!;
  const holdingValue = holdMode === "dollars" ? holding : holding * lastPrice;
  const lose = (holdingValue * drop) / 100;
  const episodes = useMemo(() => dropEpisodes(data.dates, tr, drop / 100), [data.dates, tr, drop]);
  const worstEp = episodes.reduce<(typeof episodes)[number] | null>(
    (w, e) => (w == null || e.drop < w.drop ? e : w),
    null,
  );
  const recovered = episodes.filter((e) => e.daysToRecover != null);
  const medianRecovery = recovered.length
    ? [...recovered].sort((a, b) => a.daysToRecover! - b.daysToRecover!)[recovered.length >> 1]!
        .daysToRecover!
    : null;
  const beta = useMemo(() => (hasSpy ? betaLast(tr, spy) : null), [tr, spy, hasSpy]);

  const periods = useMemo(
    () =>
      HISTORIC_PERIODS.map((p) => {
        const a = indexOnOrAfter(data.dates, p.start);
        const b = indexOnOrBefore(data.dates, p.end);
        const covered = data.dates[0]! <= p.start && a >= 0 && b > a;
        return {
          ...p,
          covered,
          stock: covered ? changeBetween(tr, a, b) : null,
          market: covered ? changeBetween(spy, a, b) : null,
          worst: covered ? worstDropBetween(tr, a, b) : null,
          back: covered && p.kind === "drop" ? backToLevel(data.dates, tr, a, b) : null,
        };
      }),
    [data.dates, tr, spy],
  );

  const show = (from: string, to: string) => {
    onShow({ from, to });
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <Stack spacing={2}>
      <Tabs
        value={tab}
        onChange={(_, v: TabId) => setTab(v)}
        variant="scrollable"
        allowScrollButtonsMobile
      >
        <Tab value="once" label="If I'd invested once" />
        <Tab value="monthly" label="If I'd invested monthly" />
        <Tab value="drop" label="What if it drops?" />
        <Tab value="past" label="Past rough patches" />
      </Tabs>

      {tab === "once" && (
        <Stack spacing={2}>
          <Typography variant="body2" color="text.secondary">
            A <Term k="lumpSum">lump sum</Term>: all the money in on one day, dividends reinvested,
            no selling along the way. Compared with putting the same money in an S&amp;P 500 fund
            (SPY) on the same day.
          </Typography>
          <Stack direction="row" sx={{ gap: 2, flexWrap: "wrap", alignItems: "center" }}>
            <MoneyField label="Invest" value={amount} onChange={setAmount} />
            <DateField label="On" value={start} onChange={setStart} min={first} max={last} />
            <DateField label="Until" value={end} onChange={setEnd} min={first} max={last} />
            {suggested && (
              <Button
                size="small"
                onClick={() => {
                  setStart(suggested.from < first ? first : suggested.from);
                  setEnd(suggested.to > last ? last : suggested.to);
                }}
              >
                Use the dates on the chart
              </Button>
            )}
          </Stack>
          {once && amount > 0 ? (
            <>
              <Grid container spacing={2}>
                <Grid size={{ xs: 6, md: 3 }}>
                  <Stat
                    label={`Worth on ${day(once.endDate)}`}
                    value={whole(once.final)}
                    sub={
                      <>
                        {colored(once.gain, `${once.gain >= 0 ? "+" : ""}${whole(once.gain)}`)} (
                        {signedPct(once.totalReturn, 0)})
                      </>
                    }
                  />
                </Grid>
                <Grid size={{ xs: 6, md: 3 }}>
                  <Stat
                    label={<Term k="cagr">Per year</Term>}
                    value={signedPct(once.cagr)}
                    sub={once.cagr == null ? "Shown for a year or more" : undefined}
                  />
                </Grid>
                <Grid size={{ xs: 6, md: 3 }}>
                  <Stat
                    label="At its lowest"
                    value={whole(once.lowestValue)}
                    sub={`on ${day(once.lowestDate)}`}
                  />
                </Grid>
                <Grid size={{ xs: 6, md: 3 }}>
                  <Stat
                    label="Same money in the S&P 500"
                    value={onceSpy ? whole(onceSpy.final) : "—"}
                    sub={onceSpy ? signedPct(onceSpy.totalReturn, 0) : "No SPY prices stored"}
                  />
                </Grid>
              </Grid>
              <Typography variant="body2">
                {once.worstDrop < -0.005 ? (
                  <>
                    The hardest part: between {day(once.worstDropFrom)} and {day(once.worstDropTo)}{" "}
                    your investment fell {pct(-once.worstDrop, 0)} from its high. Would you have
                    held on?{" "}
                  </>
                ) : (
                  "It never fell meaningfully below a previous high in this stretch. "
                )}
                {onceSpy &&
                  (once.final >= onceSpy.final
                    ? `${sym} beat the S&P 500 by ${whole(once.final - onceSpy.final)}.`
                    : `The S&P 500 fund would have done ${whole(onceSpy.final - once.final)} better.`)}
              </Typography>
              <ValueChart
                dates={data.dates.slice(si, ei + 1)}
                lines={[
                  {
                    id: "stock",
                    label: `Your ${whole(amount)} in ${sym}`,
                    data: once.values,
                    color: theme.palette.primary.main,
                  },
                  ...(onceSpy
                    ? [
                        {
                          id: "spy",
                          label: `In the S&P 500 (SPY)`,
                          data: onceSpy.values,
                          color: theme.palette.secondary.main,
                        },
                      ]
                    : []),
                  {
                    id: "in",
                    label: "Money put in",
                    data: once.values.map(() => amount),
                    color: theme.palette.text.secondary,
                    dashed: true,
                  },
                ]}
              />
              <Box>
                <Button size="small" onClick={() => show(once.startDate, once.endDate)}>
                  Show these dates on the chart
                </Button>
              </Box>
            </>
          ) : (
            <Alert severity="info">Pick an amount and two dates with prices between them.</Alert>
          )}
        </Stack>
      )}

      {tab === "monthly" && (
        <Stack spacing={2}>
          <Typography variant="body2" color="text.secondary">
            <Term k="dca">Dollar-cost averaging</Term>: the same amount on the first trading day of
            every month, whatever the price, dividends reinvested. It&apos;s how most retirement
            plans invest.
          </Typography>
          <Stack direction="row" sx={{ gap: 2, flexWrap: "wrap", alignItems: "center" }}>
            <MoneyField label="Every month" value={monthly} onChange={setMonthly} />
            <DateField
              label="Starting"
              value={mStart}
              onChange={setMStart}
              min={first}
              max={last}
            />
          </Stack>
          {dca && monthly > 0 ? (
            <>
              <Grid container spacing={2}>
                <Grid size={{ xs: 6, md: 3 }}>
                  <Stat
                    label="You'd have put in"
                    value={whole(dca.totalIn)}
                    sub={`${dca.buys} monthly buys`}
                  />
                </Grid>
                <Grid size={{ xs: 6, md: 3 }}>
                  <Stat
                    label={`Worth on ${day(dca.endDate)}`}
                    value={whole(dca.final)}
                    sub={colored(
                      dca.gain,
                      `${dca.gain >= 0 ? "+" : ""}${whole(dca.gain)} (${signedPct(dca.gainPct, 0)})`,
                    )}
                  />
                </Grid>
                <Grid size={{ xs: 6, md: 3 }}>
                  <Stat
                    label="Same plan in the S&P 500"
                    value={dcaSpy ? whole(dcaSpy.final) : "—"}
                    sub={dcaSpy ? signedPct(dcaSpy.gainPct, 0) : "No SPY prices stored"}
                  />
                </Grid>
                <Grid size={{ xs: 6, md: 3 }}>
                  <Stat
                    label="Lowest point vs money in"
                    value={signedPct(
                      Math.min(...dca.valueByDay.map((v, k) => v / dca.investedByDay[k]! - 1)),
                      0,
                    )}
                    sub="The worst it looked along the way"
                  />
                </Grid>
              </Grid>
              <ValueChart
                dates={data.dates.slice(mi)}
                lines={[
                  {
                    id: "stock",
                    label: `Value in ${sym}`,
                    data: dca.valueByDay,
                    color: theme.palette.primary.main,
                  },
                  ...(dcaSpy
                    ? [
                        {
                          id: "spy",
                          label: "Value in the S&P 500 (SPY)",
                          data: dcaSpy.valueByDay,
                          color: theme.palette.secondary.main,
                        },
                      ]
                    : []),
                  {
                    id: "in",
                    label: "Money put in",
                    data: dca.investedByDay,
                    color: theme.palette.text.secondary,
                    dashed: true,
                  },
                ]}
              />
              <Typography variant="body2" color="text.secondary">
                When the blue line dips under the dashed one, the plan was showing a loss at that
                moment. Buying through the dips is what usually makes monthly investing recover
                faster than a single purchase made at a high.
              </Typography>
            </>
          ) : (
            <Alert severity="info">Pick a monthly amount and a starting date.</Alert>
          )}
        </Stack>
      )}

      {tab === "drop" && (
        <Stack spacing={2}>
          <Typography variant="body2" color="text.secondary">
            A stress test: what a fall would do to a holding, and how often {sym} has actually
            fallen that far since {day(first)}.
            {usingMine &&
              " It starts from the shares you really own; change the number to try others."}
          </Typography>
          <Stack direction="row" sx={{ gap: 2, flexWrap: "wrap", alignItems: "center" }}>
            <ToggleButtonGroup
              size="small"
              exclusive
              value={holdMode}
              onChange={(_, v: "dollars" | "shares" | null) => {
                if (!v) return;
                setHoldMode(v);
                setHolding(
                  v === "shares"
                    ? Math.max(1, Math.round(holding / lastPrice))
                    : Math.round(holding * lastPrice),
                );
              }}
            >
              <ToggleButton value="dollars">I own $</ToggleButton>
              <ToggleButton value="shares">I own shares</ToggleButton>
            </ToggleButtonGroup>
            {holdMode === "dollars" ? (
              <MoneyField label={`Worth of ${sym}`} value={holding} onChange={setHolding} />
            ) : (
              <TextField
                label="Shares"
                size="small"
                type="number"
                value={holding || ""}
                onChange={(e) => setHolding(Math.max(0, Number(e.target.value)))}
                sx={{ width: 140 }}
                helperText={`${whole(holdingValue)} at ${money(lastPrice)}`}
              />
            )}
            <Box sx={{ width: 260, px: 1 }}>
              <Typography variant="caption" color="text.secondary">
                If it falls {drop}%
              </Typography>
              <Slider
                size="small"
                value={drop}
                min={5}
                max={70}
                step={5}
                marks={[{ value: 10 }, { value: 20 }, { value: 30 }, { value: 50 }]}
                onChange={(_, v) => setDrop(v as number)}
                valueLabelDisplay="auto"
                valueLabelFormat={(v) => `−${v}%`}
              />
            </Box>
          </Stack>
          <Grid container spacing={2}>
            <Grid size={{ xs: 6, md: 3 }}>
              <Stat
                label="You'd lose"
                value={colored(-1, `−${whole(lose)}`)}
                sub={`leaving ${whole(holdingValue - lose)}`}
              />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <Stat
                label="To get back to even"
                value={`+${Math.round(gainToRecover(-drop / 100) * 100)}%`}
                sub="A fall needs a bigger rise to undo it"
              />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <Stat
                label={`Falls of ${drop}%+ since ${first.slice(0, 4)}`}
                value={episodes.length}
                sub={
                  worstEp
                    ? `Worst: ${pct(-worstEp.drop, 0)} (${day(worstEp.peakDate)} to ${day(worstEp.troughDate)})`
                    : "None"
                }
              />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <Stat
                label={<Term k="recovery">Typical recovery</Term>}
                value={
                  medianRecovery == null
                    ? "—"
                    : medianRecovery < 60
                      ? `${medianRecovery} days`
                      : `${(medianRecovery / 30.4).toFixed(0)} months`
                }
                sub={
                  episodes.some((e) => e.recoveredDate == null)
                    ? "Still below its last high now"
                    : "From the low back to the old high"
                }
              />
            </Grid>
          </Grid>
          {usingMine && owned.costPerShare != null && (
            <Typography variant="body2">
              {(() => {
                const after = lastPrice * (1 - drop / 100);
                const paid = owned.costPerShare;
                const vsPaid = (after - paid) * owned.shares;
                return vsPaid >= 0 ? (
                  <>
                    After a {drop}% fall the price would be about {money(after)}, still above the{" "}
                    {money(paid)} a share you paid, so you&apos;d still be{" "}
                    {colored(1, `+${whole(vsPaid)}`)} ahead overall.
                  </>
                ) : (
                  <>
                    After a {drop}% fall the price would be about {money(after)}, below the{" "}
                    {money(paid)} a share you paid, so you&apos;d be{" "}
                    {colored(-1, `−${whole(-vsPaid)}`)} behind what you put in.
                  </>
                );
              })()}
            </Typography>
          )}
          {beta != null && beta < 0.3 && (
            <Alert severity="info" variant="outlined">
              If the whole market fell {drop}%: over the past year {sym} barely moved with the
              market (its <Term k="beta">beta</Term> was {beta.toFixed(2)}), so the past year gives
              no useful estimate. In real crashes most stocks fall together anyway; the Past rough
              patches tab shows what {sym} really did.
            </Alert>
          )}
          {beta != null && beta >= 0.3 && (
            <Alert severity="info" variant="outlined">
              If the whole market fell {drop}%: over the past year {sym}&apos;s{" "}
              <Term k="beta">beta</Term> was {beta.toFixed(2)}, so on average it moved about{" "}
              {beta.toFixed(1)}× the market. That would suggest a fall of roughly{" "}
              {pct(Math.min(1, (beta * drop) / 100), 0)}, about{" "}
              {whole(Math.min(1, (beta * drop) / 100) * holdingValue)} on your holding. In real
              crashes stocks often fall more together than beta suggests; the Past rough patches tab
              shows what {sym} really did.
            </Alert>
          )}
          {episodes.length > 0 && (
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>High</TableCell>
                  <TableCell>Low</TableCell>
                  <TableCell align="right">Fall</TableCell>
                  <TableCell>Back to the high</TableCell>
                  <TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {episodes
                  .slice()
                  .reverse()
                  .slice(0, 8)
                  .map((e) => (
                    <TableRow key={e.peakDate}>
                      <TableCell>{day(e.peakDate)}</TableCell>
                      <TableCell>{day(e.troughDate)}</TableCell>
                      <TableCell align="right">{pct(e.drop, 0)}</TableCell>
                      <TableCell>
                        {e.recoveredDate
                          ? `${day(e.recoveredDate)} (${int(e.daysToRecover! / 30.4)} months after the low)`
                          : "Not yet"}
                      </TableCell>
                      <TableCell align="right">
                        <Button
                          size="small"
                          onClick={() => show(e.peakDate, e.recoveredDate ?? last)}
                        >
                          Show
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          )}
        </Stack>
      )}

      {tab === "past" && (
        <Stack spacing={2}>
          <Typography variant="body2" color="text.secondary">
            How {sym} did through recent big moves in the market, next to the S&amp;P 500. Dates are
            the S&amp;P 500&apos;s high and low. A <Term k="bearMarket">bear market</Term> is a fall
            of 20% or more.
          </Typography>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Period</TableCell>
                <TableCell align="right">{sym}</TableCell>
                <TableCell align="right">S&amp;P 500</TableCell>
                <TableCell align="right">
                  <Term k="maxDrawdown">{sym} worst drop</Term>
                </TableCell>
                <TableCell>{sym} back to its starting price</TableCell>
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {periods.map((p) => (
                <TableRow key={p.id}>
                  <TableCell sx={{ maxWidth: 360 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {p.name}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {day(p.start)} to {day(p.end)}. {p.what}
                    </Typography>
                  </TableCell>
                  {p.covered ? (
                    <>
                      <TableCell align="right">{colored(p.stock, signedPct(p.stock, 0))}</TableCell>
                      <TableCell align="right">{signedPct(p.market, 0)}</TableCell>
                      <TableCell align="right">{pct(p.worst, 0)}</TableCell>
                      <TableCell>
                        {p.kind === "rise" ? "—" : p.back ? day(p.back) : "Not yet"}
                      </TableCell>
                      <TableCell align="right">
                        <Button
                          size="small"
                          onClick={() =>
                            show(
                              p.start,
                              p.kind === "drop" && p.back && p.back < last ? p.back : p.end,
                            )
                          }
                        >
                          Show
                        </Button>
                      </TableCell>
                    </>
                  ) : (
                    <TableCell colSpan={5}>
                      <Typography variant="caption" color="text.secondary">
                        No {sym} prices stored that far back.
                      </Typography>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Stack>
      )}

      <Typography variant="caption" color="text.secondary">
        Looking back, not forward: these replay what already happened, with dividends reinvested and
        no taxes or trading costs. They aren&apos;t predictions or advice.
      </Typography>
    </Stack>
  );
}

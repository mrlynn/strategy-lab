"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Link from "@mui/material/Link";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import {
  STAGE_TEXT,
  SURPRISE_TEXT,
  type OvernightStage,
  type Surprise,
} from "@strategy-lab/shared";
import NextLink from "next/link";
import { useEffect, useState } from "react";
import { Sparkline } from "@/components/Sparkline";
import { Term } from "@/components/Term";
import { StockLogo } from "@/components/stocks/StockLogo";
import { money, signedPct } from "@/lib/format";
import type {
  CryptoRow,
  EarningsRow,
  MineRow,
  NewsBit,
  OvernightPayload,
  OvernightRow,
} from "@/lib/live/overnight";

const NY: Intl.DateTimeFormatOptions = { timeZone: "America/New_York" };

function clock(ms: number): string {
  return new Date(ms).toLocaleTimeString("en-US", { ...NY, hour: "numeric", minute: "2-digit" });
}

function dayName(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function tone(x: number | null | undefined) {
  return x == null
    ? "text.secondary"
    : x > 0.0005
      ? "success.main"
      : x < -0.0005
        ? "error.main"
        : "text.secondary";
}

function strokeFor(x: number | null | undefined) {
  return x == null || Math.abs(x) < 0.0005
    ? "var(--mui-palette-text-secondary)"
    : x > 0
      ? "var(--mui-palette-success-main)"
      : "var(--mui-palette-error-main)";
}

function countdown(ms: number): string {
  if (ms <= 0) return "now";
  const m = Math.round(ms / 60_000);
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  const mm = m % 60;
  if (d) return `${d}d ${h}h`;
  return h ? `${h}h ${mm}m` : `${mm} min`;
}

function Change({
  x,
  thin,
  size = "body2",
}: {
  x: number | null;
  thin?: boolean;
  size?: "body2" | "h3";
}) {
  if (x == null)
    return (
      <Typography variant={size} color="text.secondary" component="span">
        —
      </Typography>
    );
  return (
    <Typography
      variant={size}
      component="span"
      sx={{
        color: tone(x),
        fontWeight: 600,
        fontVariantNumeric: "tabular-nums",
        opacity: thin ? 0.55 : 1,
      }}
    >
      {signedPct(x)}
    </Typography>
  );
}

function ThinTag() {
  return (
    <Tooltip title="Very few shares traded, so this price may not mean much yet.">
      <Chip size="small" variant="outlined" label="few trades" sx={{ height: 20, fontSize: 11 }} />
    </Tooltip>
  );
}

function SectionTitle({
  label,
  children,
  note,
}: {
  label: string;
  children: React.ReactNode;
  note?: React.ReactNode;
}) {
  return (
    <Box sx={{ mb: 1.5 }}>
      <Typography variant="h2" data-jump-label={label}>
        {children}
      </Typography>
      {note && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, maxWidth: "80ch" }}>
          {note}
        </Typography>
      )}
    </Box>
  );
}

// ---------------------------------------------------------------- timeline

const STAGES: { id: OvernightStage; label: string; when: string }[] = [
  { id: "after-hours", label: "After hours", when: "4 – 8 PM" },
  { id: "overnight", label: "Overnight", when: "8 PM – 4 AM" },
  { id: "pre-market", label: "Pre-market", when: "4 – 9:30 AM" },
  { id: "open", label: "Opening bell", when: "9:30 AM" },
];

function Timeline({ stage }: { stage: OvernightStage }) {
  const idx = STAGES.findIndex((s) => s.id === stage);
  return (
    <Box
      role="list"
      aria-label="Where we are between the close and the open"
      sx={{
        display: "grid",
        gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", sm: "repeat(4, minmax(0, 1fr))" },
        gap: 0.75,
      }}
    >
      {STAGES.map((s, i) => {
        const now = i === idx;
        const past = i < idx;
        return (
          <Box
            key={s.id}
            role="listitem"
            aria-current={now ? "step" : undefined}
            sx={{
              px: 1.25,
              py: 1,
              borderRadius: 2,
              bgcolor: now
                ? "primary.main"
                : past
                  ? "rgba(var(--mui-palette-primary-mainChannel) / 0.12)"
                  : "action.hover",
              color: now ? "primary.contrastText" : "text.primary",
            }}
          >
            <Typography variant="subtitle2" sx={{ fontWeight: 700, lineHeight: 1.2 }}>
              {s.label}
            </Typography>
            <Typography variant="caption" sx={{ opacity: 0.8 }}>
              {s.when}
            </Typography>
          </Box>
        );
      })}
    </Box>
  );
}

// ---------------------------------------------------------------- big picture

function BigPicture({ d }: { d: OvernightPayload }) {
  const [now, setNow] = useState(d.asOf);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  const st = STAGE_TEXT[d.stage];
  return (
    <Card>
      <CardContent>
        <Stack spacing={2}>
          <Stack direction="row" sx={{ alignItems: "baseline", flexWrap: "wrap", gap: 1 }}>
            <Typography variant="h2" data-jump-label="Summary" sx={{ flexGrow: 1 }}>
              The night in a nutshell
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {d.stage === "open"
                ? `Opened at ${clock(d.nextOpenAt)} on ${dayName(d.nextDay.date)}`
                : `Opening bell ${dayName(d.nextDay.date)} at ${clock(d.nextOpenAt)} · in ${countdown(d.nextOpenAt - now)}`}
            </Typography>
          </Stack>
          <Timeline stage={d.stage} />
          <Typography variant="body2" color="text.secondary">
            <b>{st.label}.</b> {st.text}
          </Typography>
          {d.story.length > 0 ? (
            <Box component="ul" sx={{ m: 0, pl: 2.5, "& li": { mb: 0.5 } }}>
              {d.story.map((s) => (
                <Typography component="li" variant="body1" key={s}>
                  {s}
                </Typography>
              ))}
            </Box>
          ) : (
            <Typography variant="body1">
              Nothing much to report yet. Check back once pre-market trading starts at 4 AM New York
              time.
            </Typography>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------- US before the bell

function UsPreview({ d }: { d: OvernightPayload }) {
  return (
    <Box>
      <SectionTitle
        label="US"
        note={
          <>
            Funds that track the big US indexes trade from 4 AM, so they hint at how the market will
            open. Professionals watch <Term k="futures">futures</Term> for this, but those prices
            cost money; these funds tell much the same story for free.
          </>
        }
      >
        US stocks before the bell
      </SectionTitle>
      <Box
        sx={{
          display: "grid",
          gap: 2,
          gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", md: "repeat(4, minmax(0, 1fr))" },
        }}
      >
        {d.us.map((u) => {
          const q = u.quote;
          return (
            <Tooltip key={u.symbol} title={u.what} placement="top">
              <Card>
                <CardContent>
                  <Typography variant="overline" color="text.secondary">
                    {u.name} · {u.symbol}
                  </Typography>
                  <Stack direction="row" sx={{ alignItems: "baseline", gap: 1 }}>
                    <Change x={q?.change ?? null} thin={q?.thin} size="h3" />
                    {q?.thin && <ThinTag />}
                  </Stack>
                  <Typography variant="caption" color="text.secondary" component="div">
                    {q?.price != null
                      ? `${money(q.price)} · closed at ${money(q.refClose)}`
                      : q
                        ? `No trades yet · closed at ${money(q.refClose)}`
                        : "No price yet"}
                  </Typography>
                  <Box sx={{ mt: 1 }}>
                    {q && q.points.length > 1 && (
                      <Sparkline
                        width={180}
                        height={36}
                        label={`${u.symbol} since yesterday's close`}
                        series={[
                          {
                            values: q.points.map(() => q.refClose),
                            color: "var(--mui-palette-divider)",
                            dashed: true,
                          },
                          { values: q.points, color: strokeFor(q.change) },
                        ]}
                      />
                    )}
                  </Box>
                </CardContent>
              </Card>
            </Tooltip>
          );
        })}
      </Box>
    </Box>
  );
}

// ---------------------------------------------------------------- your stocks

function NewsLine({ n }: { n: NewsBit | null | undefined }) {
  if (!n) return null;
  return (
    <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.25 }}>
      <Link href={n.url} target="_blank" rel="noreferrer" color="inherit" underline="hover">
        {n.headline}
      </Link>
      {n.source ? ` · ${n.source}` : ""} · {clock(n.at)}
    </Typography>
  );
}

function StockCell({ symbol, name }: { symbol: string; name?: string | undefined }) {
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
      <StockLogo symbol={symbol} size={22} />
      <Box sx={{ minWidth: 0 }}>
        <Link
          component={NextLink}
          href={`/stocks/${symbol}`}
          underline="hover"
          sx={{ fontWeight: 700 }}
        >
          {symbol}
        </Link>
        {name && (
          <Typography
            variant="caption"
            color="text.secondary"
            component="div"
            noWrap
            sx={{ maxWidth: 220 }}
          >
            {name}
          </Typography>
        )}
      </Box>
    </Stack>
  );
}

const SIZE_CHIP: Record<
  MineRow["size"],
  { label: string; color: "warning" | "info" | "default" } | null
> = {
  big: { label: "Big gap", color: "warning" },
  notable: { label: "Worth a look", color: "info" },
  small: null,
  none: null,
};

function MineTable({ d }: { d: OvernightPayload }) {
  const rows = d.mine;
  const owned = rows.filter((r) => r.dollarChange != null);
  const total = owned.reduce((a, r) => a + (r.dollarChange ?? 0), 0);
  return (
    <Card>
      <CardContent>
        <SectionTitle
          label="Your stocks"
          note={
            <>
              Your stocks (what you own, My stocks and your desk watchlist) compared with
              yesterday&apos;s close. A move of 3% or more is a big <Term k="gap">gap</Term>: the
              stock will likely open far from where it closed.
            </>
          }
        >
          Your stocks: morning gap preview
        </SectionTitle>
        {owned.length > 0 && (
          <Alert severity={total >= 0 ? "success" : "warning"} variant="outlined" sx={{ mb: 2 }}>
            If prices opened where they are now, what you own would start the day{" "}
            <b>
              {total >= 0 ? "up" : "down"} {money(Math.abs(total))}
            </b>{" "}
            from yesterday&apos;s close.
          </Alert>
        )}
        {rows.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            Add stocks on{" "}
            <Link component={NextLink} href="/stocks">
              My stocks
            </Link>{" "}
            or import what you own on{" "}
            <Link component={NextLink} href="/holdings">
              What I own
            </Link>{" "}
            to see them here.
          </Typography>
        ) : (
          <Box sx={{ overflowX: "auto" }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Stock</TableCell>
                  <TableCell align="right">Closed at</TableCell>
                  <TableCell align="right">Now</TableCell>
                  <TableCell align="right">Change</TableCell>
                  <TableCell align="right">On what you own</TableCell>
                  <TableCell sx={{ width: "40%" }}>Why it might be moving</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.slice(0, 40).map((r) => {
                  const chip = SIZE_CHIP[r.size];
                  return (
                    <TableRow key={r.symbol} hover>
                      <TableCell>
                        <StockCell symbol={r.symbol} name={r.name} />
                      </TableCell>
                      <TableCell align="right">{money(r.quote.refClose)}</TableCell>
                      <TableCell align="right">
                        {r.quote.price != null ? money(r.quote.price) : "—"}
                      </TableCell>
                      <TableCell align="right">
                        <Stack
                          direction="row"
                          spacing={0.75}
                          sx={{ justifyContent: "flex-end", alignItems: "center" }}
                        >
                          {r.quote.thin && r.quote.change != null && <ThinTag />}
                          <Change x={r.quote.change} thin={r.quote.thin} />
                        </Stack>
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={{ color: tone(r.dollarChange), fontVariantNumeric: "tabular-nums" }}
                      >
                        {r.dollarChange != null
                          ? `${r.dollarChange >= 0 ? "+" : "−"}${money(Math.abs(r.dollarChange))}`
                          : ""}
                      </TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={0.5} sx={{ flexWrap: "wrap", gap: 0.5 }}>
                          {chip && <Chip size="small" color={chip.color} label={chip.label} />}
                          {r.tags.map((t) => (
                            <Chip key={t} size="small" variant="outlined" label={t} />
                          ))}
                        </Stack>
                        <NewsLine n={r.news} />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Box>
        )}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------- movers

function MoverList({ title, rows }: { title: string; rows: OvernightRow[] }) {
  return (
    <Card sx={{ height: "100%" }}>
      <CardContent>
        <Typography variant="h3" gutterBottom>
          {title}
        </Typography>
        {rows.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            Nothing has moved 1% or more on real trading yet.
          </Typography>
        ) : (
          <Stack divider={<Box sx={{ borderTop: 1, borderColor: "divider" }} />} spacing={1}>
            {rows.map((r) => (
              <Box key={r.symbol}>
                <Stack direction="row" sx={{ alignItems: "center", gap: 1 }}>
                  <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                    <StockCell symbol={r.symbol} name={r.name} />
                  </Box>
                  {r.reported && (
                    <Tooltip title="Reported earnings while the market was shut; see the earnings list below.">
                      <Chip size="small" color="secondary" variant="outlined" label="Earnings" />
                    </Tooltip>
                  )}
                  <Box sx={{ textAlign: "right" }}>
                    <Change x={r.change} />
                    <Typography variant="caption" color="text.secondary" component="div">
                      {r.price != null ? money(r.price) : ""}
                    </Typography>
                  </Box>
                </Stack>
                <NewsLine n={r.news} />
              </Box>
            ))}
          </Stack>
        )}
      </CardContent>
    </Card>
  );
}

function Movers({ d }: { d: OvernightPayload }) {
  return (
    <Box>
      <SectionTitle
        label="Movers"
        note={
          <>
            The S&amp;P 500 stocks (and yours) that moved most since the close, with the newest
            headline about each. Prices on just a handful of shares are left out (
            <Term k="thinTrading">thin trading</Term>).
          </>
        }
      >
        Biggest movers since the close
      </SectionTitle>
      <Box
        sx={{
          display: "grid",
          gap: 3,
          gridTemplateColumns: { xs: "1fr", md: "repeat(2, minmax(0, 1fr))" },
        }}
      >
        <MoverList title="Up" rows={d.movers.up} />
        <MoverList title="Down" rows={d.movers.down} />
      </Box>
    </Box>
  );
}

// ---------------------------------------------------------------- earnings

const VERDICT_COLOR: Record<Surprise, "success" | "error" | "default"> = {
  beat: "success",
  miss: "error",
  inline: "default",
  pending: "default",
  unknown: "default",
};

function Verdict({ v, pct }: { v: Surprise; pct: number | null }) {
  return (
    <Chip
      size="small"
      color={VERDICT_COLOR[v]}
      variant={v === "beat" || v === "miss" ? "filled" : "outlined"}
      label={`${SURPRISE_TEXT[v]}${pct != null && (v === "beat" || v === "miss") ? ` ${signedPct(pct, 0)}` : ""}`}
    />
  );
}

function bigMoney(x: number | null): string {
  if (x == null) return "—";
  const a = Math.abs(x);
  return a >= 1e9 ? `$${(x / 1e9).toFixed(1)}B` : a >= 1e6 ? `$${(x / 1e6).toFixed(0)}M` : money(x);
}

function Earnings({ d }: { d: OvernightPayload }) {
  const rows: EarningsRow[] = d.earnings;
  return (
    <Card>
      <CardContent>
        <SectionTitle
          label="Earnings"
          note={
            <>
              Big companies often report results right after the 4 PM close or before the 9:30 bell,
              and the stock reacts overnight. What matters is the surprise: did profit (
              <Term k="eps">EPS</Term>) and sales <Term k="beatMiss">beat or miss</Term> what
              analysts expected?
            </>
          }
        >
          Earnings while the market was shut
        </SectionTitle>
        {d.earningsSource === "no-key" ? (
          <Alert severity="info" variant="outlined">
            Add a free Finnhub key (FINNHUB_API_KEY in .env.local) to see who reported and whether
            they beat expectations.
          </Alert>
        ) : d.earningsSource === "error" && rows.length === 0 ? (
          <Alert severity="info" variant="outlined">
            Couldn&apos;t reach Finnhub&apos;s earnings calendar just now. It tries again on the
            next refresh.
          </Alert>
        ) : rows.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            No S&amp;P 500 company reported after {dayName(d.refDay.date)}&apos;s close or before{" "}
            {dayName(d.nextDay.date)}&apos;s open
            {d.earningsOther ? ` (${d.earningsOther} smaller companies did)` : ""}.
          </Typography>
        ) : (
          <>
            <Box sx={{ overflowX: "auto" }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Company</TableCell>
                    <TableCell>When</TableCell>
                    <TableCell>Profit per share</TableCell>
                    <TableCell>Sales</TableCell>
                    <TableCell align="right">Stock since close</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {rows.map((e) => (
                    <TableRow key={e.symbol} hover>
                      <TableCell>
                        <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                          <StockCell symbol={e.symbol} name={e.name} />
                          {e.mine && <Chip size="small" variant="outlined" label="Yours" />}
                        </Stack>
                      </TableCell>
                      <TableCell>
                        {e.hour === "amc" ? "After the close" : "Before the bell"}
                      </TableCell>
                      <TableCell>
                        <Stack spacing={0.25}>
                          <Box>
                            <Verdict v={e.eps.verdict} pct={e.eps.pct} />
                          </Box>
                          <Typography variant="caption" color="text.secondary">
                            {e.epsActual != null ? `$${e.epsActual.toFixed(2)}` : "—"} vs{" "}
                            {e.epsEstimate != null ? `$${e.epsEstimate.toFixed(2)}` : "—"} expected
                          </Typography>
                        </Stack>
                      </TableCell>
                      <TableCell>
                        <Stack spacing={0.25}>
                          <Box>
                            <Verdict v={e.revenue.verdict} pct={e.revenue.pct} />
                          </Box>
                          <Typography variant="caption" color="text.secondary">
                            {bigMoney(e.revenueActual)} vs {bigMoney(e.revenueEstimate)} expected
                          </Typography>
                        </Stack>
                      </TableCell>
                      <TableCell align="right">
                        <Stack
                          direction="row"
                          spacing={0.75}
                          sx={{ justifyContent: "flex-end", alignItems: "center" }}
                        >
                          {e.thin && e.change != null && <ThinTag />}
                          <Change x={e.change} thin={e.thin} />
                        </Stack>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Box>
            {d.earningsOther > 0 && (
              <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: "block" }}>
                Plus {d.earningsOther} smaller companies outside the S&amp;P 500 and your lists.
              </Typography>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------- world

function World({ d }: { d: OvernightPayload }) {
  const regions = ["Asia", "Europe"] as const;
  return (
    <Box>
      <SectionTitle
        label="World"
        note={
          <>
            Asia trades while New York sleeps, then Europe. Each is shown through a US-listed{" "}
            <Term k="countryFund">country fund</Term>, which starts trading at 4 AM and so reflects
            how that market did. Before 4 AM these show yesterday&apos;s close.
          </>
        }
      >
        Markets around the world
      </SectionTitle>
      <Box
        sx={{
          display: "grid",
          gap: 3,
          gridTemplateColumns: { xs: "1fr", lg: "repeat(2, minmax(0, 1fr)) minmax(0, 0.8fr)" },
        }}
      >
        {regions.map((region) => (
          <Card key={region}>
            <CardContent>
              <Typography variant="h3" gutterBottom>
                {region}
              </Typography>
              <Stack spacing={1.25}>
                {d.world
                  .filter((w) => w.market.region === region)
                  .map((w) => (
                    <Stack
                      key={w.market.symbol}
                      direction="row"
                      sx={{ alignItems: "center", gap: 1 }}
                    >
                      <Tooltip
                        title={`${w.market.what} ${w.market.exchange} trades ${w.hoursNy} New York time.`}
                      >
                        <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            {w.market.country}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {w.market.symbol} · {w.hoursNy}
                          </Typography>
                        </Box>
                      </Tooltip>
                      {w.openNow && (
                        <Chip
                          size="small"
                          color="success"
                          variant="outlined"
                          label="Trading now"
                          sx={{ height: 20, fontSize: 11 }}
                        />
                      )}
                      <Box sx={{ width: 70, textAlign: "right" }}>
                        <Change x={w.quote?.change ?? null} thin={w.quote?.thin} />
                      </Box>
                    </Stack>
                  ))}
              </Stack>
            </CardContent>
          </Card>
        ))}
        <CryptoCard rows={d.crypto} />
      </Box>
    </Box>
  );
}

function CryptoCard({ rows }: { rows: CryptoRow[] }) {
  return (
    <Card>
      <CardContent>
        <Typography variant="h3" gutterBottom>
          Crypto, 24/7
        </Typography>
        <Typography variant="caption" color="text.secondary" component="p" sx={{ mb: 1.5 }}>
          <Term k="bitcoin">Bitcoin</Term> never stops trading, so it&apos;s often the first thing
          to react to big news overnight. It&apos;s a rough mood check, not a forecast.
        </Typography>
        <Stack spacing={1.5}>
          {rows.map((c) => (
            <Box key={c.pair}>
              <Stack direction="row" sx={{ alignItems: "baseline", gap: 1 }}>
                <Typography variant="body2" sx={{ fontWeight: 600, flexGrow: 1 }}>
                  {c.name}
                </Typography>
                <Typography variant="body2" sx={{ fontVariantNumeric: "tabular-nums" }}>
                  {c.price != null ? money(c.price, c.price > 1000 ? 0 : 2) : "—"}
                </Typography>
                <Box sx={{ width: 64, textAlign: "right" }}>
                  <Change x={c.change} />
                </Box>
              </Stack>
              <Typography variant="caption" color="text.secondary">
                since the US close
                {c.change24h != null ? ` · ${signedPct(c.change24h)} in 24 hours` : ""}
              </Typography>
              {c.points.length > 1 && (
                <Box sx={{ mt: 0.5 }}>
                  <Sparkline
                    width={220}
                    height={28}
                    label={`${c.name} since the US close`}
                    series={[{ values: c.points, color: strokeFor(c.change) }]}
                  />
                </Box>
              )}
            </Box>
          ))}
        </Stack>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------- the board

/** The Overnight page's live part: refreshes every minute (every 5 overnight). */
export function OvernightBoard({ initial }: { initial?: OvernightPayload | null }) {
  const [data, setData] = useState<OvernightPayload | null>(initial ?? null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = async () => {
      try {
        const res = await fetch("/api/overnight", { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const body = (await res.json()) as OvernightPayload;
        if (stop) return;
        setData(body);
        setFailed(false);
        timer = setTimeout(load, body.stage === "overnight" ? 5 * 60_000 : 60_000);
      } catch {
        if (stop) return;
        setFailed(true);
        timer = setTimeout(load, 60_000);
      }
    };
    void load();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, []);

  if (!data)
    return (
      <Stack spacing={3}>
        {failed && (
          <Alert severity="warning">
            Couldn&apos;t load the overnight numbers. Trying again in a minute.
          </Alert>
        )}
        <Typography variant="h2" data-jump-label="Summary">
          The night in a nutshell
        </Typography>
        <Skeleton variant="rounded" height={220} />
        <Typography variant="h2" data-jump-label="US">
          US stocks before the bell
        </Typography>
        <Skeleton variant="rounded" height={140} />
        <Typography variant="h2" data-jump-label="Your stocks">
          Your stocks
        </Typography>
        <Skeleton variant="rounded" height={240} />
        <Typography variant="h2" data-jump-label="Movers">
          Movers
        </Typography>
        <Typography variant="h2" data-jump-label="Earnings">
          Earnings
        </Typography>
        <Typography variant="h2" data-jump-label="World">
          World
        </Typography>
      </Stack>
    );

  if (data.noKeys)
    return (
      <Alert severity="info" variant="outlined">
        The Overnight page needs free Alpaca keys (ALPACA_API_KEY_ID and ALPACA_API_SECRET_KEY in
        .env.local). Run <code>npm run setup</code> to add them.
      </Alert>
    );

  return (
    <Stack spacing={3}>
      {failed && (
        <Alert severity="warning" variant="outlined">
          Couldn&apos;t refresh just now; showing the last numbers.
        </Alert>
      )}
      {data.problems.length > 0 && (
        <Alert severity="info" variant="outlined">
          Some parts didn&apos;t load ({data.problems.join("; ")}). The rest are fine; it tries
          again in a minute.
        </Alert>
      )}
      <BigPicture d={data} />
      <UsPreview d={data} />
      <MineTable d={data} />
      <Movers d={data} />
      <Earnings d={data} />
      <World d={data} />
      <Typography variant="caption" color="text.secondary" sx={{ maxWidth: "90ch" }}>
        Changes are measured from {dayName(data.refDay.date)}&apos;s close. Out-of-hours prices come
        from Alpaca&apos;s free data: candles from every US exchange up to {clock(data.delayedTo)}{" "}
        (the free plan runs 15 minutes behind), plus live trades from one exchange (IEX) for the
        last few minutes. Earnings from Finnhub, headlines from Alpaca. Updated {clock(data.asOf)}{" "}
        New York time. This page explains what happened; it isn&apos;t advice.
      </Typography>
    </Stack>
  );
}

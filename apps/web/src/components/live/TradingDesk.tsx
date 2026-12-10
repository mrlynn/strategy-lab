"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Divider from "@mui/material/Divider";
import FormControlLabel from "@mui/material/FormControlLabel";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import LinearProgress from "@mui/material/LinearProgress";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import CloseIcon from "@mui/icons-material/CloseRounded";
import LinkIcon from "@mui/icons-material/LinkRounded";
import LinkOffIcon from "@mui/icons-material/LinkOffRounded";
import ViewAgendaIcon from "@mui/icons-material/ViewAgendaOutlined";
import GridViewIcon from "@mui/icons-material/GridViewOutlined";
import CropSquareIcon from "@mui/icons-material/CropSquareRounded";
import {
  dayPnl,
  lossLimitState,
  positionSize,
  type DayTrade,
  type DeskSettings,
  type LiveQuote,
  type Timeframe,
} from "@strategy-lab/shared";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { addTradeAction, removeTradeAction, saveDeskSettings } from "@/app/desk/actions";
import { IntradayChart } from "@/components/chart/IntradayChart";
import { Term } from "@/components/Term";
import { StockSearch } from "@/components/research/StockSearch";
import { useLiveQuotes } from "./liveBus";
import { money, signedPct } from "@/lib/format";

const priceOf = (q: LiveQuote | undefined) => q?.ext?.price ?? q?.price ?? null;
const tone = (x: number | null | undefined) =>
  x == null ? undefined : x > 0 ? "success.main" : x < 0 ? "error.main" : undefined;

interface HoldingLite {
  symbol: string;
  shares: number;
}

/**
 * The day-trading desk: up to four minute charts (linked ones follow the
 * ticker you pick), a live watchlist, a position-size calculator, and today's
 * P&L against a daily loss limit.
 */
export function TradingDesk({
  initial,
  focusSymbol,
  trades,
  holdings,
  sessionDay,
}: {
  initial: DeskSettings;
  /** Opened from the scanner or a link: linked charts start on this ticker. */
  focusSymbol: string | null;
  trades: DayTrade[];
  holdings: HoldingLite[];
  sessionDay: string;
}) {
  const [desk, setDesk] = useState<DeskSettings>(() =>
    focusSymbol
      ? {
          ...initial,
          charts: initial.charts.map((c) => (c.linked ? { ...c, symbol: focusSymbol } : c)),
        }
      : initial,
  );
  const linkedSymbol = desk.charts.find((c) => c.linked)?.symbol ?? desk.charts[0]?.symbol ?? "SPY";

  // Save changes quietly, a moment after the last one.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => void saveDeskSettings(desk), 600);
    return () => clearTimeout(t);
  }, [desk]);

  const update = (patch: Partial<DeskSettings>) => setDesk((d) => ({ ...d, ...patch }));
  const pick = (symbol: string) =>
    setDesk((d) => ({
      ...d,
      charts: d.charts.map((c) => (c.linked ? { ...c, symbol } : c)),
    }));
  const setChart = (i: number, patch: Partial<DeskSettings["charts"][number]>) =>
    setDesk((d) => ({
      ...d,
      charts: d.charts.map((c, k) => (k === i ? { ...c, ...patch } : c)),
    }));

  const visible = desk.charts.slice(0, desk.layout);
  const liveSymbols = useMemo(
    () => [
      ...new Set([
        ...desk.watch,
        ...visible.map((c) => c.symbol),
        ...trades.map((t) => t.symbol),
        ...(desk.lossLimitIncludesHoldings ? holdings.map((h) => h.symbol) : []),
      ]),
    ],
    [desk.watch, visible, trades, holdings, desk.lossLimitIncludesHoldings],
  );
  const { quotes, status } = useLiveQuotes(liveSymbols);

  return (
    <Stack spacing={2}>
      <Stack direction="row" sx={{ gap: 1.5, alignItems: "center", flexWrap: "wrap" }}>
        <StockSearch
          width={300}
          placeholder="Show a stock on the linked charts"
          onPick={(s) => {
            pick(s);
            if (!desk.watch.includes(s)) update({ watch: [...desk.watch, s].slice(0, 25) });
          }}
        />
        <ToggleButtonGroup
          size="small"
          exclusive
          value={desk.layout}
          onChange={(_, v: 1 | 2 | 4 | null) => v && update({ layout: v })}
          aria-label="How many charts"
        >
          <Tooltip title="One big chart">
            <ToggleButton value={1}>
              <CropSquareIcon fontSize="small" />
            </ToggleButton>
          </Tooltip>
          <Tooltip title="Two charts">
            <ToggleButton value={2}>
              <ViewAgendaIcon fontSize="small" />
            </ToggleButton>
          </Tooltip>
          <Tooltip title="Four charts">
            <ToggleButton value={4}>
              <GridViewIcon fontSize="small" />
            </ToggleButton>
          </Tooltip>
        </ToggleButtonGroup>
        <Typography variant="body2" color="text.secondary">
          <LinkIcon fontSize="inherit" sx={{ verticalAlign: "middle" }} />{" "}
          <Term k="linkedCharts">Linked charts</Term> show <b>{linkedSymbol}</b>
        </Typography>
        <Box sx={{ flexGrow: 1 }} />
        {status && (
          <Chip
            size="small"
            color={status.mode === "live" ? "success" : "default"}
            variant={status.mode === "live" ? "filled" : "outlined"}
            label={
              status.mode === "live"
                ? "Live prices"
                : status.phase === "closed"
                  ? "Market closed"
                  : status.mode === "polling"
                    ? `Prices every ${status.pollSeconds ?? 15}s`
                    : "Closing prices"
            }
          />
        )}
      </Stack>

      <Box
        sx={{
          display: "grid",
          gap: 2,
          gridTemplateColumns: { xs: "1fr", lg: "minmax(0, 1fr) 360px" },
          alignItems: "start",
        }}
      >
        <Box
          sx={{
            display: "grid",
            gap: 2,
            gridTemplateColumns: {
              xs: "1fr",
              md: desk.layout === 4 ? "1fr 1fr" : "1fr",
            },
          }}
        >
          {visible.map((c, i) => (
            <Card key={i} variant="outlined">
              <CardContent sx={{ p: 1.5, "&:last-child": { pb: 1.5 } }}>
                <Stack direction="row" sx={{ gap: 1, alignItems: "center", mb: 1 }}>
                  <Tooltip
                    title={
                      c.linked
                        ? "Linked: follows the stock you pick. Click to unlink."
                        : "Not linked: keeps its own stock. Click to link."
                    }
                  >
                    <IconButton
                      size="small"
                      color={c.linked ? "primary" : "default"}
                      onClick={() =>
                        setChart(
                          i,
                          c.linked ? { linked: false } : { linked: true, symbol: linkedSymbol },
                        )
                      }
                      aria-label={c.linked ? "Unlink chart" : "Link chart"}
                    >
                      {c.linked ? <LinkIcon fontSize="small" /> : <LinkOffIcon fontSize="small" />}
                    </IconButton>
                  </Tooltip>
                  {c.linked ? (
                    <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                      {c.symbol}
                    </Typography>
                  ) : (
                    <SymbolBox value={c.symbol} onChange={(s) => setChart(i, { symbol: s })} />
                  )}
                  <QuoteBit q={quotes[c.symbol]} />
                </Stack>
                <IntradayChart
                  key={`${c.symbol}`}
                  symbol={c.symbol}
                  timeframe={c.timeframe}
                  onTimeframeChange={(tf: Timeframe) => setChart(i, { timeframe: tf })}
                  compact
                  height={desk.layout === 1 ? 560 : desk.layout === 2 ? 360 : 300}
                />
              </CardContent>
            </Card>
          ))}
        </Box>

        <Stack spacing={2}>
          <Watchlist
            watch={desk.watch}
            quotes={quotes}
            active={linkedSymbol}
            onPick={pick}
            onChange={(watch) => update({ watch })}
          />
          <PositionSizer
            desk={desk}
            update={update}
            livePrice={priceOf(quotes[linkedSymbol])}
            symbol={linkedSymbol}
          />
          <LossLimit
            desk={desk}
            update={update}
            trades={trades}
            holdings={holdings}
            quotes={quotes}
            linkedSymbol={linkedSymbol}
            sessionDay={sessionDay}
          />
          <AlertPrefs desk={desk} update={update} />
        </Stack>
      </Box>
    </Stack>
  );
}

function SymbolBox({ value, onChange }: { value: string; onChange: (s: string) => void }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const commit = () => {
    const s = text.trim().toUpperCase();
    if (/^[A-Z][A-Z0-9.-]{0,9}$/.test(s)) onChange(s);
    else setText(value);
  };
  return (
    <TextField
      size="small"
      value={text}
      onChange={(e) => setText(e.target.value.toUpperCase())}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && commit()}
      slotProps={{ htmlInput: { "aria-label": "Ticker", style: { fontWeight: 700, width: 70 } } }}
      sx={{ "& .MuiInputBase-input": { py: 0.5 } }}
    />
  );
}

function QuoteBit({ q }: { q: LiveQuote | undefined }) {
  const p = priceOf(q);
  if (p == null) return null;
  return (
    <Typography variant="body2" sx={{ fontVariantNumeric: "tabular-nums" }}>
      {money(p)}{" "}
      <Box component="span" sx={{ color: tone(q?.changePct), fontWeight: 600 }}>
        {signedPct(q?.changePct, 2)}
      </Box>
      {q?.ext && (
        <Box component="span" sx={{ color: "text.secondary", ml: 0.5, fontSize: 11 }}>
          {q.ext.kind === "pre" ? "PRE" : "AH"}
        </Box>
      )}
    </Typography>
  );
}

function Watchlist({
  watch,
  quotes,
  active,
  onPick,
  onChange,
}: {
  watch: string[];
  quotes: Record<string, LiveQuote>;
  active: string;
  onPick: (s: string) => void;
  onChange: (w: string[]) => void;
}) {
  return (
    <Card variant="outlined">
      <CardContent sx={{ p: 1.5, "&:last-child": { pb: 1 } }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.5 }}>
          Watchlist
        </Typography>
        <Typography variant="caption" color="text.secondary">
          Click a stock to show it on the linked charts.
        </Typography>
        <Table size="small" sx={{ mt: 0.5 }}>
          <TableBody>
            {watch.map((s) => {
              const q = quotes[s];
              return (
                <TableRow
                  key={s}
                  hover
                  selected={s === active}
                  onClick={() => onPick(s)}
                  sx={{ cursor: "pointer", "& td": { py: 0.5 } }}
                >
                  <TableCell sx={{ fontWeight: 700 }}>{s}</TableCell>
                  <TableCell align="right" sx={{ fontVariantNumeric: "tabular-nums" }}>
                    {money(priceOf(q))}
                  </TableCell>
                  <TableCell
                    align="right"
                    sx={{
                      color: tone(q?.changePct),
                      fontVariantNumeric: "tabular-nums",
                      fontWeight: 600,
                    }}
                  >
                    {signedPct(q?.changePct, 2)}
                  </TableCell>
                  <TableCell padding="none" sx={{ width: 28 }}>
                    <IconButton
                      size="small"
                      aria-label={`Remove ${s}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onChange(watch.filter((x) => x !== s));
                      }}
                    >
                      <CloseIcon sx={{ fontSize: 14 }} />
                    </IconButton>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function NumberField({
  label,
  value,
  onChange,
  start,
  end,
  step = 1,
  width = 140,
  help,
}: {
  label: React.ReactNode;
  value: number | string;
  onChange: (v: string) => void;
  start?: string;
  end?: string;
  step?: number;
  width?: number | string;
  help?: React.ReactNode;
}) {
  return (
    <TextField
      size="small"
      type="number"
      label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      helperText={help}
      slotProps={{
        input: {
          ...(start
            ? { startAdornment: <InputAdornment position="start">{start}</InputAdornment> }
            : {}),
          ...(end ? { endAdornment: <InputAdornment position="end">{end}</InputAdornment> } : {}),
        },
        htmlInput: { step, min: 0 },
      }}
      sx={{ width }}
    />
  );
}

function PositionSizer({
  desk,
  update,
  livePrice,
  symbol,
}: {
  desk: DeskSettings;
  update: (p: Partial<DeskSettings>) => void;
  livePrice: number | null;
  symbol: string;
}) {
  const [entry, setEntry] = useState("");
  const [stop, setStop] = useState("");
  // Start from the live price of the linked stock, with a stop 2% under it.
  const seeded = useRef("");
  useEffect(() => {
    if (livePrice && seeded.current !== symbol) {
      seeded.current = symbol;
      setEntry(livePrice.toFixed(2));
      setStop((livePrice * 0.98).toFixed(2));
    }
  }, [livePrice, symbol]);
  const r = positionSize({
    account: desk.account,
    riskPct: desk.riskPct,
    entry: Number(entry),
    stop: Number(stop),
    maxPositionPct: desk.maxPositionPct,
  });
  return (
    <Card variant="outlined">
      <CardContent sx={{ p: 1.5, "&:last-child": { pb: 1.5 } }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
          <Term k="positionSize">How many shares?</Term>
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1.5 }}>
          Pick where you&apos;d admit you&apos;re wrong (the stop). The size follows from how much
          you&apos;re willing to lose.
        </Typography>
        <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }}>
          <NumberField
            label="Account"
            start="$"
            value={desk.account}
            step={500}
            width={150}
            onChange={(v) => update({ account: Math.max(0, Number(v) || 0) })}
          />
          <NumberField
            label={<Term k="riskPerTrade">Risk per trade</Term>}
            end="%"
            value={Math.round(desk.riskPct * 1000) / 10}
            step={0.25}
            width={150}
            onChange={(v) =>
              update({ riskPct: Math.min(0.2, Math.max(0.001, Number(v) / 100 || 0.01)) })
            }
          />
          <NumberField
            label={`Entry (${symbol})`}
            start="$"
            value={entry}
            step={0.01}
            onChange={setEntry}
            width={150}
          />
          <NumberField
            label={<Term k="stopLoss">Stop</Term>}
            start="$"
            value={stop}
            step={0.01}
            onChange={setStop}
            width={150}
          />
        </Stack>
        {livePrice != null && (
          <Button
            size="small"
            sx={{ mt: 0.5, px: 0 }}
            onClick={() => {
              setEntry(livePrice.toFixed(2));
              setStop((livePrice * 0.98).toFixed(2));
            }}
          >
            Use live price {money(livePrice)}
          </Button>
        )}
        <Divider sx={{ my: 1.5 }} />
        {"error" in r ? (
          <Typography variant="body2" color="text.secondary">
            {r.error}
          </Typography>
        ) : (
          <Stack spacing={0.75}>
            <Typography variant="h5" sx={{ fontWeight: 700 }}>
              {r.side === "long" ? "Buy" : "Sell short"} {r.shares.toLocaleString("en-US")} shares
            </Typography>
            <Typography variant="body2">
              Costs {money(r.positionValue, 0)} ({Math.round(r.positionPct * 100)}% of the account).
              If the stop is hit you lose about <b>{money(r.riskDollars)}</b>.
            </Typography>
            {r.limitedBy !== "risk" && (
              <Typography variant="caption" color="warning.main">
                {r.limitedBy === "cap"
                  ? `Capped at ${Math.round(desk.maxPositionPct * 100)}% of the account in one stock: the stop is so close that the risk rule alone would buy too much.`
                  : "Capped by the cash in the account."}
              </Typography>
            )}
            <Typography variant="caption" color="text.secondary">
              <Term k="rMultiple">Targets</Term>:{" "}
              {r.targets.map((t) => `${t.r}R ${money(t.price)} (+${money(t.gain, 0)})`).join(" · ")}
            </Typography>
          </Stack>
        )}
      </CardContent>
    </Card>
  );
}

function LossLimit({
  desk,
  update,
  trades,
  holdings,
  quotes,
  linkedSymbol,
  sessionDay,
}: {
  desk: DeskSettings;
  update: (p: Partial<DeskSettings>) => void;
  trades: DayTrade[];
  holdings: HoldingLite[];
  quotes: Record<string, LiveQuote>;
  linkedSymbol: string;
  sessionDay: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [symbol, setSymbol] = useState(linkedSymbol);
  const [shares, setShares] = useState("");
  const [price, setPrice] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setSymbol(linkedSymbol), [linkedSymbol]);

  const prices = Object.fromEntries(Object.entries(quotes).map(([s, q]) => [s, priceOf(q)]));
  const pnl = dayPnl(trades, prices);
  let holdingsPnl = 0;
  if (desk.lossLimitIncludesHoldings)
    for (const h of holdings) {
      const q = quotes[h.symbol];
      if (q?.day === sessionDay && q.change != null) holdingsPnl += h.shares * q.change;
    }
  const total = pnl.total + holdingsPnl;
  const st = lossLimitState(total, desk.lossLimit);

  const add = () =>
    start(async () => {
      const r = await addTradeAction({
        symbol,
        side,
        shares: Number(shares),
        price: Number(price || prices[symbol.toUpperCase()] || 0),
      });
      if (!r.ok) setError(r.error);
      else {
        setError(null);
        setShares("");
        setPrice("");
        router.refresh();
      }
    });

  return (
    <Card
      variant="outlined"
      sx={st.level === "hit" ? { borderColor: "error.main", borderWidth: 2 } : undefined}
    >
      <CardContent sx={{ p: 1.5, "&:last-child": { pb: 1.5 } }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
          Today&apos;s result and <Term k="dailyLossLimit">loss limit</Term>
        </Typography>
        <Stack direction="row" sx={{ alignItems: "baseline", gap: 1, mt: 0.5 }}>
          <Typography variant="h4" sx={{ fontWeight: 700, color: tone(total) }}>
            {total >= 0 ? "+" : ""}
            {money(total)}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {money(pnl.realized)} closed · {money(pnl.unrealized)} open
            {desk.lossLimitIncludesHoldings ? ` · ${money(holdingsPnl)} what you own` : ""}
          </Typography>
        </Stack>
        {desk.lossLimit > 0 && (
          <Box sx={{ mt: 1 }}>
            <LinearProgress
              variant="determinate"
              value={Math.min(100, st.used * 100)}
              color={st.level === "hit" ? "error" : st.level === "warn" ? "warning" : "success"}
              sx={{ height: 8, borderRadius: 4 }}
            />
            <Typography variant="caption" color="text.secondary">
              {st.level === "hit"
                ? "Limit reached. Stop for today: tomorrow is a new day."
                : `${money(st.left)} left before your ${money(desk.lossLimit, 0)} limit.`}
            </Typography>
          </Box>
        )}
        {st.level === "hit" && (
          <Alert severity="error" sx={{ mt: 1 }}>
            You&apos;ve lost what you said you&apos;d stop at. Pros walk away here; chasing the
            money back is how one bad day becomes a terrible week.
          </Alert>
        )}
        <Stack direction="row" sx={{ gap: 1, mt: 1.5, flexWrap: "wrap", alignItems: "center" }}>
          <NumberField
            label="Daily loss limit"
            start="$"
            value={desk.lossLimit}
            step={50}
            width={150}
            onChange={(v) => update({ lossLimit: Math.max(0, Number(v) || 0) })}
          />
          <FormControlLabel
            control={
              <Switch
                size="small"
                checked={desk.lossLimitIncludesHoldings}
                onChange={(e) => update({ lossLimitIncludesHoldings: e.target.checked })}
              />
            }
            label={<Typography variant="caption">Count what I own too</Typography>}
          />
        </Stack>

        <Divider sx={{ my: 1.5 }} />
        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
          Trades I made today
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1 }}>
          Type in trades from your broker; the app never places orders. They count toward the limit
          with live prices.
        </Typography>
        <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap", alignItems: "center" }}>
          <ToggleButtonGroup
            size="small"
            exclusive
            value={side}
            onChange={(_, v: "buy" | "sell" | null) => v && setSide(v)}
          >
            <ToggleButton value="buy">Bought</ToggleButton>
            <ToggleButton value="sell">Sold</ToggleButton>
          </ToggleButtonGroup>
          <TextField
            size="small"
            label="Ticker"
            value={symbol}
            onChange={(e) => setSymbol(e.target.value.toUpperCase())}
            sx={{ width: 90 }}
          />
          <NumberField label="Shares" value={shares} onChange={setShares} width={90} />
          <NumberField
            label="Price"
            start="$"
            value={price}
            step={0.01}
            onChange={setPrice}
            width={120}
            help={!price && prices[symbol] ? `blank = ${money(prices[symbol])}` : undefined}
          />
          <Button
            variant="contained"
            size="small"
            disabled={pending || !(Number(shares) > 0)}
            onClick={add}
          >
            Add
          </Button>
        </Stack>
        {error && (
          <Alert severity="error" sx={{ mt: 1 }} onClose={() => setError(null)}>
            {error}
          </Alert>
        )}
        {trades.length > 0 && (
          <Table size="small" sx={{ mt: 1 }}>
            <TableBody>
              {trades.map((t) => (
                <TableRow key={t.id} sx={{ "& td": { py: 0.25 } }}>
                  <TableCell sx={{ whiteSpace: "nowrap" }}>
                    {new Date(t.time).toLocaleTimeString("en-US", {
                      timeZone: "America/New_York",
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </TableCell>
                  <TableCell>
                    {t.side === "buy" ? "Bought" : "Sold"} {t.shares} {t.symbol}
                  </TableCell>
                  <TableCell align="right">{money(t.price)}</TableCell>
                  <TableCell padding="none" sx={{ width: 28 }}>
                    <IconButton
                      size="small"
                      aria-label="Delete trade"
                      onClick={() =>
                        start(async () => {
                          await removeTradeAction(t.id);
                          router.refresh();
                        })
                      }
                    >
                      <CloseIcon sx={{ fontSize: 14 }} />
                    </IconButton>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {pnl.roundTrips > 0 && (
          <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>
            {pnl.roundTrips}{" "}
            <Term k="patternDayTrader">day trade{pnl.roundTrips === 1 ? "" : "s"}</Term> today.
            Under $25,000 in a margin account, brokers allow 3 in any 5 business days.
          </Typography>
        )}
      </CardContent>
    </Card>
  );
}

function AlertPrefs({
  desk,
  update,
}: {
  desk: DeskSettings;
  update: (p: Partial<DeskSettings>) => void;
}) {
  // "unsupported" until the browser says otherwise, so the server and browser render alike.
  const [perm, setPerm] = useState<string>("unsupported");
  useEffect(() => {
    if (typeof Notification !== "undefined") setPerm(Notification.permission);
  }, []);
  return (
    <Card variant="outlined">
      <CardContent sx={{ p: 1.5, "&:last-child": { pb: 1 } }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
          <Term k="liveAlert">Live alerts</Term>
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
          Add them from any stock&apos;s page or the Scanner. They pop up on every page of the app.
        </Typography>
        <Stack>
          <FormControlLabel
            control={
              <Switch
                size="small"
                checked={desk.sound}
                onChange={(e) => update({ sound: e.target.checked })}
              />
            }
            label={<Typography variant="body2">Play a sound</Typography>}
          />
          <FormControlLabel
            control={
              <Switch
                size="small"
                checked={desk.notify}
                onChange={(e) => update({ notify: e.target.checked })}
              />
            }
            label={
              <Typography variant="body2">
                System notifications when the app is in the background
              </Typography>
            }
          />
          <FormControlLabel
            control={
              <Switch
                size="small"
                checked={desk.ruleHeadsUps}
                onChange={(e) => update({ ruleHeadsUps: e.target.checked })}
              />
            }
            label={
              <Typography variant="body2">
                Mid-day heads-ups when a rule I follow would trigger at today&apos;s price
              </Typography>
            }
          />
        </Stack>
        {desk.notify && perm !== "granted" && perm !== "unsupported" && (
          <Button
            size="small"
            variant="outlined"
            sx={{ mt: 0.5 }}
            disabled={perm === "denied"}
            onClick={() => void Notification.requestPermission().then(setPerm)}
          >
            {perm === "denied"
              ? "Notifications are blocked in this browser"
              : "Allow notifications"}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

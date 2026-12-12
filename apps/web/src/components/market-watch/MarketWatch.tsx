"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import FormControlLabel from "@mui/material/FormControlLabel";
import IconButton from "@mui/material/IconButton";
import LinearProgress from "@mui/material/LinearProgress";
import Paper from "@mui/material/Paper";
import Popover from "@mui/material/Popover";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import AddAlert from "@mui/icons-material/AddAlertOutlined";
import Close from "@mui/icons-material/Close";
import Fullscreen from "@mui/icons-material/Fullscreen";
import FullscreenExit from "@mui/icons-material/FullscreenExit";
import InfoOutlined from "@mui/icons-material/InfoOutlined";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Fact, LiveQuote } from "@strategy-lab/shared";
import { FREE_FEED_NOTE } from "@strategy-lab/shared";
import { IntradayChart } from "../chart/IntradayChart";
import { AlertForm } from "../live/AlertForm";
import { useLiveQuotes } from "../live/liveBus";
import { StockSearch } from "../research/StockSearch";
import { LinkButton } from "../links";
import { DaySpark } from "../ticker/TickerParts";
import { AnswerText } from "../assistant/AnswerText";
import { CopyButton } from "../assistant/ChatActions";
import { openGlobalAssistant } from "../assistant/GlobalAssistant";
import { quickLookClick } from "../quicklook/QuickLook";
import { Term } from "../Term";
import { money, signedPct } from "@/lib/format";
import {
  WATCH_STORAGE,
  INDEX_FUNDS,
  SECTOR_FUNDS,
  breadth,
  opportunityRows,
  stableSymbols,
  watchPreferences,
  watchSignature,
  type MarketWatchData,
  type WatchPreferences,
  type WatchFilter,
  scanIsStale,
  retainReadings,
} from "@/lib/market-watch-model";

const tone = (n: number | null | undefined) =>
  n == null || n === 0 ? "text.secondary" : n > 0 ? "success.main" : "error.main";
const percent = (n: number | null | undefined) => (n == null ? "—" : signedPct(n));
const clock = (n: number | string | null | undefined) =>
  n == null
    ? "Not received"
    : new Date(n).toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        second: "2-digit",
        timeZone: "America/New_York",
      }) + " ET";
const phaseName = {
  pre: "Pre-market",
  open: "Market open",
  after: "After hours",
  closed: "Market closed",
};
const shortTime = (time: number) =>
  new Date(time).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/New_York",
  }) + " ET";
function Panel({
  title,
  note,
  actions,
  children,
  showNote = false,
}: {
  showNote?: boolean;
  title: string;
  note?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Paper data-watch-panel variant="outlined" sx={{ p: 2, minWidth: 0, borderRadius: 2 }}>
      <Stack
        direction="row"
        sx={{ alignItems: "center", justifyContent: "space-between", gap: 1, mb: 1 }}
      >
        <Stack direction="row" sx={{ alignItems: "center", gap: 0.5 }}>
          <Typography variant="h2" sx={{ fontSize: 17 }}>
            {title}
          </Typography>
          {note && !showNote && (
            <Tooltip title={note}>
              <IconButton size="small" aria-label={`About ${title}`}>
                <InfoOutlined sx={{ fontSize: 15, color: "text.secondary" }} />
              </IconButton>
            </Tooltip>
          )}
        </Stack>
        {actions}
      </Stack>
      {note && showNote && (
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1 }}>
          {note}
        </Typography>
      )}
      {children}
    </Paper>
  );
}
function Quote({
  symbol,
  label,
  quote,
  selected,
  onPick,
}: {
  symbol: string;
  label: string;
  quote?: LiveQuote;
  selected: boolean;
  onPick: () => void;
}) {
  const value = quote?.price;
  const change = quote?.changePct;
  return (
    <Tooltip
      describeChild
      title={
        quote?.ext
          ? `Extended hours: ${money(quote.ext.price)} (${percent(quote.ext.changePct)} since the regular close), ${clock(quote.ext.time)}. Price source: ${quote.source}.`
          : `Price source: ${quote?.source ?? "waiting for feed"}. Latest price timestamp: ${clock(quote?.time)}.`
      }
    >
      <Button
        onClick={onPick}
        aria-pressed={selected}
        sx={{
          display: "block",
          p: 1.5,
          textAlign: "left",
          color: "text.primary",
          border: 1,
          borderColor: selected ? "primary.main" : "divider",
          borderRadius: 2,
          minWidth: 0,
          bgcolor: "background.paper",
          whiteSpace: "normal",
        }}
      >
        <Stack direction="row" sx={{ justifyContent: "space-between", gap: 1 }}>
          <Typography variant="subtitle2">{symbol}</Typography>
          <Typography variant="body2" sx={{ color: tone(change), fontWeight: 600 }}>
            {percent(change)}
          </Typography>
        </Stack>
        <Typography variant="caption" color="text.secondary">
          {label}
        </Typography>
        <Stack
          direction="row"
          sx={{ alignItems: "center", justifyContent: "space-between", gap: 1, mt: 0.5 }}
        >
          <Typography sx={{ fontSize: 22, fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
            {value == null ? "—" : money(value)}
          </Typography>
          {quote && <DaySpark q={quote} width={68} height={25} />}
        </Stack>
        <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
          {quote
            ? `Session ${quote.day} · ${quote.time == null ? "Stored close" : "Updated " + shortTime(quote.time)}`
            : "Waiting for quote"}
        </Typography>
      </Button>
    </Tooltip>
  );
}

export function MarketWatch({ initialWatch }: { initialWatch: string[] }) {
  const [preferences, setPreferences] = useState(() => watchPreferences(null, initialWatch));
  const [restored, setRestored] = useState(false);
  const [data, setData] = useState<MarketWatchData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState<number | null>(null);
  const [ranking, setRanking] = useState<string[]>([]);
  const monitor = useRef<HTMLDivElement | null>(null);
  const [fullScreen, setFullScreen] = useState(false);
  const [activity, setActivity] = useState<"movers" | "watch">("movers");
  const [newsOnly, setNewsOnly] = useState(false);
  const [alertAnchor, setAlertAnchor] = useState<HTMLElement | null>(null);
  const [briefing, setBriefing] = useState<{
    answer: string;
    facts: Fact[];
    model: string;
    at: number;
    asOf: number;
    symbol: string;
    warning: string | null;
  } | null>(null);
  const [briefError, setBriefError] = useState("");
  const [briefBusy, setBriefBusy] = useState(false);
  const [notifications, setNotifications] = useState(false);
  const [notice, setNotice] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const briefLock = useRef(false);
  const briefAbort = useRef<AbortController | null>(null);
  const lastBrief = useRef(0);
  const lastSignature = useRef("");
  const previousAt = useRef<number | undefined>(undefined);
  const lastScanAt = useRef<number | undefined>(undefined);
  const lastFetch = useRef<MarketWatchData | null>(null);
  const prefs = useRef(preferences);
  prefs.current = preferences;
  const patch = (value: Partial<WatchPreferences>) =>
    setPreferences((old) => ({ ...old, ...value }));
  const pick = (symbol: string) => {
    patch({ symbol });
    setNewsOnly(false);
  };
  useEffect(() => {
    try {
      setPreferences(
        watchPreferences(JSON.parse(localStorage.getItem(WATCH_STORAGE) ?? "null"), initialWatch),
      );
    } catch {
      /* Default layout when storage is unavailable. */
    }
    setRestored(true);
  }, [initialWatch]);
  useEffect(() => {
    if (restored)
      try {
        localStorage.setItem(WATCH_STORAGE, JSON.stringify(preferences));
      } catch {
        /* The monitor still works without persistence. */
      }
  }, [preferences, restored]);
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 10000);
    return () => {
      clearInterval(timer);
      briefAbort.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!restored) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let request: AbortController | undefined;
    let inFlight = false;
    const load = async () => {
      if (document.hidden && !notifications) {
        timer = setTimeout(load, 30000);
        return;
      }
      inFlight = true;
      request = new AbortController();
      setLoading(true);
      try {
        const response = await fetch(`/api/market-watch?symbol=${preferences.symbol}`, {
          cache: "no-store",
          signal: AbortSignal.any([request.signal, AbortSignal.timeout(60000)]),
        });
        if (!response.ok) throw new Error(`Market Watch could not refresh (${response.status}).`);
        const next = retainReadings(lastFetch.current, (await response.json()) as MarketWatchData);
        if (stopped) return;
        const at = next.scan?.asOf;
        if (at !== lastScanAt.current) {
          previousAt.current = lastScanAt.current;
          lastScanAt.current = at;
        }
        const old = lastFetch.current;
        if (old && old.symbol === next.symbol && watchSignature(old) !== watchSignature(next)) {
          const message = `Market Watch changed: breadth, leading movers or a headline updated at ${clock(next.fetchedAt)}.`;
          setNotice(message);
          if (notifications && "Notification" in window && Notification.permission === "granted")
            new Notification("Market Watch changed", {
              body: message,
              tag: "strategy-lab-market-watch",
            });
        }
        lastFetch.current = next;
        setData(next);
        setError("");
        setRanking((oldRanking) =>
          stableSymbols(
            oldRanking,
            opportunityRows(next.scan?.rows ?? [], prefs.current.filter).map((r) => r.symbol),
          ),
        );
        timer = setTimeout(load, next.scan?.phase === "closed" ? 120000 : 30000);
      } catch (e) {
        if (!stopped) {
          setError(
            e instanceof Error ? e.message : "Market Watch could not refresh. Retrying shortly.",
          );
          timer = setTimeout(load, 30000);
        }
      } finally {
        inFlight = false;
        if (!stopped) setLoading(false);
      }
    };
    void load();
    const visible = () => {
      if (!document.hidden && !inFlight) {
        clearTimeout(timer);
        timer = setTimeout(load, 0);
      }
    };
    document.addEventListener("visibilitychange", visible);
    return () => {
      stopped = true;
      clearTimeout(timer);
      request?.abort();
      document.removeEventListener("visibilitychange", visible);
    };
  }, [preferences.symbol, restored, refreshKey, notifications]);

  const symbols = useMemo(
    () => [
      ...new Set([
        ...INDEX_FUNDS.map((s) => s.symbol),
        ...SECTOR_FUNDS.map((s) => s.symbol),
        ...preferences.watch,
        preferences.symbol,
        preferences.benchmark,
      ]),
    ],
    [preferences.watch, preferences.symbol, preferences.benchmark],
  );
  const { quotes, status } = useLiveQuotes(symbols);
  const rows = useMemo(() => data?.scan?.rows ?? [], [data?.scan?.rows]);
  const b = breadth(rows);
  const rowMap = useMemo(() => new Map(rows.map((row) => [row.symbol, row])), [rows]);
  const ranked = useMemo(
    () => opportunityRows(rows, preferences.filter),
    [rows, preferences.filter],
  );
  const visibleRows = [
    ...ranking.filter((symbol) => ranked.some((row) => row.symbol === symbol)),
    ...ranked.map((r) => r.symbol).filter((symbol) => !ranking.includes(symbol)),
  ].map((symbol) => rowMap.get(symbol)!);
  const scanStale = scanIsStale(data?.scan, now);
  const currentData = data?.symbol === preferences.symbol;
  const selected = rowMap.get(preferences.symbol);
  const selectedQuote = quotes[preferences.symbol];

  const explain = useCallback(async () => {
    if (briefLock.current) return;
    briefLock.current = true;
    setBriefBusy(true);
    setBriefError("");
    lastBrief.current = Date.now();
    const controller = new AbortController();
    briefAbort.current = controller;
    const symbol = prefs.current.symbol;
    if (lastFetch.current) lastSignature.current = watchSignature(lastFetch.current);
    try {
      const response = await fetch("/api/market-watch/briefing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbol, previousAt: previousAt.current }),
        signal: controller.signal,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not explain this reading.");
      setBriefing({ ...result, symbol });
    } catch (e) {
      if (!controller.signal.aborted)
        setBriefError(e instanceof Error ? e.message : "The local AI could not answer.");
    } finally {
      briefLock.current = false;
      if (!controller.signal.aborted) setBriefBusy(false);
    }
  }, []);
  useEffect(() => {
    if (
      document.hidden ||
      !preferences.autoBriefing ||
      !data?.scan?.rows.length ||
      scanStale ||
      data.scan.error
    )
      return;
    const signature = watchSignature(data);
    if (signature !== lastSignature.current && Date.now() - lastBrief.current >= 5 * 60000) {
      lastSignature.current = signature;
      void explain();
    }
  }, [data, preferences.autoBriefing, scanStale, explain]);

  useEffect(() => {
    const changed = () => setFullScreen(document.fullscreenElement === monitor.current);
    document.addEventListener("fullscreenchange", changed);
    return () => document.removeEventListener("fullscreenchange", changed);
  }, []);

  const overview = (
    <Stack spacing={2}>
      <Panel
        title="Market breadth"
        showNote
        note={`${b.total} of ${data?.scan?.universe ?? "—"} S&P 500 members covered · ${data?.scan?.day ?? "Waiting for scan"}`}
      >
        <Typography sx={{ fontSize: 26, fontWeight: 600 }}>
          <Box component="span" sx={{ color: "success.main" }}>
            {b.advancing} ↑
          </Box>{" "}
          /{" "}
          <Box component="span" sx={{ color: "error.main" }}>
            {b.declining} ↓
          </Box>
        </Typography>
        <Typography variant="caption" color="text.secondary">
          Advancing / declining since previous close; {b.unchanged} unchanged.
        </Typography>
        <Box
          aria-label={`${b.advancing} advancing, ${b.declining} declining, ${b.unchanged} unchanged`}
          sx={{
            display: "flex",
            height: 7,
            my: 1.5,
            borderRadius: 1,
            overflow: "hidden",
            bgcolor: "action.hover",
          }}
        >
          <Box
            sx={{
              width: `${b.total ? (b.advancing / b.total) * 100 : 0}%`,
              bgcolor: "success.main",
            }}
          />
          <Box
            sx={{ width: `${b.total ? (b.declining / b.total) * 100 : 0}%`, bgcolor: "error.main" }}
          />
        </Box>
        <Typography variant="body2">
          {b.newHighs} new stored-year highs / {b.newLows} lows
        </Typography>
        <Typography variant="body2">
          {b.aboveVwap} of {b.withVwap} priced above <Term k="vwap">VWAP</Term>
        </Typography>
        <Typography variant="caption" color={scanStale ? "warning.main" : "text.secondary"}>
          {scanStale ? "Stale reading · " : "Scan · "}
          {clock(data?.scan?.asOf)}
        </Typography>
      </Panel>
      <Panel
        title="Sector leadership"
        note="Sector funds · regular-session change since previous close. Tap to inspect."
      >
        <Box sx={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 0.75 }}>
          {SECTOR_FUNDS.map((s) => {
            const q = quotes[s.symbol];
            return (
              <Tooltip
                key={s.symbol}
                describeChild
                title={`${s.name} (${s.symbol}) · Session ${q?.day ?? "not received"} · Latest price timestamp: ${clock(q?.time)} · ${q?.source ?? "Waiting for feed"}`}
              >
                <Button
                  onClick={() => pick(s.symbol)}
                  aria-pressed={preferences.symbol === s.symbol}
                  sx={{
                    display: "block",
                    textAlign: "left",
                    bgcolor:
                      q?.changePct == null
                        ? "action.hover"
                        : q.changePct >= 0
                          ? "rgba(48, 180, 90, .10)"
                          : "rgba(255, 69, 58, .10)",
                    border: 1,
                    borderColor: preferences.symbol === s.symbol ? "primary.main" : "divider",
                    p: 1,
                    borderRadius: 1,
                    overflow: "hidden",
                  }}
                >
                  <Typography component="div" variant="caption" color="text.primary" noWrap>
                    {s.name}
                  </Typography>
                  <Typography variant="body2" sx={{ color: tone(q?.changePct), fontWeight: 600 }}>
                    {percent(q?.changePct)}
                  </Typography>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ fontSize: 10, display: "block" }}
                  >
                    {s.symbol} · {q?.time != null ? shortTime(q.time) : (q?.day ?? "Waiting")}
                  </Typography>
                </Button>
              </Tooltip>
            );
          })}
        </Box>
      </Panel>
    </Stack>
  );

  return (
    <Stack
      ref={monitor}
      spacing={2}
      sx={{
        fontVariantNumeric: "tabular-nums",
        "&:fullscreen": {
          bgcolor: "background.default",
          p: 2,
          overflowY: "auto",
          "& [data-watch-panel]": { p: 1.5 },
        },
      }}
    >
      <Stack direction="row" sx={{ flexWrap: "wrap", alignItems: "center", gap: 1.5 }}>
        <Box sx={{ flex: { xs: "1 0 100%", sm: 1 } }}>
          <Typography variant="h1">Market Watch</Typography>
          <Typography variant="body2" color="text.secondary">
            What is moving, what changed, and what deserves a closer look.
          </Typography>
        </Box>
        <Tooltip title={fullScreen ? "Leave full screen" : "Use this screen as a market monitor"}>
          <IconButton
            aria-label={fullScreen ? "Leave full screen" : "Enter full screen"}
            onClick={async () => {
              try {
                if (document.fullscreenElement) await document.exitFullscreen();
                else await monitor.current?.requestFullscreen();
              } catch {
                setNotice(
                  "Full screen is unavailable in this browser. You can still use the dashboard in this window.",
                );
              }
            }}
          >
            {fullScreen ? <FullscreenExit /> : <Fullscreen />}
          </IconButton>
        </Tooltip>
        {fullScreen && (
          <Button size="small" onClick={openGlobalAssistant}>
            Ask AI
          </Button>
        )}
        <Chip
          label={
            status
              ? `${phaseName[status.phase]} · ${status.mode === "live" ? "Streaming" : status.mode === "polling" ? "Polling" : "Last close"}`
              : "Connecting to price feed…"
          }
          color={status?.mode === "live" ? "success" : "default"}
          variant="outlined"
          size="small"
        />
        <ToggleButtonGroup
          size="small"
          exclusive
          value={preferences.layout}
          onChange={(_, v) => v && patch({ layout: v })}
          aria-label="Dashboard layout"
        >
          <ToggleButton value="quiet">Quiet</ToggleButton>
          <ToggleButton value="active">Active</ToggleButton>
        </ToggleButtonGroup>
        <Button size="small" disabled={loading} onClick={() => setRefreshKey((v) => v + 1)}>
          Refresh
        </Button>
      </Stack>
      <Box sx={{ height: 3 }}>
        {loading && <LinearProgress aria-label="Refreshing market readings" sx={{ height: 3 }} />}
      </Box>
      {error || status?.problem || data?.scan?.error || data?.problems.length ? (
        <Alert severity="warning">
          {[error, status?.problem, data?.scan?.error, ...(data?.problems ?? [])]
            .filter(Boolean)
            .join(" ")}{" "}
          Existing readings are retained with their timestamps.
        </Alert>
      ) : null}
      {(status?.noKeys || data?.scan?.noKeys) && (
        <Alert severity="info">
          Live market coverage needs a configured data connection. Open{" "}
          <LinkButton href="/settings/data" size="small">
            Data settings
          </LinkButton>{" "}
          to check it. Stored readings remain available.
        </Alert>
      )}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", lg: "repeat(4, minmax(0, 1fr))" },
          gap: 1,
        }}
      >
        {INDEX_FUNDS.map((fund) => (
          <Quote
            key={fund.symbol}
            {...fund}
            quote={quotes[fund.symbol]}
            selected={preferences.symbol === fund.symbol}
            onPick={() => pick(fund.symbol)}
          />
        ))}
      </Box>
      <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap", px: 1 }}>
        {data?.macro.map((tile) => (
          <Tooltip
            key={tile.key}
            title={`${tile.source}. ${tile.asOf ?? "No stored date"}. ${tile.what}`}
          >
            <Typography variant="caption" color="text.secondary">
              {tile.label}
              {tile.standIn ? " (fund proxy)" : ""}:{" "}
              <b>
                {tile.value == null
                  ? "—"
                  : tile.unit === "yield" && !tile.standIn
                    ? `${tile.value.toFixed(2)}%`
                    : tile.value.toFixed(2)}
              </b>{" "}
              · {tile.asOf ?? "Not stored"}
            </Typography>
          </Tooltip>
        ))}
        <Typography variant="caption" color="text.secondary">
          Macro readings are stored observations, not streaming.
        </Typography>
      </Box>
      <Box
        sx={{
          display: "grid",
          gap: 2,
          gridTemplateColumns: {
            xs: "1fr",
            xl:
              preferences.layout === "active"
                ? "minmax(260px, 0.85fr) minmax(0, 2fr) minmax(270px, 0.9fr)"
                : "minmax(0, 2fr) minmax(280px, 1fr)",
          },
          alignItems: "start",
        }}
      >
        {preferences.layout === "active" && overview}
        <Stack spacing={2}>
          <Panel
            title={`${preferences.symbol} · Chart workspace`}
            actions={
              <LinkButton
                size="small"
                href={`/desk?symbol=${encodeURIComponent(preferences.symbol)}`}
              >
                Open Trading desk
              </LinkButton>
            }
          >
            <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap", alignItems: "center", mb: 1 }}>
              <StockSearch width={230} onPick={pick} placeholder="Select a stock or fund" />
              <Button
                size="small"
                startIcon={<InfoOutlined />}
                onClick={quickLookClick(preferences.symbol)}
              >
                About {preferences.symbol}
              </Button>
              <Button
                size="small"
                disabled={
                  preferences.watch.includes(preferences.symbol) || preferences.watch.length >= 12
                }
                onClick={() => patch({ watch: [...preferences.watch, preferences.symbol] })}
              >
                Add to watchlist
              </Button>
              <Button
                size="small"
                startIcon={<AddAlert />}
                onClick={(e) => setAlertAnchor(e.currentTarget)}
              >
                Set alert
              </Button>
            </Stack>
            <IntradayChart
              key={preferences.symbol}
              symbol={preferences.symbol}
              timeframe={preferences.timeframe}
              onTimeframeChange={(timeframe) => patch({ timeframe })}
              height={fullScreen ? 220 : preferences.layout === "active" ? 270 : 430}
              compact
            />
            <Stack direction="row" spacing={2} useFlexGap sx={{ flexWrap: "wrap", mt: 1 }}>
              <Typography variant="caption">
                Session move: <b>{percent(selectedQuote?.changePct ?? selected?.changePct)}</b>
              </Typography>
              <Typography variant="caption">
                <Term k="relativeVolume">Relative volume</Term>:{" "}
                <b>{selected?.relVolume?.toFixed(2) ?? "—"}×</b>
              </Typography>
              <Typography variant="caption">
                Distance from <Term k="vwap">VWAP</Term>:{" "}
                <b>{selected?.vwap ? percent(selected.price / selected.vwap - 1) : "—"}</b> (scan)
              </Typography>
            </Stack>
            <Typography variant="caption" color="text.secondary">
              Selected quote: {clock(selectedQuote?.ext?.time ?? selectedQuote?.time)}. VWAP and
              volume: {clock(data?.scan?.asOf)}. Bid/ask spread is not supplied by this feed.
            </Typography>
          </Panel>
          <Panel
            title="Market comparison"
            actions={
              <ToggleButtonGroup
                size="small"
                exclusive
                value={preferences.benchmark}
                onChange={(_, v) => v && patch({ benchmark: v })}
                aria-label="Comparison fund"
              >
                {INDEX_FUNDS.map((s) => (
                  <ToggleButton key={s.symbol} value={s.symbol}>
                    {s.symbol}
                  </ToggleButton>
                ))}
              </ToggleButtonGroup>
            }
          >
            <IntradayChart
              key={preferences.benchmark}
              symbol={preferences.benchmark}
              timeframe={preferences.timeframe}
              onTimeframeChange={(timeframe) => patch({ timeframe })}
              height={fullScreen ? 100 : 140}
              compact
            />
          </Panel>
          <Panel
            title="What changed?"
            note="Your local AI explains scanner readings and stored headlines. Automatic explanations run only on meaningful changes, at most every five minutes."
            actions={
              <Button
                size="small"
                disabled={briefBusy || !rows.length || scanStale || !!data?.scan?.error}
                onClick={() => void explain()}
              >
                {briefBusy ? "Explaining…" : "Explain now"}
              </Button>
            }
          >
            <FormControlLabel
              control={
                <Switch
                  size="small"
                  checked={preferences.autoBriefing}
                  onChange={(e) => patch({ autoBriefing: e.target.checked })}
                />
              }
              label={<Typography variant="caption">Automatic local explanations</Typography>}
            />
            {briefBusy && <LinearProgress aria-label="Local AI is preparing an explanation" />}
            {briefError && <Alert severity="info">{briefError}</Alert>}
            <Box
              data-assistant-exclude
              sx={{ maxHeight: fullScreen ? 150 : 240, overflowY: "auto" }}
            >
              {briefing ? (
                <>
                  {briefing.warning && (
                    <Alert severity="warning" sx={{ mb: 1 }}>
                      {briefing.warning}
                    </Alert>
                  )}
                  <AnswerText text={briefing.answer} facts={briefing.facts} />
                  <Typography variant="caption" color="text.secondary">
                    {briefing.symbol} · {briefing.model} on this computer · reading{" "}
                    {clock(briefing.asOf)} · written {clock(briefing.at)}
                  </Typography>
                  <CopyButton text={briefing.answer} label="Copy explanation" />
                </>
              ) : (
                <Typography variant="body2" color="text.secondary">
                  Choose “Explain now” to get a short overview. Once an earlier reading is
                  available, it can compare what changed.
                </Typography>
              )}
            </Box>
          </Panel>
        </Stack>
        <Stack spacing={2}>
          {preferences.layout === "quiet" && overview}
          <Panel
            title="Market activity"
            actions={
              <ToggleButtonGroup
                size="small"
                exclusive
                value={activity}
                onChange={(_, value) => value && setActivity(value)}
                aria-label="Market activity view"
              >
                <ToggleButton value="movers">Movers</ToggleButton>
                <ToggleButton value="watch">Watchlist</ToggleButton>
              </ToggleButtonGroup>
            }
          >
            {activity === "movers" ? (
              <>
                <Stack
                  direction="row"
                  sx={{ alignItems: "center", justifyContent: "space-between", gap: 1, mb: 1 }}
                >
                  <Typography variant="caption" color="text.secondary">
                    Scanner · {clock(data?.scan?.asOf)}
                  </Typography>
                  <Button size="small" onClick={() => setRanking(ranked.map((r) => r.symbol))}>
                    Re-rank
                  </Button>
                </Stack>
                <ToggleButtonGroup
                  size="small"
                  exclusive
                  value={preferences.filter}
                  onChange={(_, v: WatchFilter | null) => {
                    if (v) {
                      patch({ filter: v });
                      setRanking(opportunityRows(rows, v).map((r) => r.symbol));
                    }
                  }}
                  aria-label="Opportunity filter"
                >
                  {(
                    [
                      ["movers", "Moves"],
                      ["volume", "Volume"],
                      ["gaps", "Gaps"],
                      ["highs", "Near highs"],
                    ] as const
                  ).map(([id, label]) => (
                    <ToggleButton key={id} value={id}>
                      {label}
                    </ToggleButton>
                  ))}
                </ToggleButtonGroup>
                <Box sx={{ overflow: "auto", maxHeight: fullScreen ? 180 : 270, mt: 1 }}>
                  <Table
                    stickyHeader
                    size="small"
                    aria-label="Market opportunities"
                    sx={{ "& td, & th": { px: 1 } }}
                  >
                    <TableHead>
                      <TableRow>
                        <TableCell>Stock</TableCell>
                        <TableCell align="right">Move</TableCell>
                        <TableCell align="right">
                          <Term k="relativeVolume">Rel vol</Term>
                        </TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {visibleRows.map((r) => (
                        <TableRow key={r.symbol} selected={preferences.symbol === r.symbol}>
                          <TableCell>
                            <Button
                              size="small"
                              onClick={() => pick(r.symbol)}
                              sx={{ minWidth: 0, px: 0 }}
                            >
                              {r.symbol}
                            </Button>
                          </TableCell>
                          <TableCell align="right" sx={{ color: tone(r.changePct) }}>
                            {percent(r.changePct)}
                            {preferences.filter === "gaps" && (
                              <Typography variant="caption" sx={{ display: "block" }}>
                                Gap {percent(r.gapPct)}
                              </Typography>
                            )}
                          </TableCell>
                          <TableCell align="right">{r.relVolume?.toFixed(1) ?? "—"}×</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </Box>
                {!visibleRows.length && (
                  <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
                    {loading ? "Reading the scanner…" : "No covered stocks match this filter."}
                  </Typography>
                )}
                <Typography variant="caption" color="text.secondary">
                  Rows keep their place as values update. Re-rank to sort the latest reading.
                </Typography>
              </>
            ) : (
              <>
                <Typography variant="caption" color="text.secondary">
                  Saved on this device · up to 12 symbols. Select a row to link the workspace.
                </Typography>
                <Box sx={{ maxHeight: 360, overflowY: "auto" }}>
                  {preferences.watch.map((symbol) => {
                    const q = quotes[symbol];
                    const row = rowMap.get(symbol);
                    return (
                      <Stack
                        key={symbol}
                        direction="row"
                        sx={{
                          alignItems: "center",
                          gap: 0.75,
                          py: 0.5,
                          borderBottom: 1,
                          borderColor: "divider",
                        }}
                      >
                        <Button
                          size="small"
                          onClick={() => pick(symbol)}
                          aria-pressed={preferences.symbol === symbol}
                        >
                          {symbol}
                        </Button>
                        <Box sx={{ flex: 1 }}>
                          <Typography variant="body2">
                            {q?.ext?.price != null || q?.price != null
                              ? money(q.ext?.price ?? q.price!)
                              : "—"}{" "}
                            <Box
                              component="span"
                              sx={{ color: tone(q?.ext?.changePct ?? q?.changePct) }}
                            >
                              {percent(q?.ext?.changePct ?? q?.changePct)}
                            </Box>
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            Rel vol {row?.relVolume?.toFixed(1) ?? "—"}× ·{" "}
                            {clock(q?.ext?.time ?? q?.time)}
                          </Typography>
                        </Box>
                        <IconButton
                          size="small"
                          aria-label={`Remove ${symbol} from Market Watch`}
                          onClick={() =>
                            patch({ watch: preferences.watch.filter((s) => s !== symbol) })
                          }
                        >
                          <Close fontSize="small" />
                        </IconButton>
                      </Stack>
                    );
                  })}
                  {!preferences.watch.length && (
                    <Typography variant="body2" color="text.secondary">
                      Select a stock and add it from the chart toolbar.
                    </Typography>
                  )}
                </Box>
              </>
            )}
          </Panel>
          <Panel
            title="Catalysts and headlines"
            note="Stored news, newest first; collection is periodic, not a live newswire."
          >
            <FormControlLabel
              control={
                <Switch
                  size="small"
                  checked={newsOnly}
                  onChange={(e) => setNewsOnly(e.target.checked)}
                />
              }
              label={<Typography variant="caption">Only {preferences.symbol}</Typography>}
            />
            <Box sx={{ maxHeight: fullScreen ? 150 : 240, overflowY: "auto" }}>
              {!currentData && (
                <Typography variant="caption" color="text.secondary">
                  Loading headlines for {preferences.symbol}…
                </Typography>
              )}
              {currentData &&
                data.headlines
                  .filter((h) => !newsOnly || h.symbols.includes(preferences.symbol))
                  .slice(0, 8)
                  .map((h) => (
                    <Box key={h.id} sx={{ py: 1, borderBottom: 1, borderColor: "divider" }}>
                      <Typography
                        component="a"
                        variant="body2"
                        href={/^https?:\/\//.test(h.url) ? h.url : undefined}
                        target="_blank"
                        rel="noopener noreferrer"
                        sx={{
                          color: "text.primary",
                          textDecoration: "none",
                          "&:hover": { textDecoration: "underline" },
                        }}
                      >
                        {h.headline}
                      </Typography>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ display: "block" }}
                      >
                        {h.outlet} · {clock(h.at)}
                      </Typography>
                      <Stack direction="row" useFlexGap sx={{ flexWrap: "wrap" }}>
                        {h.symbols.slice(0, 3).map((symbol) => (
                          <Button key={symbol} size="small" onClick={() => pick(symbol)}>
                            {symbol}
                          </Button>
                        ))}
                      </Stack>
                    </Box>
                  ))}
              {currentData &&
                !data.headlines.filter((h) => !newsOnly || h.symbols.includes(preferences.symbol))
                  .length && (
                  <Typography variant="body2" color="text.secondary">
                    No stored headlines match this view.
                  </Typography>
                )}
            </Box>
          </Panel>
          <Panel
            title="Upcoming releases"
            note={`Next seven days · New York time · earnings cache ${clock(data?.earningsUpdatedAt)}`}
          >
            <Box sx={{ maxHeight: fullScreen ? 100 : 160, overflowY: "auto" }}>
              {data?.calendar.map((event, i) => (
                <Box
                  key={`${event.date}-${i}`}
                  sx={{ py: 0.75, borderBottom: 1, borderColor: "divider" }}
                >
                  <Typography variant="body2">
                    {event.type === "econ" ? (
                      event.title
                    ) : (
                      <Button size="small" onClick={() => pick(event.symbol)}>
                        {event.symbol} earnings
                      </Button>
                    )}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {event.date} · {event.time || "Time not supplied"}
                  </Typography>
                </Box>
              ))}
              {!data?.calendar.length && (
                <Typography variant="body2" color="text.secondary">
                  No upcoming events stored.
                </Typography>
              )}
              {data?.econRunsOut && (
                <Alert severity="info" sx={{ mt: 1 }}>
                  The stored economic calendar needs an update. Check dates with the release source.
                </Alert>
              )}
            </Box>
          </Panel>
        </Stack>
      </Box>
      {notice && (
        <Alert severity="info" onClose={() => setNotice("")}>
          {notice}
        </Alert>
      )}
      <Stack direction="row" sx={{ alignItems: "center", flexWrap: "wrap", gap: 1 }}>
        <Button
          size="small"
          onClick={async () => {
            if (notifications) {
              setNotifications(false);
              return;
            }
            if (!("Notification" in window)) {
              setNotice(
                "This browser does not support desktop notifications. Price alerts are still available in the chart toolbar.",
              );
              return;
            }
            try {
              const permission = await Notification.requestPermission();
              setNotifications(permission === "granted");
              if (permission !== "granted")
                setNotice("Desktop notifications are off. Changes will still appear on this page.");
            } catch {
              setNotice("Desktop notifications could not be enabled in this browser.");
            }
          }}
        >
          {notifications ? "Disable desktop change alerts" : "Enable desktop change alerts"}
        </Button>
        <Typography variant="caption" color="text.secondary">
          Alerts run while Market Watch is open. Price alerts use the app&apos;s existing watch
          system.
        </Typography>
      </Stack>
      <Box component="details">
        <Typography
          component="summary"
          variant="caption"
          sx={{ cursor: "pointer", color: "text.secondary" }}
        >
          Data sources and coverage
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {FREE_FEED_NOTE} Index tiles are tracking funds, not index levels. Breadth and relative
          volume come from covered S&amp;P 500 snapshots, refreshed every 30 seconds during trading
          and less often when closed. Stored macro observations, headlines and calendar events
          retain their source dates. A refresh time is not a guarantee that an individual quote is
          fresh. This view has no connected trading-halt feed or bid/ask spread data. Last dashboard
          retrieval: {clock(data?.fetchedAt)}.
        </Typography>
      </Box>
      <Popover
        open={!!alertAnchor}
        anchorEl={alertAnchor}
        onClose={() => setAlertAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
      >
        <Box sx={{ p: 2, width: 340, maxWidth: "90vw" }}>
          <AlertForm
            key={preferences.symbol}
            symbol={preferences.symbol}
            lastDate={
              selectedQuote?.day ??
              data?.scan?.day ??
              new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" })
            }
            lastPrice={selectedQuote?.ext?.price ?? selectedQuote?.price ?? selected?.price ?? null}
            onSaved={() => setAlertAnchor(null)}
            compact
          />
        </Box>
      </Popover>
    </Stack>
  );
}

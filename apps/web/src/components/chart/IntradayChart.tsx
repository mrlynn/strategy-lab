"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import { LabLoader } from "@/components/brand/LabMark";
import Stack from "@mui/material/Stack";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import { ema } from "@strategy-lab/engine";
import {
  TIMEFRAMES,
  applyLiveTrade,
  inRegularSession,
  nyClock,
  timeframeMinutes,
  vwapLine,
  type IntradayBar,
  type Timeframe,
} from "@strategy-lab/shared";
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type IPriceLine,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";
import { useEffect, useMemo, useRef, useState } from "react";
import { Term } from "@/components/Term";
import { subscribeQuotes } from "@/components/live/liveBus";
import type { AlertView } from "@/lib/chart-types";
import { money, signedPct } from "@/lib/format";
import type { IntradayPayload } from "@/lib/live/intraday";
import { ChartSignatureOverlay } from "../brand/ChartSignature";

const UP = "#34C759";
const DOWN = "#FF3B30";
const VWAP = "#FF9500";
const EMA = "#5E5CE6";

/**
 * Charts count time in UTC. Shifting each candle by New York's offset makes
 * the time axis read in market time (9:30, 10:00 ...) wherever you are.
 */
function chartTime(t: number): UTCTimestamp {
  const c = nyClock(t);
  return ((Date.parse(`${c.date}T00:00:00Z`) + Math.floor(c.minutes) * 60_000) /
    1000) as UTCTimestamp;
}

function clock(t: number): string {
  return new Date(t).toLocaleTimeString("en-US", {
    timeZone: "America/New_York",
    hour: "numeric",
    minute: "2-digit",
  });
}

const fmtVol = (v: number) =>
  v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `${(v / 1e3).toFixed(0)}K` : String(v);

type Extra = "vwap" | "ema9" | "volume" | "ext";

/**
 * Minute candles for today (or the last few days) with VWAP, a fast average,
 * volume, yesterday's close, and live trades folded in as they happen.
 */
export function IntradayChart({
  symbol,
  timeframe: tfProp,
  onTimeframeChange,
  compact = false,
  height,
  alerts,
}: {
  symbol: string;
  /** Controlled timeframe; leave out to let the chart keep its own. */
  timeframe?: Timeframe;
  onTimeframeChange?: (tf: Timeframe) => void;
  /** Smaller toolbar for the desk's grid. */
  compact?: boolean;
  height?: number;
  alerts?: AlertView[];
}) {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const series = useRef<{
    candles: ISeriesApi<"Candlestick">;
    vol: ISeriesApi<"Histogram"> | null;
    vwap: ISeriesApi<"Line"> | null;
    ema: ISeriesApi<"Line"> | null;
  } | null>(null);
  const fitted = useRef("");
  const [ownTf, setOwnTf] = useState<Timeframe>("5Min");
  const tf = tfProp ?? ownTf;
  const setTf = (v: Timeframe) => (onTimeframeChange ? onTimeframeChange(v) : setOwnTf(v));
  const [days, setDays] = useState(1);
  const [extras, setExtras] = useState<Extra[]>(["vwap", "volume", "ext"]);
  const [payload, setPayload] = useState<IntradayPayload | null>(null);
  const [bars, setBars] = useState<IntradayBar[]>([]);
  const [loading, setLoading] = useState(true);
  const [hover, setHover] = useState<number | null>(null);
  const [lastTick, setLastTick] = useState<number | null>(null);

  // Load candles, and reload every minute while there's trading.
  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = async () => {
      try {
        const res = await fetch(
          `/api/intraday?symbol=${encodeURIComponent(symbol)}&tf=${tf}&days=${days}`,
          { cache: "no-store" },
        );
        const p = (await res.json()) as IntradayPayload;
        if (stop) return;
        setPayload(p);
        // Keep live-built candles newer than the server's last one.
        setBars((cur) => {
          if (!p.bars.length) return p.bars;
          const lastServer = p.bars.at(-1)!.t;
          const newer = cur.filter((b) => b.t > lastServer);
          return newer.length && cur.length ? [...p.bars, ...newer] : p.bars;
        });
        timer = setTimeout(load, p.phase === "closed" ? 10 * 60_000 : 60_000);
      } catch {
        if (!stop) timer = setTimeout(load, 30_000);
      } finally {
        if (!stop) setLoading(false);
      }
    };
    setLoading(true);
    setBars([]);
    void load();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [symbol, tf, days]);

  // Live trades move the last candle between reloads.
  useEffect(() => {
    const minutes = timeframeMinutes(tf);
    return subscribeQuotes([symbol], (q) => {
      const price = q.ext?.price ?? q.price;
      const time = q.ext?.time ?? q.time;
      if (price == null || time == null) return;
      setLastTick(time);
      setBars((cur) => (cur.length ? applyLiveTrade(cur, { price, time }, minutes) : cur));
    });
  }, [symbol, tf]);

  const shown = useMemo(
    () => (extras.includes("ext") ? bars : bars.filter((b) => inRegularSession(b.t))),
    [bars, extras],
  );
  const vwap = useMemo(() => vwapLine(shown), [shown]);
  const ema9 = useMemo(
    () =>
      ema(
        shown.map((b) => b.c),
        9,
      ),
    [shown],
  );

  const bg = theme.palette.background.paper;
  const text = theme.palette.text.secondary;
  const grid = theme.palette.divider;

  const look = useRef({ bg, text, grid, fontFamily: theme.typography.fontFamily });
  look.current = { bg, text, grid, fontFamily: theme.typography.fontFamily };

  // Only indicator changes rebuild the chart; theme changes update it in place.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const { bg, text, grid, fontFamily } = look.current;
    const chart = createChart(el, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: bg },
        textColor: text,
        fontFamily,
        attributionLogo: false,
      },
      grid: { vertLines: { color: grid }, horzLines: { color: grid } },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderColor: grid },
      timeScale: {
        borderColor: grid,
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 6,
      },
      localization: { priceFormatter: (p: number) => `$${p.toFixed(2)}` },
    });
    chartRef.current = chart;
    const candles = chart.addSeries(CandlestickSeries, {
      upColor: UP,
      downColor: DOWN,
      wickUpColor: UP,
      wickDownColor: DOWN,
      borderVisible: false,
    });
    const vol = extras.includes("volume")
      ? chart.addSeries(HistogramSeries, {
          priceScaleId: "vol",
          priceFormat: { type: "volume" },
          priceLineVisible: false,
          lastValueVisible: false,
        })
      : null;
    vol?.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    const line = (color: string, width: 1 | 2) =>
      chart.addSeries(LineSeries, {
        color,
        lineWidth: width,
        priceLineVisible: false,
        lastValueVisible: true,
        crosshairMarkerVisible: false,
      });
    series.current = {
      candles,
      vol,
      vwap: extras.includes("vwap") ? line(VWAP, 2) : null,
      ema: extras.includes("ema9") ? line(EMA, 1) : null,
    };
    fitted.current = "";
    chart.subscribeCrosshairMove((p) => {
      setHover(p.time == null || p.logical == null ? null : Math.round(p.logical));
    });
    return () => {
      chart.remove();
      chartRef.current = null;
      series.current = null;
    };
  }, [extras]);

  useEffect(() => {
    chartRef.current?.applyOptions({
      layout: {
        background: { type: ColorType.Solid, color: bg },
        textColor: text,
        fontFamily: theme.typography.fontFamily,
      },
      grid: { vertLines: { color: grid }, horzLines: { color: grid } },
      rightPriceScale: { borderColor: grid },
      timeScale: { borderColor: grid },
    });
  }, [bg, text, grid, theme.typography.fontFamily, extras]);

  // Push data into the series.
  useEffect(() => {
    const s = series.current;
    if (!s) return;
    const t = (b: IntradayBar) => chartTime(b.t) as Time;
    s.candles.setData(
      shown.map((b) => {
        const regular = inRegularSession(b.t);
        const color = b.c >= b.o ? UP : DOWN;
        return {
          time: t(b),
          open: b.o,
          high: b.h,
          low: b.l,
          close: b.c,
          // Pre-market and after-hours candles are faded.
          ...(regular ? {} : { color: `${color}66`, wickColor: `${color}66` }),
        };
      }),
    );
    s.vol?.setData(
      shown.map((b) => ({ time: t(b), value: b.v, color: `${b.c >= b.o ? UP : DOWN}66` })),
    );
    s.vwap?.setData(
      shown.flatMap((b, i) => (vwap[i] == null ? [] : [{ time: t(b), value: vwap[i]! }])),
    );
    s.ema?.setData(
      shown.flatMap((b, i) => (ema9[i] == null ? [] : [{ time: t(b), value: ema9[i]! }])),
    );
    const key = `${symbol}|${tf}|${days}|${extras.join()}`;
    if (shown.length && fitted.current !== key) {
      fitted.current = key;
      chartRef.current?.timeScale().fitContent();
    }
  }, [shown, vwap, ema9, symbol, tf, days, extras]);

  // Yesterday's close and your price alerts as lines across the chart.
  useEffect(() => {
    const c = series.current?.candles;
    if (!c) return;
    const lines: IPriceLine[] = [];
    if (payload?.prevClose)
      lines.push(
        c.createPriceLine({
          price: payload.prevClose,
          color: text,
          lineStyle: LineStyle.Dashed,
          lineWidth: 1,
          axisLabelVisible: true,
          title: "Prev close",
        }),
      );
    for (const a of alerts ?? [])
      if (a.status === "active" && (a.kind ?? "price") === "price" && a.price > 0)
        lines.push(
          c.createPriceLine({
            price: a.price,
            color: theme.palette.warning.main,
            lineStyle: LineStyle.Dotted,
            lineWidth: 1,
            axisLabelVisible: true,
            title: `Alert ${a.direction}`,
          }),
        );
    return () => {
      if (series.current?.candles === c) for (const l of lines) c.removePriceLine(l);
    };
  }, [payload?.prevClose, alerts, text, theme, extras]);

  const toggle = (x: Extra) =>
    setExtras((l) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x]));

  const i = hover != null && hover >= 0 && hover < shown.length ? hover : shown.length - 1;
  const b = shown[i];
  const prevClose = payload?.prevClose ?? null;
  const live =
    payload?.phase !== "closed" && lastTick != null && Date.now() - lastTick < 5 * 60_000;
  const h = height ?? (compact ? 300 : 460);

  return (
    <Stack spacing={1}>
      <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap", alignItems: "center" }}>
        <ToggleButtonGroup
          size="small"
          exclusive
          value={tf}
          onChange={(_, v: Timeframe | null) => v && setTf(v)}
          aria-label="Candle size"
        >
          {TIMEFRAMES.map((x) => (
            <Tooltip key={x.id} title={x.what}>
              <ToggleButton
                value={x.id}
                sx={{ px: compact ? 0.75 : 1.25, py: compact ? 0.25 : undefined }}
              >
                {compact ? x.label.replace(" min", "m") : x.label}
              </ToggleButton>
            </Tooltip>
          ))}
        </ToggleButtonGroup>
        {!compact && (
          <ToggleButtonGroup
            size="small"
            exclusive
            value={days}
            onChange={(_, v: number | null) => v && setDays(v)}
            aria-label="Days"
          >
            <ToggleButton value={1}>Today</ToggleButton>
            <ToggleButton value={5}>5 days</ToggleButton>
          </ToggleButtonGroup>
        )}
        {(
          [
            ["vwap", "VWAP", "vwap", VWAP],
            ["ema9", compact ? "EMA 9" : "9-candle EMA", "ema9", EMA],
            ["volume", "Volume", "volume", undefined],
            ["ext", compact ? "Ext." : "Pre/after hours", "extendedHours", undefined],
          ] as const
        ).map(([id, label, term, color]) => {
          const on = extras.includes(id);
          return (
            <Chip
              key={id}
              size="small"
              label={<Term k={term}>{label}</Term>}
              variant={on ? "filled" : "outlined"}
              onClick={() => toggle(id)}
              sx={on && color ? { bgcolor: `${color}33`, color, borderColor: color } : {}}
            />
          );
        })}
        <Box sx={{ flexGrow: 1 }} />
        {live ? (
          <Tooltip title="New trades move the last candle as they happen (free IEX feed).">
            <Chip size="small" color="success" label="LIVE" sx={{ fontWeight: 700 }} />
          </Tooltip>
        ) : payload && !payload.noKeys ? (
          <Typography variant="caption" color="text.secondary">
            {payload.phase === "closed" ? "Market closed" : "Refreshes every minute"}
          </Typography>
        ) : null}
      </Stack>

      {payload?.noKeys ? (
        <Alert severity="info">
          Minute candles need free Alpaca API keys (ALPACA_API_KEY_ID and ALPACA_API_SECRET_KEY in
          .env.local). Run <code>npm run setup</code> to add them.
        </Alert>
      ) : payload?.error && !bars.length ? (
        <Alert severity="warning">{payload.error}</Alert>
      ) : null}

      <Box sx={{ position: "relative", width: "100%", height: h }}>
        <Box ref={box} sx={{ position: "absolute", inset: 0 }} />
        <ChartSignatureOverlay top={10} right={78} compact={compact} />
        {loading && !bars.length && (
          <Box sx={{ position: "absolute", inset: 0, display: "grid", placeItems: "center" }}>
            <LabLoader size={44} label="Loading the chart" />
          </Box>
        )}
        {!loading && !bars.length && !payload?.noKeys && (
          <Box sx={{ position: "absolute", inset: 0, display: "grid", placeItems: "center" }}>
            <Typography variant="body2" color="text.secondary">
              No trades yet for {symbol} on the free feed today.
            </Typography>
          </Box>
        )}
        {b && (
          <Box
            sx={{
              position: "absolute",
              top: 6,
              left: 8,
              zIndex: 3,
              pointerEvents: "none",
              fontSize: compact ? 11 : 12,
              lineHeight: 1.5,
              fontVariantNumeric: "tabular-nums",
              bgcolor: `${bg}cc`,
              px: 0.75,
              borderRadius: 1,
            }}
          >
            <Box component="span" sx={{ fontWeight: 700, mr: 1 }}>
              {symbol} · {clock(b.t)}
              {inRegularSession(b.t) ? "" : " (ext.)"}
            </Box>
            {!compact && (
              <>
                O {money(b.o)} H {money(b.h)} L {money(b.l)}{" "}
              </>
            )}
            C{" "}
            <Box
              component="span"
              sx={{ color: prevClose ? (b.c >= prevClose ? UP : DOWN) : undefined }}
            >
              {money(b.c)}
              {prevClose ? ` (${signedPct(b.c / prevClose - 1, 2)})` : ""}
            </Box>
            {!compact && <> · Vol {fmtVol(b.v)}</>}
            {extras.includes("vwap") && vwap[i] != null && (
              <Box component="span" sx={{ color: VWAP, ml: 1 }}>
                VWAP {money(vwap[i])}
              </Box>
            )}
          </Box>
        )}
      </Box>
      {!compact && (
        <Typography variant="caption" color="text.secondary">
          Times are New York market time. The orange line is <Term k="vwap">VWAP</Term>, the average
          price paid today; the dashed line is <Term k="prevClose">yesterday&apos;s close</Term>.
          Faded candles are <Term k="extendedHours">pre-market and after-hours</Term> trading.
          Candles and volume come from the free <Term k="iexFeed">IEX feed</Term>, so volume is
          IEX&apos;s share only.
        </Typography>
      )}
    </Stack>
  );
}

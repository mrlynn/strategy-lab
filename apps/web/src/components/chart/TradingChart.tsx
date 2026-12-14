"use client";

import Box from "@mui/material/Box";
import { FIGURE, FIGURE_FONT } from "@/fonts";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import StraightenIcon from "@mui/icons-material/Straighten";
import { bbands, ema, macd, rsi, sma } from "@strategy-lab/engine";
import {
  AreaSeries,
  BarSeries,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  PriceScaleMode,
  createChart,
  createSeriesMarkers,
  type IChartApi,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type SeriesType,
  type Time,
} from "lightweight-charts";
import { useEffect, useMemo, useRef, useState } from "react";
import { Term } from "@/components/Term";
import type { AlertView, ChartData, NoteView } from "@/lib/chart-types";
import { day, int, money, signedPct } from "@/lib/format";
import { changeBetween, indexOnOrAfter, indexOnOrBefore } from "@/lib/whatif";
import { ChartSignatureOverlay } from "../brand/ChartSignature";

export interface DateWindow {
  from: string;
  to: string;
}

type ChartType = "candles" | "bars" | "line" | "area";
type Basis = "traded" | "total";
type Scale = "normal" | "log" | "percent";
type Overlay = "sma20" | "sma50" | "sma200" | "ema20" | "bbands";
type Lower = "volume" | "rsi" | "macd";

const UP = "#34C759";
const DOWN = "#FF3B30";

const OVERLAYS: { id: Overlay; label: string; term: string; color: string; what: string }[] = [
  {
    id: "sma20",
    label: "20-day avg",
    term: "sma",
    color: "#E0A800",
    what: "Average close of the last 20 trading days (about a month): the short-term trend.",
  },
  {
    id: "sma50",
    label: "50-day avg",
    term: "sma",
    color: "#FF9500",
    what: "Average close of the last 50 trading days (about 2 months): the medium-term trend.",
  },
  {
    id: "sma200",
    label: "200-day avg",
    term: "sma",
    color: "#AF52DE",
    what: "Average close of the last 200 trading days (about 10 months): the long-term trend. A fall below it is a classic warning sign.",
  },
  {
    id: "ema20",
    label: "20-day EMA",
    term: "ema",
    color: "#5E5CE6",
    what: "Like the 20-day average, but recent days count more, so it turns sooner.",
  },
  {
    id: "bbands",
    label: "Bollinger Bands",
    term: "bbands",
    color: "#30B0C7",
    what: "Lines two 'typical swings' above and below the 20-day average. They widen when the stock gets jumpy; closes outside them are unusually big moves.",
  },
];

const LOWERS: { id: Lower; label: string; term: string; what: string }[] = [
  {
    id: "volume",
    label: "Volume",
    term: "volume",
    what: "Shares traded each day, green on up days and red on down days.",
  },
  {
    id: "rsi",
    label: "RSI",
    term: "rsi",
    what: "0 to 100: how much the last 14 days were up versus down. Over 70 it rose fast, under 30 it fell fast.",
  },
  {
    id: "macd",
    label: "MACD",
    term: "macd",
    what: "The gap between a fast and a slow average. Bars above zero mean momentum is up; the lines crossing marks a change in momentum.",
  },
];

/** Quick ranges, counted back from the last bar. */
const QUICK = [
  { id: "1m", label: "1M", months: 1 },
  { id: "3m", label: "3M", months: 3 },
  { id: "6m", label: "6M", months: 6 },
  { id: "ytd", label: "YTD", months: null },
  { id: "1y", label: "1Y", months: 12 },
  { id: "3y", label: "3Y", months: 36 },
  { id: "5y", label: "5Y", months: 60 },
  { id: "max", label: "Max", months: null },
] as const;
type QuickId = (typeof QUICK)[number]["id"];

export function quickWindow(dates: readonly string[], id: QuickId): DateWindow {
  const last = dates.at(-1)!;
  if (id === "max") return { from: dates[0]!, to: last };
  if (id === "ytd") return { from: `${last.slice(0, 4)}-01-01`, to: last };
  const months = QUICK.find((q) => q.id === id)!.months!;
  const d = new Date(`${last}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - months);
  const from = d.toISOString().slice(0, 10);
  return { from: from < dates[0]! ? dates[0]! : from, to: last };
}

/** lightweight-charts hands times back as strings, business-day objects or timestamps. */
function timeToDate(t: Time): string {
  if (typeof t === "string") return t;
  if (typeof t === "number") return new Date(t * 1000).toISOString().slice(0, 10);
  const mm = String(t.month).padStart(2, "0");
  const dd = String(t.day).padStart(2, "0");
  return `${t.year}-${mm}-${dd}`;
}

const r2 = (v: number) => Math.round(v * 100) / 100;
const fmtVol = (v: number) =>
  v >= 1e9
    ? `${(v / 1e9).toFixed(2)}B`
    : v >= 1e6
      ? `${(v / 1e6).toFixed(1)}M`
      : v >= 1e3
        ? `${(v / 1e3).toFixed(0)}K`
        : String(v);

/**
 * A trading-app style chart: candles, volume, zoom and drag, quick ranges,
 * a crosshair readout, indicators, log and percent scales, and a measure tool.
 */
export function TradingChart({
  data,
  focus,
  onWindowChange,
  notes,
  alerts,
}: {
  data: ChartData;
  /** Your notes, drawn as markers on their days. */
  notes?: NoteView[];
  /** Active alerts are drawn as dashed price lines. */
  alerts?: AlertView[];
  /** Ask the chart to show this window; change `key` to apply it again. */
  focus?: (DateWindow & { key: number }) | null;
  /** Called (debounced) whenever the dates on screen change. */
  onWindowChange?: (w: DateWindow) => void;
}) {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const mainRef = useRef<ISeriesApi<SeriesType> | null>(null);
  const markersRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null);
  const windowRef = useRef<DateWindow>(quickWindow(data.dates, "1y"));
  const measureOnRef = useRef(false);
  /** First close on screen: the zero of the percent scale. */
  const base = useRef(data.c.at(-1)!);
  const onWindowRef = useRef(onWindowChange);
  onWindowRef.current = onWindowChange;

  const [type, setType] = useState<ChartType>("candles");
  const [basis, setBasis] = useState<Basis>("traded");
  const [scale, setScale] = useState<Scale>("normal");
  const [overlays, setOverlays] = useState<Overlay[]>(["sma50", "sma200"]);
  const [lowers, setLowers] = useState<Lower[]>(["volume"]);
  const [quick, setQuick] = useState<QuickId | null>("1y");
  const [shown, setShown] = useState<DateWindow>(windowRef.current);
  const [hover, setHover] = useState<number | null>(null);
  const [measureOn, setMeasureOn] = useState(false);
  const [measure, setMeasure] = useState<number[]>([]);
  measureOnRef.current = measureOn;

  const idx = useMemo(() => new Map(data.dates.map((d, i) => [d, i])), [data.dates]);
  const px = useMemo(() => {
    const f = basis === "total" ? data.divFactor : null;
    const adj = (a: number[]) => (f ? a.map((v, i) => r2(v * f[i]!)) : a);
    return { o: adj(data.o), h: adj(data.h), l: adj(data.l), c: adj(data.c) };
  }, [data, basis]);
  const ind = useMemo(() => {
    const bb = bbands(px.c, 20, 2);
    const m = macd(px.c);
    return {
      sma20: sma(px.c, 20),
      sma50: sma(px.c, 50),
      sma200: sma(px.c, 200),
      ema20: ema(px.c, 20),
      bbUpper: bb.upper,
      bbLower: bb.lower,
      rsi: rsi(px.c, 14),
      macd: m.macd,
      macdSignal: m.signal,
      macdHist: m.histogram,
    };
  }, [px]);

  const bg = theme.palette.background.paper;
  const text = theme.palette.text.secondary;
  const gridColor = theme.palette.divider;

  // Build the chart. Settings changes rebuild it and keep the dates on screen.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const chart = createChart(el, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: bg },
        textColor: text,
        fontFamily: FIGURE_FONT,
        panes: { separatorColor: gridColor, enableResize: true },
      },
      grid: { vertLines: { color: gridColor }, horzLines: { color: gridColor } },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: {
        borderColor: gridColor,
        // Percent is drawn on a normal scale with percent labels, so the
        // averages stay on the price instead of each starting at 0%.
        mode: scale === "log" ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal,
      },
      timeScale: { borderColor: gridColor, rightOffset: 4, minBarSpacing: 0.2 },
    });
    chartRef.current = chart;
    const t = (i: number) => data.dates[i]! as Time;
    const line = (vals: (number | null)[]) =>
      vals.flatMap((v, i) => (v == null ? [] : [{ time: t(i), value: r2(v) }]));

    let main: ISeriesApi<SeriesType>;
    if (type === "candles" || type === "bars") {
      main =
        type === "candles"
          ? chart.addSeries(CandlestickSeries, {
              upColor: UP,
              downColor: DOWN,
              wickUpColor: UP,
              wickDownColor: DOWN,
              borderVisible: false,
            })
          : chart.addSeries(BarSeries, { upColor: UP, downColor: DOWN });
      main.setData(
        data.dates.map((_, i) => ({
          time: t(i),
          open: px.o[i]!,
          high: px.h[i]!,
          low: px.l[i]!,
          close: px.c[i]!,
        })),
      );
    } else {
      const color = theme.palette.primary.main;
      main =
        type === "line"
          ? chart.addSeries(LineSeries, { color, lineWidth: 2 })
          : chart.addSeries(AreaSeries, {
              lineColor: color,
              topColor: `${color}66`,
              bottomColor: `${color}05`,
              lineWidth: 2,
            });
      main.setData(data.dates.map((_, i) => ({ time: t(i), value: px.c[i]! })));
    }
    main.applyOptions({
      priceFormat: {
        type: "custom",
        minMove: 0.01,
        formatter: (p: number) =>
          scale === "percent"
            ? `${p >= base.current ? "+" : ""}${((p / base.current - 1) * 100).toFixed(1)}%`
            : `$${p.toFixed(2)}`,
      },
    });
    mainRef.current = main;
    markersRef.current = createSeriesMarkers(main, []);

    const overlayOpts = (color: string, dashed = false) => ({
      color,
      lineWidth: 1 as const,
      lineStyle: dashed ? LineStyle.Dashed : LineStyle.Solid,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });
    for (const o of OVERLAYS) {
      if (!overlays.includes(o.id)) continue;
      if (o.id === "bbands") {
        chart.addSeries(LineSeries, overlayOpts(o.color, true)).setData(line(ind.bbUpper));
        chart.addSeries(LineSeries, overlayOpts(o.color, true)).setData(line(ind.bbLower));
      } else {
        chart.addSeries(LineSeries, overlayOpts(o.color)).setData(line(ind[o.id]));
      }
    }

    if (lowers.includes("volume")) {
      const vol = chart.addSeries(HistogramSeries, {
        priceScaleId: "vol",
        priceFormat: { type: "volume" },
        priceLineVisible: false,
        lastValueVisible: false,
      });
      vol.priceScale().applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
      vol.setData(
        data.dates.map((_, i) => ({
          time: t(i),
          value: data.v[i]!,
          color: (px.c[i]! >= px.o[i]! ? UP : DOWN) + "80",
        })),
      );
    }
    let pane = 0;
    if (lowers.includes("rsi")) {
      pane++;
      const s = chart.addSeries(
        LineSeries,
        {
          color: theme.palette.info.main,
          lineWidth: 1,
          priceFormat: { type: "price", precision: 0, minMove: 1 },
        },
        pane,
      );
      s.setData(line(ind.rsi));
      for (const level of [70, 30])
        s.createPriceLine({
          price: level,
          color: text,
          lineStyle: LineStyle.Dashed,
          lineWidth: 1,
          axisLabelVisible: true,
          title: level === 70 ? "rose fast" : "fell fast",
        });
    }
    if (lowers.includes("macd")) {
      pane++;
      chart
        .addSeries(HistogramSeries, { priceLineVisible: false, lastValueVisible: false }, pane)
        .setData(
          ind.macdHist.flatMap((v, i) =>
            v == null ? [] : [{ time: t(i), value: r2(v), color: (v >= 0 ? UP : DOWN) + "99" }],
          ),
        );
      chart
        .addSeries(
          LineSeries,
          { ...overlayOpts(theme.palette.primary.main), lastValueVisible: true },
          pane,
        )
        .setData(line(ind.macd));
      chart.addSeries(LineSeries, overlayOpts("#FF9500"), pane).setData(line(ind.macdSignal));
    }
    const panes = chart.panes();
    panes[0]?.setStretchFactor(3);
    for (let p = 1; p < panes.length; p++) panes[p]!.setStretchFactor(1);
    if (scale !== "normal")
      for (let p = 1; p < panes.length; p++)
        panes[p]!.priceScale("right").applyOptions({ mode: PriceScaleMode.Normal });

    chart.timeScale().setVisibleRange({
      from: windowRef.current.from as Time,
      to: windowRef.current.to as Time,
    });

    chart.subscribeCrosshairMove((p) => {
      setHover(p.time == null ? null : (idx.get(timeToDate(p.time)) ?? null));
    });
    let timer: ReturnType<typeof setTimeout> | undefined;
    chart.timeScale().subscribeVisibleTimeRangeChange((r) => {
      if (!r) return;
      const w = { from: timeToDate(r.from), to: timeToDate(r.to) };
      windowRef.current = w;
      const first = indexOnOrAfter(data.dates, w.from);
      if (first >= 0) base.current = px.c[first]!;
      clearTimeout(timer);
      timer = setTimeout(() => {
        setShown(w);
        onWindowRef.current?.(w);
      }, 120);
    });
    chart.subscribeClick((p) => {
      if (!measureOnRef.current || p.time == null) return;
      const i = idx.get(timeToDate(p.time));
      if (i == null) return;
      setMeasure((m) => (m.length === 1 ? [m[0]!, i].sort((a, b) => a - b) : [i]));
    });

    return () => {
      clearTimeout(timer);
      chart.remove();
      chartRef.current = null;
      mainRef.current = null;
      markersRef.current = null;
    };
  }, [data, px, ind, idx, type, scale, overlays, lowers, bg, text, gridColor, theme]);

  // Show a window asked for from outside (a past period, a what-if).
  useEffect(() => {
    if (!focus || !chartRef.current) return;
    windowRef.current = { from: focus.from, to: focus.to };
    setQuick(null);
    chartRef.current
      .timeScale()
      .setVisibleRange({ from: focus.from as Time, to: focus.to as Time });
  }, [focus]);

  // Markers: your notes above the bars, the measure tool's A and B below.
  useEffect(() => {
    const noteMarks = (notes ?? [])
      .filter((n) => idx.has(n.date))
      .map((n) => ({
        time: n.date as Time,
        position: "aboveBar" as const,
        shape: "circle" as const,
        color: theme.palette.info.light,
        text: n.text.length > 24 ? `${n.text.slice(0, 22)}…` : n.text,
      }));
    const measureMarks = measure.map((i, k) => ({
      time: data.dates[i]! as Time,
      position: "belowBar" as const,
      shape: "arrowUp" as const,
      color: theme.palette.warning.main,
      text: k === 0 ? "A" : "B",
    }));
    markersRef.current?.setMarkers(
      [...noteMarks, ...measureMarks].sort((a, b) => (String(a.time) < String(b.time) ? -1 : 1)),
    );
  }, [measure, notes, idx, data.dates, theme, type, scale, overlays, lowers, basis]);

  // Price alerts as dashed lines across the chart.
  useEffect(() => {
    const main = mainRef.current;
    if (!main) return;
    const lines = (alerts ?? [])
      .filter((a) => a.status === "active" && (a.kind ?? "price") === "price" && a.price > 0)
      .map((a) =>
        main.createPriceLine({
          price: a.price,
          color: theme.palette.warning.main,
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: `Alert ${a.direction}`,
        }),
      );
    return () => {
      if (mainRef.current === main) for (const l of lines) main.removePriceLine(l);
    };
  }, [alerts, theme, type, scale, overlays, lowers, basis, data]);

  const goQuick = (id: QuickId) => {
    const w = quickWindow(data.dates, id);
    setQuick(id);
    windowRef.current = w;
    chartRef.current?.timeScale().setVisibleRange({ from: w.from as Time, to: w.to as Time });
  };
  const goDates = (w: DateWindow) => {
    if (!w.from || !w.to || w.from >= w.to) return;
    setQuick(null);
    windowRef.current = w;
    chartRef.current?.timeScale().setVisibleRange({ from: w.from as Time, to: w.to as Time });
  };

  const toggle = <T,>(list: T[], v: T) =>
    list.includes(v) ? list.filter((x) => x !== v) : [...list, v];

  // Readout: the hovered day, or the last day on screen.
  const lastShown = Math.max(0, indexOnOrBefore(data.dates, shown.to));
  const i = hover ?? lastShown;
  const prev = i > 0 ? px.c[i - 1]! : null;
  const dayChange = prev ? px.c[i]! / prev - 1 : null;
  const val = (a: (number | null)[]) => (a[i] == null ? "—" : money(a[i]));

  const mA = measure[0];
  const mB = measure[1];
  const measured =
    mA != null && mB != null
      ? {
          change: px.c[mB]! / px.c[mA]! - 1,
          dollars: px.c[mB]! - px.c[mA]!,
          days: Math.round(
            (Date.parse(data.dates[mB]!) - Date.parse(data.dates[mA]!)) / 86_400_000,
          ),
          bars: mB - mA,
          spy: changeBetween(data.spy, mA, mB),
        }
      : null;

  const heights = 440 + lowers.filter((l) => l !== "volume").length * 140;

  return (
    <Stack spacing={1.5}>
      {/* Toolbar */}
      <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap", alignItems: "center" }}>
        <ToggleButtonGroup size="small" exclusive value={quick} aria-label="Quick range">
          {QUICK.map((q) => (
            <ToggleButton key={q.id} value={q.id} onClick={() => goQuick(q.id)} sx={{ px: 1.25 }}>
              {q.label}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        <TextField
          type="date"
          size="small"
          label="From"
          value={shown.from}
          onChange={(e) => goDates({ from: e.target.value, to: shown.to })}
          slotProps={{
            inputLabel: { shrink: true },
            htmlInput: { min: data.dates[0], max: data.dates.at(-1) },
          }}
          sx={{ width: 160 }}
        />
        <TextField
          type="date"
          size="small"
          label="To"
          value={shown.to > data.dates.at(-1)! ? data.dates.at(-1)! : shown.to}
          onChange={(e) => goDates({ from: shown.from, to: e.target.value })}
          slotProps={{
            inputLabel: { shrink: true },
            htmlInput: { min: data.dates[0], max: data.dates.at(-1) },
          }}
          sx={{ width: 160 }}
        />
        <Box sx={{ flexGrow: 1 }} />
        <Tooltip title="Click two days on the chart to see how much the price changed between them.">
          <Button
            size="small"
            variant={measureOn ? "contained" : "outlined"}
            startIcon={<StraightenIcon />}
            onClick={() => {
              setMeasureOn((m) => !m);
              setMeasure([]);
            }}
          >
            Measure
          </Button>
        </Tooltip>
      </Stack>
      <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap", alignItems: "center" }}>
        <ToggleButtonGroup
          size="small"
          exclusive
          value={type}
          onChange={(_, v: ChartType | null) => v && setType(v)}
          aria-label="Chart type"
        >
          <ToggleButton value="candles">
            <Term k="candlestick">Candles</Term>
          </ToggleButton>
          <ToggleButton value="bars">
            <Term k="ohlc">Bars</Term>
          </ToggleButton>
          <ToggleButton value="line">Line</ToggleButton>
          <ToggleButton value="area">Area</ToggleButton>
        </ToggleButtonGroup>
        <ToggleButtonGroup
          size="small"
          exclusive
          value={scale}
          onChange={(_, v: Scale | null) => v && setScale(v)}
          aria-label="Price scale"
        >
          <ToggleButton value="normal">$</ToggleButton>
          <ToggleButton value="log">
            <Term k="logScale">Log</Term>
          </ToggleButton>
          <ToggleButton value="percent">
            <Term k="percentScale">%</Term>
          </ToggleButton>
        </ToggleButtonGroup>
        <ToggleButtonGroup
          size="small"
          exclusive
          value={basis}
          onChange={(_, v: Basis | null) => v && setBasis(v)}
          aria-label="Prices"
        >
          <ToggleButton value="traded">
            <Term k="splitAdjusted">As traded</Term>
          </ToggleButton>
          <ToggleButton value="total">
            <Term k="adjustedPrice">With dividends</Term>
          </ToggleButton>
        </ToggleButtonGroup>
      </Stack>
      <Stack direction="row" sx={{ gap: 0.75, flexWrap: "wrap", alignItems: "center" }}>
        <Typography variant="caption" color="text.secondary" sx={{ mr: 0.5 }}>
          On the price:
        </Typography>
        {OVERLAYS.map((o) => {
          const sel = overlays.includes(o.id);
          return (
            <Tooltip key={o.id} title={o.what}>
              <Chip
                size="small"
                label={o.label}
                variant={sel ? "filled" : "outlined"}
                onClick={() => setOverlays((l) => toggle(l, o.id))}
                sx={sel ? { bgcolor: `${o.color}33`, borderColor: o.color, color: o.color } : {}}
              />
            </Tooltip>
          );
        })}
        <Typography variant="caption" color="text.secondary" sx={{ ml: 1.5, mr: 0.5 }}>
          Below:
        </Typography>
        {LOWERS.map((o) => {
          const sel = lowers.includes(o.id);
          return (
            <Tooltip key={o.id} title={o.what}>
              <Chip
                size="small"
                label={o.label}
                color={sel ? "primary" : "default"}
                variant={sel ? "filled" : "outlined"}
                onClick={() => setLowers((l) => toggle(l, o.id))}
              />
            </Tooltip>
          );
        })}
      </Stack>

      {/* Chart with a crosshair readout in the corner */}
      <Box sx={{ position: "relative", width: "100%", height: heights }}>
        <Box
          ref={box}
          sx={{ position: "absolute", inset: 0, cursor: measureOn ? "crosshair" : "default" }}
        />
        <ChartSignatureOverlay top={10} right={78} />
        <Box
          sx={{
            position: "absolute",
            top: 6,
            left: 8,
            zIndex: 3,
            pointerEvents: "none",
            fontSize: 12,
            lineHeight: 1.5,
            ...FIGURE,
            bgcolor: `${bg}cc`,
            px: 0.75,
            borderRadius: 1,
          }}
        >
          <Box component="span" sx={{ fontWeight: 700, mr: 1 }}>
            {data.symbol} · {day(data.dates[i])}
          </Box>
          O {money(px.o[i])} H {money(px.h[i])} L {money(px.l[i])} C{" "}
          <Box
            component="span"
            sx={{ color: dayChange == null ? undefined : dayChange >= 0 ? UP : DOWN }}
          >
            {money(px.c[i])} ({signedPct(dayChange, 2)})
          </Box>{" "}
          · Vol {fmtVol(data.v[i] ?? 0)}
          <Box>
            {OVERLAYS.filter((o) => overlays.includes(o.id) && o.id !== "bbands").map((o) => (
              <Box key={o.id} component="span" sx={{ color: o.color, mr: 1.5 }}>
                {o.label} {val(ind[o.id as Exclude<Overlay, "bbands">])}
              </Box>
            ))}
            {overlays.includes("bbands") && (
              <Box component="span" sx={{ color: "#30B0C7", mr: 1.5 }}>
                Bands {val(ind.bbLower)}–{val(ind.bbUpper)}
              </Box>
            )}
            {lowers.includes("rsi") && (
              <Box component="span" sx={{ color: theme.palette.info.main, mr: 1.5 }}>
                RSI {ind.rsi[i] == null ? "—" : Math.round(ind.rsi[i]!)}
              </Box>
            )}
          </Box>
        </Box>
      </Box>

      {measureOn && (
        <Box
          sx={{
            border: 1,
            borderColor: "warning.main",
            borderRadius: 1,
            px: 2,
            py: 1,
          }}
        >
          {measured ? (
            <Typography variant="body2">
              From <b>{day(data.dates[mA!])}</b> ({money(px.c[mA!])}) to{" "}
              <b>{day(data.dates[mB!])}</b> ({money(px.c[mB!])}):{" "}
              <Box
                component="b"
                sx={{ color: measured.change >= 0 ? "success.main" : "error.main" }}
              >
                {signedPct(measured.change)}
              </Box>{" "}
              ({measured.dollars >= 0 ? "+" : ""}
              {money(measured.dollars)} a share) over {int(measured.days)} days ({measured.bars}{" "}
              trading days). The S&amp;P 500 did {signedPct(measured.spy)} over the same days. Click
              again to start a new measurement.
            </Typography>
          ) : (
            <Typography variant="body2" color="text.secondary">
              {measure.length === 0
                ? "Click the first day on the chart."
                : `First day: ${day(data.dates[measure[0]!])}. Now click the second day.`}
            </Typography>
          )}
        </Box>
      )}
      <Typography variant="caption" color="text.secondary">
        Drag to move through time, scroll or pinch to zoom, drag the price axis to stretch it,
        double-click the axis to reset. Point at any day for its{" "}
        <Term k="ohlc">open, high, low and close</Term>.{" "}
        {basis === "traded"
          ? "Prices are as traded, with stock splits taken out, like most trading apps."
          : "Prices also take out dividends, the way this app's rules and returns count them, so older prices look a little lower than they were quoted."}
      </Typography>
    </Stack>
  );
}

/** Index range of a window, clamped to the data. */
export function windowIndexes(dates: readonly string[], w: DateWindow): [number, number] {
  const a = indexOnOrAfter(dates, w.from);
  const b = indexOnOrBefore(dates, w.to);
  return [a < 0 ? dates.length - 1 : a, b < 0 ? 0 : b];
}

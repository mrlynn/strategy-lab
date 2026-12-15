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
import Alert from "@mui/material/Alert";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import StraightenIcon from "@mui/icons-material/Straighten";
import NorthEastIcon from "@mui/icons-material/NorthEast";
import HorizontalRuleIcon from "@mui/icons-material/HorizontalRule";
import FormatLineSpacingIcon from "@mui/icons-material/FormatLineSpacing";
import {
  adx,
  atr,
  bbands,
  donchian,
  ema,
  macd,
  obv,
  parabolicSar,
  rsi,
  sma,
  stochastic,
  supertrend,
} from "@strategy-lab/engine";
import {
  DRAWING_COLORS,
  DRAWING_KINDS,
  fibPrices,
  lineValueAt,
  type ChartDrawing,
  type DrawingKind,
  type DrawingPoint,
} from "@strategy-lab/shared";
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
  type IPriceLine,
  type ISeriesApi,
  type MouseEventParams,
  type ISeriesMarkersPluginApi,
  type SeriesType,
  type Time,
} from "lightweight-charts";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { saveAnyAlert } from "@/app/stocks/watch-actions";
import {
  editDrawing,
  removeAllDrawings,
  removeDrawing,
  saveDrawing,
} from "@/app/stocks/drawing-actions";
import { Term } from "@/components/Term";
import { DrawingList } from "./DrawingList";
import {
  DOWN,
  LOWERS,
  OVERLAYS,
  UP,
  readSavedIndicators,
  saveIndicators,
  type Lower,
  type Overlay,
} from "./indicators";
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
const NO_DRAWINGS: ChartDrawing[] = [];
/** Overlays that are a single average line, read out by name. */
type AvgId = "sma20" | "sma50" | "sma200" | "ema20";
const AVG_IDS: readonly Overlay[] = ["sma20", "sma50", "sma200", "ema20"];
/** How close, in pixels, a click must be to a day's high, low, open or close to snap to it. */
const SNAP_PX = 14;
const SHORT_TOOL: Record<DrawingKind, string> = { trend: "Trend", level: "Level", fib: "Fib" };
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
  drawings: savedDrawings = NO_DRAWINGS,
}: {
  data: ChartData;
  /** Lines you drew on this stock, saved per ticker. */
  drawings?: ChartDrawing[];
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
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const mainRef = useRef<ISeriesApi<SeriesType> | null>(null);
  const markersRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null);
  const priceFormatRef = useRef<{
    type: "custom";
    minMove: number;
    formatter: (p: number) => string;
  } | null>(null);
  const placePointRef = useRef<(pt: DrawingPoint) => void>(() => {});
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
  const [prefsReady, setPrefsReady] = useState(false);
  const [quick, setQuick] = useState<QuickId | null>("1y");
  const [shown, setShown] = useState<DateWindow>(windowRef.current);
  const [hover, setHover] = useState<number | null>(null);
  const [measureOn, setMeasureOn] = useState(false);
  const [measure, setMeasure] = useState<number[]>([]);
  measureOnRef.current = measureOn;

  // Drawing tools. The chart keeps its own copy of the drawings so saving one
  // doesn't reload the page.
  const [drawings, setDrawings] = useState<ChartDrawing[]>(savedDrawings);
  /** Ids saved or deleted here, so a page refresh that started earlier can't undo them. */
  const addedHere = useRef(new Set<string>());
  const deletedHere = useRef(new Set<string>());
  const drawingsOf = useRef(data.symbol);
  useEffect(() => {
    if (drawingsOf.current !== data.symbol) {
      drawingsOf.current = data.symbol;
      addedHere.current.clear();
      deletedHere.current.clear();
      setDrawings(savedDrawings);
      return;
    }
    setDrawings((local) => {
      const server = new Set(savedDrawings.map((d) => d.id));
      const mine = new Set(local.map((d) => d.id));
      return [
        ...local.filter(
          (d) => d.id.startsWith("new-") || server.has(d.id) || addedHere.current.has(d.id),
        ),
        ...savedDrawings.filter((d) => !mine.has(d.id) && !deletedHere.current.has(d.id)),
      ];
    });
  }, [savedDrawings, data.symbol]);
  const [tool, setTool] = useState<DrawingKind | null>(null);
  const [firstPoint, setFirstPoint] = useState<DrawingPoint | null>(null);
  const [preview, setPreview] = useState<DrawingPoint | null>(null);
  const [snap, setSnap] = useState(true);
  const [hideDrawings, setHideDrawings] = useState(false);
  const [drawError, setDrawError] = useState<string | null>(null);
  /** Bumped each time the chart is rebuilt, so drawings are put back on it. */
  const [gen, setGen] = useState(0);
  const toolRef = useRef(tool);
  toolRef.current = tool;
  const firstRef = useRef(firstPoint);
  firstRef.current = firstPoint;
  const snapRef = useRef(snap);
  snapRef.current = snap;

  // Remember which indicators you like, across stocks and visits.
  useEffect(() => {
    const saved = readSavedIndicators();
    if (saved) {
      setOverlays(saved.overlays);
      setLowers(saved.lowers);
    }
    setPrefsReady(true);
  }, []);
  useEffect(() => {
    if (prefsReady) saveIndicators(overlays, lowers);
  }, [overlays, lowers, prefsReady]);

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
      ...(() => {
        const dc = donchian(px.h, px.l, 20);
        const st = supertrend(px.h, px.l, px.c, 10, 3);
        const ps = parabolicSar(px.h, px.l, px.c);
        const so = stochastic(px.h, px.l, px.c, 14, 3, 3);
        const ad = adx(px.h, px.l, px.c, 14);
        return {
          dcUpper: dc.upper,
          dcMid: dc.middle,
          dcLower: dc.lower,
          st: st.value,
          stUp: st.up,
          psar: ps.value,
          psarUp: ps.up,
          stochK: so.k,
          stochD: so.d,
          adx: ad.adx,
          plusDi: ad.plusDi,
          minusDi: ad.minusDi,
          atr: atr(px.h, px.l, px.c, 14),
          obv: obv(px.c, data.v),
        };
      })(),
    };
  }, [px, data.v]);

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
    const priceFormat = {
      type: "custom" as const,
      minMove: 0.01,
      formatter: (p: number) =>
        scale === "percent"
          ? `${p >= base.current ? "+" : ""}${((p / base.current - 1) * 100).toFixed(1)}%`
          : `$${p.toFixed(2)}`,
    };
    main.applyOptions({ priceFormat });
    priceFormatRef.current = priceFormat;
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
      } else if (o.id === "donchian") {
        chart.addSeries(LineSeries, overlayOpts(o.color)).setData(line(ind.dcUpper));
        chart.addSeries(LineSeries, overlayOpts(o.color, true)).setData(line(ind.dcMid));
        chart.addSeries(LineSeries, overlayOpts(o.color)).setData(line(ind.dcLower));
      } else if (o.id === "supertrend") {
        // Two series with gaps, so the jump on a flip isn't drawn as a line.
        for (const isUp of [true, false])
          chart
            .addSeries(LineSeries, { ...overlayOpts(isUp ? UP : DOWN), lineWidth: 2 })
            .setData(
              ind.st.map((v, i) =>
                v == null || ind.stUp[i] !== isUp ? { time: t(i) } : { time: t(i), value: r2(v) },
              ),
            );
      } else if (o.id === "psar") {
        chart
          .addSeries(LineSeries, {
            ...overlayOpts(o.color),
            lineVisible: false,
            pointMarkersVisible: true,
            pointMarkersRadius: 1.5,
          })
          .setData(
            ind.psar.flatMap((v, i) =>
              v == null ? [] : [{ time: t(i), value: r2(v), color: ind.psarUp[i] ? UP : DOWN }],
            ),
          );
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
    const guide = (s: ISeriesApi<"Line">, price: number, title: string) =>
      s.createPriceLine({
        price,
        color: text,
        lineStyle: LineStyle.Dashed,
        lineWidth: 1,
        axisLabelVisible: true,
        title,
      });
    if (lowers.includes("stoch")) {
      pane++;
      const k = chart.addSeries(
        LineSeries,
        {
          color: theme.palette.info.main,
          lineWidth: 1,
          priceFormat: { type: "price", precision: 0, minMove: 1 },
        },
        pane,
      );
      k.setData(line(ind.stochK));
      chart.addSeries(LineSeries, overlayOpts("#FF9500"), pane).setData(line(ind.stochD));
      guide(k, 80, "stretched up");
      guide(k, 20, "stretched down");
    }
    if (lowers.includes("adx")) {
      pane++;
      const a = chart.addSeries(
        LineSeries,
        {
          color: "#FF9500",
          lineWidth: 2,
          priceFormat: { type: "price", precision: 0, minMove: 1 },
        },
        pane,
      );
      a.setData(line(ind.adx));
      chart.addSeries(LineSeries, overlayOpts(UP), pane).setData(line(ind.plusDi));
      chart.addSeries(LineSeries, overlayOpts(DOWN), pane).setData(line(ind.minusDi));
      guide(a, 25, "trending");
    }
    if (lowers.includes("atr")) {
      pane++;
      chart
        .addSeries(
          LineSeries,
          {
            color: "#BF5AF2",
            lineWidth: 1,
            priceFormat: {
              type: "custom",
              minMove: 0.01,
              formatter: (p: number) => `$${p.toFixed(2)}`,
            },
          },
          pane,
        )
        .setData(line(ind.atr));
    }
    if (lowers.includes("obv")) {
      pane++;
      chart
        .addSeries(
          LineSeries,
          { color: "#30B0C7", lineWidth: 1, priceFormat: { type: "volume" } },
          pane,
        )
        .setData(ind.obv.flatMap((v, i) => (v == null ? [] : [{ time: t(i), value: v }])));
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

    /** The day and price under the pointer, as traded, snapped to the bar if close. */
    const pointAt = (p: MouseEventParams<Time>): DrawingPoint | null => {
      if (!p.point || p.logical == null || (p.paneIndex ?? 0) !== 0) return null;
      const i = Math.min(data.dates.length - 1, Math.max(0, Math.round(p.logical)));
      const raw = main.coordinateToPrice(p.point.y);
      if (raw == null) return null;
      let price: number = raw;
      if (!(price > 0)) return null;
      if (snapRef.current) {
        let best: number | null = null;
        let bestPx = SNAP_PX;
        for (const v of [px.h[i]!, px.l[i]!, px.o[i]!, px.c[i]!]) {
          const y = main.priceToCoordinate(v);
          if (y != null && Math.abs(y - p.point.y) <= bestPx) {
            bestPx = Math.abs(y - p.point.y);
            best = v;
          }
        }
        if (best != null) price = best;
      }
      const f = basis === "total" ? data.divFactor[i]! : 1;
      return { date: data.dates[i]!, price: Math.round((price / f) * 10000) / 10000 };
    };
    chart.subscribeCrosshairMove((p) => {
      setHover(p.time == null ? null : (idx.get(timeToDate(p.time)) ?? null));
      if (toolRef.current && firstRef.current) {
        const pt = pointAt(p);
        // Redrawing the preview fires another crosshair event: only change on a real move.
        if (pt)
          setPreview((prev) =>
            prev && prev.date === pt.date && prev.price === pt.price ? prev : pt,
          );
      }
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
      if (toolRef.current) {
        const pt = pointAt(p);
        if (pt) placePointRef.current(pt);
        return;
      }
      if (!measureOnRef.current || p.time == null) return;
      const i = idx.get(timeToDate(p.time));
      if (i == null) return;
      setMeasure((m) => (m.length === 1 ? [m[0]!, i].sort((a, b) => a - b) : [i]));
    });

    setGen((g) => g + 1);

    return () => {
      clearTimeout(timer);
      chart.remove();
      chartRef.current = null;
      mainRef.current = null;
      markersRef.current = null;
    };
  }, [data, px, ind, idx, type, scale, overlays, lowers, bg, text, gridColor, theme, basis]);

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

  // Your drawings, plus the one being drawn, on the chart.
  useEffect(() => {
    const chart = chartRef.current;
    const main = mainRef.current;
    if (!chart || !main) return;
    const last = data.dates.length - 1;
    const at = (pt: DrawingPoint) => {
      const i = Math.min(last, Math.max(0, indexOnOrAfter(data.dates, pt.date)));
      const f = basis === "total" ? data.divFactor[i]! : 1;
      return { i, price: r2(pt.price * f) };
    };
    const shown: ChartDrawing[] = hideDrawings ? [] : [...drawings];
    if (tool && firstPoint && preview && DRAWING_KINDS[tool].points === 2)
      shown.push({
        id: "draft",
        kind: tool,
        points: [firstPoint, preview].sort((a, b) => (a.date < b.date ? -1 : 1)),
        extend: false,
        color: DRAWING_COLORS[drawings.length % DRAWING_COLORS.length]!,
      });
    const series: ISeriesApi<"Line">[] = [];
    const priceLines: IPriceLine[] = [];
    const lineOpts = (color: string, width: 1 | 2, style = LineStyle.Solid) => ({
      color,
      lineWidth: width,
      lineStyle: style,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
      // Drawings never stretch the price axis.
      autoscaleInfoProvider: () => null,
    });
    for (const d of shown) {
      const draft = d.id === "draft";
      if (d.kind === "level") {
        priceLines.push(
          main.createPriceLine({
            price: at(d.points[0]!).price,
            color: d.color,
            lineWidth: 2,
            lineStyle: LineStyle.Solid,
            axisLabelVisible: true,
            title: d.label ?? "",
          }),
        );
        continue;
      }
      const a = at(d.points[0]!);
      const b = at(d.points[1]!);
      if (d.kind === "trend") {
        const pts = [{ time: data.dates[a.i]! as Time, value: a.price }];
        if (b.i > a.i) pts.push({ time: data.dates[b.i]! as Time, value: b.price });
        if (d.extend !== false && b.i > a.i && b.i < last)
          pts.push({
            time: data.dates[last]! as Time,
            value: r2(lineValueAt(a.i, a.price, b.i, b.price, last, scale === "log")),
          });
        const s = chart.addSeries(LineSeries, {
          ...lineOpts(d.color, 2, draft ? LineStyle.Dashed : LineStyle.Solid),
          pointMarkersVisible: true,
          pointMarkersRadius: 3,
        });
        s.setData(pts);
        series.push(s);
        continue;
      }
      // Fibonacci: the move itself, then a line per level from the start to today.
      const move = chart.addSeries(LineSeries, lineOpts(d.color, 1, LineStyle.Dotted));
      move.setData(
        b.i > a.i
          ? [
              { time: data.dates[a.i]! as Time, value: a.price },
              { time: data.dates[b.i]! as Time, value: b.price },
            ]
          : [{ time: data.dates[a.i]! as Time, value: b.price }],
      );
      series.push(move);
      // Levels use the stored (as traded) prices, then convert like everything else.
      const fa = basis === "total" ? data.divFactor[a.i]! : 1;
      for (const f of fibPrices(d.points[0]!.price, d.points[1]!.price)) {
        const s = chart.addSeries(LineSeries, {
          ...lineOpts(
            d.color,
            1,
            f.level === 0 || f.level === 1 ? LineStyle.Solid : LineStyle.Dashed,
          ),
          lastValueVisible: !draft,
          title: `${(f.level * 100).toFixed(1)}%`,
          ...(priceFormatRef.current ? { priceFormat: priceFormatRef.current } : {}),
        });
        const v = r2(f.price * fa);
        s.setData(
          a.i < last
            ? [
                { time: data.dates[a.i]! as Time, value: v },
                { time: data.dates[last]! as Time, value: v },
              ]
            : [{ time: data.dates[last]! as Time, value: v }],
        );
        series.push(s);
      }
    }
    return () => {
      if (chartRef.current !== chart) return;
      for (const s of series) chart.removeSeries(s);
      for (const l of priceLines) main.removePriceLine(l);
    };
  }, [gen, drawings, hideDrawings, tool, firstPoint, preview, basis, scale, data]);

  const stopDrawing = useCallback(() => {
    setTool(null);
    setFirstPoint(null);
    setPreview(null);
  }, []);

  // Esc puts the pencil down.
  useEffect(() => {
    if (!tool) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && stopDrawing();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tool, stopDrawing]);

  const addDrawing = async (d: Omit<ChartDrawing, "id">) => {
    const tempId = `new-${Date.now()}`;
    setDrawings((list) => [...list, { ...d, id: tempId }]);
    setDrawError(null);
    try {
      const r = await saveDrawing(data.symbol, d);
      if (r.ok && deletedHere.current.has(tempId)) {
        // Deleted while it was still saving.
        deletedHere.current.add(r.id);
        void removeDrawing(r.id);
      } else if (r.ok) {
        addedHere.current.add(r.id);
        setDrawings((list) => list.map((x) => (x.id === tempId ? { ...x, id: r.id } : x)));
      } else {
        setDrawings((list) => list.filter((x) => x.id !== tempId));
        setDrawError(r.error);
      }
    } catch {
      setDrawings((list) => list.filter((x) => x.id !== tempId));
      setDrawError("Couldn't save that line. Is the database running?");
    }
  };

  placePointRef.current = (pt: DrawingPoint) => {
    if (!tool) return;
    const color = DRAWING_COLORS[drawings.length % DRAWING_COLORS.length]!;
    if (DRAWING_KINDS[tool].points === 1) {
      void addDrawing({ kind: tool, points: [pt], color });
      stopDrawing();
      return;
    }
    if (!firstPoint) {
      setFirstPoint(pt);
      setPreview(pt);
      return;
    }
    if (firstPoint.date === pt.date && tool === "trend") return; // needs two different days
    const points = [firstPoint, pt].sort((a, b) => (a.date < b.date ? -1 : 1));
    // Fibonacci keeps the click order: start of the move, then its end.
    void addDrawing({
      kind: tool,
      points: tool === "fib" ? [firstPoint, pt] : points,
      ...(tool === "trend" ? { extend: true } : {}),
      color,
    });
    stopDrawing();
  };

  const patchDrawing = (
    id: string,
    patch: { label?: string; color?: string; extend?: boolean },
  ) => {
    setDrawings((list) =>
      list.map((d) => {
        if (d.id !== id) return d;
        const next = { ...d, ...patch };
        if (patch.label === "") delete next.label;
        return next;
      }),
    );
    if (!id.startsWith("new-")) void editDrawing(id, patch);
  };
  const deleteDrawing = (id: string) => {
    deletedHere.current.add(id);
    setDrawings((list) => list.filter((d) => d.id !== id));
    if (!id.startsWith("new-")) void removeDrawing(id);
  };
  const clearAll = () => {
    for (const d of drawings) deletedHere.current.add(d.id);
    setDrawings([]);
    void removeAllDrawings(data.symbol);
  };
  const alertAt = async (price: number): Promise<string | null> => {
    const lastClose = data.c.at(-1)!;
    const direction = price >= lastClose ? "above" : "below";
    const r = await saveAnyAlert({
      symbol: data.symbol,
      kind: "price",
      direction,
      price,
      when: "live",
      afterDate: data.dates.at(-1)!,
      note: "From a line on the chart",
    });
    if (!r.ok) return r.error;
    router.refresh();
    return `Done: you'll get a pop-up when ${data.symbol} trades ${direction === "above" ? "at or above" : "at or below"} ${money(price)}.`;
  };

  const pickTool = (k: DrawingKind | null) => {
    setFirstPoint(null);
    setPreview(null);
    setTool(k);
    if (k) {
      setMeasureOn(false);
      setMeasure([]);
    }
  };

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
        <ToggleButtonGroup
          size="small"
          exclusive
          value={tool}
          onChange={(_, v: DrawingKind | null) => pickTool(v)}
          aria-label="Draw on the chart"
        >
          {(
            [
              ["trend", <NorthEastIcon key="i" fontSize="small" />],
              ["level", <HorizontalRuleIcon key="i" fontSize="small" />],
              ["fib", <FormatLineSpacingIcon key="i" fontSize="small" />],
            ] as const
          ).map(([k, icon]) => (
            <Tooltip
              key={k}
              describeChild
              title={`${DRAWING_KINDS[k].what} ${DRAWING_KINDS[k].how}`}
            >
              <ToggleButton value={k} sx={{ gap: 0.5, px: 1.25 }}>
                {icon}
                {SHORT_TOOL[k]}
              </ToggleButton>
            </Tooltip>
          ))}
        </ToggleButtonGroup>
        <Tooltip title="Click two days on the chart to see how much the price changed between them.">
          <Button
            size="small"
            variant={measureOn ? "contained" : "outlined"}
            startIcon={<StraightenIcon />}
            onClick={() => {
              setMeasureOn((m) => !m);
              setMeasure([]);
              stopDrawing();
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
            <Tooltip key={o.id} title={<IndicatorTip def={o} />}>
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
            <Tooltip key={o.id} title={<IndicatorTip def={o} />}>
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
          sx={{
            position: "absolute",
            inset: 0,
            cursor: measureOn || tool ? "crosshair" : "default",
          }}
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
            {OVERLAYS.filter((o) => overlays.includes(o.id) && AVG_IDS.includes(o.id)).map((o) => (
              <Box key={o.id} component="span" sx={{ color: o.color, mr: 1.5 }}>
                {o.label} {val(ind[o.id as AvgId])}
              </Box>
            ))}
            {overlays.includes("bbands") && (
              <Box component="span" sx={{ color: "#30B0C7", mr: 1.5 }}>
                Bands {val(ind.bbLower)}–{val(ind.bbUpper)}
              </Box>
            )}
            {overlays.includes("donchian") && (
              <Box component="span" sx={{ color: "#8E8E93", mr: 1.5 }}>
                20-day range {val(ind.dcLower)}–{val(ind.dcUpper)}
              </Box>
            )}
            {overlays.includes("supertrend") && ind.st[i] != null && (
              <Box component="span" sx={{ color: ind.stUp[i] ? UP : DOWN, mr: 1.5 }}>
                Supertrend {money(ind.st[i])} ({ind.stUp[i] ? "up" : "down"})
              </Box>
            )}
            {overlays.includes("psar") && ind.psar[i] != null && (
              <Box component="span" sx={{ color: ind.psarUp[i] ? UP : DOWN, mr: 1.5 }}>
                SAR {money(ind.psar[i])}
              </Box>
            )}
            {lowers.includes("rsi") && (
              <Box component="span" sx={{ color: theme.palette.info.main, mr: 1.5 }}>
                RSI {ind.rsi[i] == null ? "—" : Math.round(ind.rsi[i]!)}
              </Box>
            )}
            {lowers.includes("stoch") && (
              <Box component="span" sx={{ color: theme.palette.info.main, mr: 1.5 }}>
                Stoch {ind.stochK[i] == null ? "—" : Math.round(ind.stochK[i]!)}
              </Box>
            )}
            {lowers.includes("adx") && (
              <Box component="span" sx={{ color: "#FF9500", mr: 1.5 }}>
                ADX {ind.adx[i] == null ? "—" : Math.round(ind.adx[i]!)}
                {ind.plusDi[i] != null &&
                  (ind.plusDi[i]! >= ind.minusDi[i]! ? " (push up)" : " (push down)")}
              </Box>
            )}
            {lowers.includes("atr") && (
              <Box component="span" sx={{ color: "#BF5AF2", mr: 1.5 }}>
                ATR {val(ind.atr)}
              </Box>
            )}
          </Box>
        </Box>
      </Box>

      {tool && (
        <Alert
          severity="info"
          variant="outlined"
          sx={{ py: 0 }}
          action={
            <Stack direction="row" sx={{ alignItems: "center" }}>
              <Tooltip title="Clicks jump to the nearest high, low, open or close of that day, so lines sit exactly on the price.">
                <FormControlLabel
                  control={
                    <Checkbox
                      size="small"
                      checked={snap}
                      onChange={(e) => setSnap(e.target.checked)}
                    />
                  }
                  label={<Typography variant="body2">Snap to prices</Typography>}
                />
              </Tooltip>
              <Button size="small" color="inherit" onClick={stopDrawing}>
                Cancel
              </Button>
            </Stack>
          }
        >
          <b>{DRAWING_KINDS[tool].label}:</b>{" "}
          {firstPoint
            ? `First point: ${money(firstPoint.price)} on ${day(firstPoint.date)}. Now click the second point.`
            : DRAWING_KINDS[tool].how}{" "}
          Esc to cancel.
        </Alert>
      )}
      {drawError && (
        <Alert severity="error" onClose={() => setDrawError(null)}>
          {drawError}
        </Alert>
      )}
      <DrawingList
        drawings={drawings}
        hidden={hideDrawings}
        onToggleHidden={() => setHideDrawings((h) => !h)}
        onEdit={patchDrawing}
        onDelete={deleteDrawing}
        onClear={clearAll}
        onAlert={alertAt}
      />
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
        Drag to move through time, scroll or pinch to zoom, use the drawing tools to mark lines
        (they&apos;re saved for {data.symbol}), drag the price axis to stretch it, double-click the
        axis to reset. Point at any day for its <Term k="ohlc">open, high, low and close</Term>.{" "}
        {basis === "traded"
          ? "Prices are as traded, with stock splits taken out, like most trading apps."
          : "Prices also take out dividends, the way this app's rules and returns count them, so older prices look a little lower than they were quoted."}
      </Typography>
    </Stack>
  );
}

/** Tooltip for an indicator chip: what it is, how people read it, and a glossary link. */
function IndicatorTip({
  def,
}: {
  def: { label: string; term: string; what: string; read?: string };
}) {
  return (
    <Box sx={{ p: 0.25, maxWidth: 320 }}>
      <Typography variant="body2">{def.what}</Typography>
      {def.read && (
        <Typography variant="body2" sx={{ mt: 0.75, opacity: 0.85 }}>
          {def.read}
        </Typography>
      )}
      <Typography variant="caption" sx={{ display: "block", mt: 0.75, opacity: 0.75 }}>
        Click to turn it on or off.
      </Typography>
    </Box>
  );
}

/** Index range of a window, clamped to the data. */
export function windowIndexes(dates: readonly string[], w: DateWindow): [number, number] {
  const a = indexOnOrAfter(dates, w.from);
  const b = indexOnOrBefore(dates, w.to);
  return [a < 0 ? dates.length - 1 : a, b < 0 ? 0 : b];
}

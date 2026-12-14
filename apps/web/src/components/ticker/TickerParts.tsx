"use client";

import Box from "@mui/material/Box";
import { FIGURE } from "@/fonts";
import Typography from "@mui/material/Typography";
import type { LiveFeedStatus, LiveQuote } from "@strategy-lab/shared";
import NextLink from "next/link";
import { memo, type ReactNode } from "react";
import { StockLogo } from "@/components/stocks/StockLogo";
import type { Flash } from "./useLiveTicker";
import {
  arrowFor,
  bothZones,
  fmtPct,
  fmtPrice,
  localWhen,
  nyWhen,
  quoteSentence,
  shortDay,
  toneFor,
} from "./format";

const UP = "var(--mui-palette-success-main)";
const DOWN = "var(--mui-palette-error-main)";
const FLAT = "var(--mui-palette-text-secondary)";

/**
 * A tiny chart of the trading day: one point every 5 minutes from the opening
 * bell (left edge) to the close (right edge), with a dotted line at yesterday's
 * close. Above the line it's green, below it red, like most broker apps.
 */
export const DaySpark = memo(function DaySpark({
  q,
  width = 44,
  height = 16,
}: {
  q: LiveQuote;
  width?: number;
  height?: number;
}) {
  const pts = q.spark
    .map((v, i) => (v == null ? null : ([i, v] as const)))
    .filter((p): p is readonly [number, number] => p != null);
  if (pts.length < 2 || q.spark.length < 2) return <Box sx={{ width, flex: "none" }} aria-hidden />;
  const values = pts.map((p) => p[1]);
  const base = q.prevClose ?? values[0]!;
  const min = Math.min(base, ...values);
  const max = Math.max(base, ...values);
  const span = max - min || Math.max(1e-6, max * 0.001);
  const pad = 1.5;
  const x = (i: number) => pad + (i / (q.spark.length - 1)) * (width - 2 * pad);
  const y = (v: number) => pad + (1 - (v - min) / span) * (height - 2 * pad);
  const line = pts
    .map(([i, v], k) => `${k ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`)
    .join("");
  const last = pts.at(-1)!;
  const color = last[1] > base ? UP : last[1] < base ? DOWN : FLAT;
  const area = `${line}L${x(last[0]).toFixed(1)},${y(base).toFixed(1)}L${x(pts[0]![0]).toFixed(1)},${y(base).toFixed(1)}Z`;
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden
      focusable="false"
      style={{ display: "block", flex: "none", overflow: "visible" }}
    >
      <line
        x1={0}
        x2={width}
        y1={y(base)}
        y2={y(base)}
        stroke={FLAT}
        strokeOpacity={0.45}
        strokeWidth={0.75}
        strokeDasharray="1.5 2"
      />
      <path d={area} fill={color} fillOpacity={0.12} />
      <path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth={1.25}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <circle cx={x(last[0])} cy={y(last[1])} r={1.6} fill={color} />
    </svg>
  );
});

/** Price text that lights up for a moment when it changes. */
function Flashing({
  flash,
  children,
  show,
}: {
  flash?: Flash;
  children: ReactNode;
  show: boolean;
}) {
  return (
    <Box
      component="span"
      key={show && flash ? flash.n : "still"}
      className={show && flash ? `tk-flash-${flash.dir}` : undefined}
      sx={{ borderRadius: 0.75, px: 0.375, mx: -0.375 }}
    >
      {children}
    </Box>
  );
}

/** Pre-market / after-hours tag after the day's price. */
function ExtTag({ q, flash, showFlash }: { q: LiveQuote; flash?: Flash; showFlash: boolean }) {
  const e = q.ext!;
  return (
    <Box
      component="span"
      sx={{
        display: "inline-flex",
        alignItems: "center",
        gap: 0.5,
        pl: 0.75,
        ml: 0.25,
        borderLeft: 1,
        borderColor: "divider",
        color: "text.secondary",
        fontSize: 11.5,
      }}
    >
      <Box
        component="span"
        sx={{
          fontSize: 9.5,
          fontWeight: 700,
          letterSpacing: 0.4,
          px: 0.5,
          py: 0.125,
          borderRadius: 0.75,
          bgcolor: "action.selected",
          color: "text.secondary",
        }}
      >
        {e.kind === "pre" ? "PRE" : "AH"}
      </Box>
      <Flashing flash={flash} show={showFlash}>
        {fmtPrice(e.price)}
      </Flashing>
      <Box component="span" sx={{ color: toneFor(e.changePct) }}>
        {fmtPct(e.changePct, true)}
      </Box>
    </Box>
  );
}

/** One stock in the scrolling strip. */
export const QuoteItem = memo(function QuoteItem({
  symbol,
  q,
  hidden,
  live,
  chart,
  flash,
  showFlash,
  onFocus,
}: {
  symbol: string;
  q: LiveQuote | undefined;
  hidden: boolean;
  live: boolean;
  chart: boolean;
  flash?: Flash;
  showFlash: boolean;
  onFocus?: (el: HTMLElement) => void;
}) {
  const label = quoteSentence(q, symbol, live);
  const ch = q?.changePct ?? null;
  return (
    <Box
      component={NextLink}
      href={`/stocks/${encodeURIComponent(symbol)}`}
      prefetch={false}
      aria-label={hidden ? undefined : label}
      aria-hidden={hidden || undefined}
      tabIndex={hidden ? -1 : undefined}
      title={label}
      onFocus={(e: React.FocusEvent<HTMLElement>) => onFocus?.(e.currentTarget)}
      sx={{
        display: "inline-flex",
        alignItems: "center",
        height: "100%",
        gap: 0.75,
        px: 1.5,
        color: "text.primary",
        textDecoration: "none",
        whiteSpace: "nowrap",
        fontSize: 12.5,
        ...FIGURE,
        borderRadius: 1,
        position: "relative",
        transition: "background-color 120ms",
        "&:hover, &:focus-visible": { bgcolor: "action.hover" },
        "&:focus-visible": {
          outline: "2px solid",
          outlineColor: "primary.main",
          outlineOffset: -2,
        },
        // Hairline between stocks.
        "&::after": {
          content: '""',
          position: "absolute",
          right: 0,
          top: "30%",
          bottom: "30%",
          width: "1px",
          bgcolor: "divider",
        },
      }}
    >
      <StockLogo symbol={symbol} size={18} />
      <Box component="b" sx={{ fontWeight: 650, letterSpacing: 0.2 }}>
        {symbol}
      </Box>
      {!q || q.price == null ? (
        <Box component="span" sx={{ color: "text.secondary" }}>
          getting prices…
        </Box>
      ) : (
        <>
          <Flashing flash={q.ext ? undefined : flash} show={showFlash}>
            {fmtPrice(q.price)}
          </Flashing>
          <Box component="span" sx={{ color: toneFor(ch), fontWeight: 500 }}>
            {arrowFor(ch)} {ch == null ? "" : fmtPct(ch)}
          </Box>
          {chart && q.spark.some((v) => v != null) && <DaySpark q={q} />}
          {q.ext && <ExtTag q={q} flash={flash} showFlash={showFlash} />}
        </>
      )}
    </Box>
  );
});

const DOT: Record<string, string> = {
  live: "success.main",
  open: "success.main",
  ext: "warning.main",
  closed: "text.disabled",
  off: "text.disabled",
};

/** The little coloured dot + word at the left of the strip. */
export function MarketDot({ tone, pulse }: { tone: string; pulse: boolean }) {
  return (
    <Box
      component="span"
      aria-hidden
      sx={{
        position: "relative",
        width: 8,
        height: 8,
        borderRadius: "50%",
        bgcolor: DOT[tone],
        flex: "none",
        ...(pulse && {
          "&::after": {
            content: '""',
            position: "absolute",
            inset: -3,
            borderRadius: "50%",
            border: "2px solid",
            borderColor: DOT[tone],
            animation: "tkPulse 2s ease-out infinite",
          },
          "@keyframes tkPulse": {
            from: { transform: "scale(0.6)", opacity: 0.8 },
            to: { transform: "scale(1.6)", opacity: 0 },
          },
          "@media (prefers-reduced-motion: reduce)": {
            "&::after": { animation: "none", opacity: 0 },
          },
        }),
      }}
    />
  );
}

/** Everything the market badge's tooltip says, in plain language. */
export function StatusExplainer({
  status,
  connected,
  live,
  noKeys,
  asOf,
}: {
  status: LiveFeedStatus | null;
  connected: boolean;
  live: boolean;
  noKeys: boolean;
  asOf: string | null;
}) {
  const lines: ReactNode[] = [];
  let title = "Closing prices";
  if (!live || !status || status.noKeys) {
    lines.push(
      asOf
        ? `These are closing prices from the last trading day (${shortDay(asOf)}). They update each evening after the market closes. The % is the change from the day before.`
        : "Closing prices from the last trading day. They update each evening.",
    );
    if (noKeys || status?.noKeys)
      lines.push(
        "For live prices during the day, add your free Alpaca keys (or a free Finnhub key) to .env.local. See Settings › Price ticker.",
      );
    else if (!live) lines.push("Live prices are switched off in Settings › Price ticker.");
    else if (!status) lines.push("Connecting to live prices…");
  } else {
    const closeAt = status.phase === "open" ? status.nextChangeAt : null;
    switch (status.phase) {
      case "open":
        title = status.mode === "live" ? "Live prices" : "Market open";
        lines.push(
          status.mode === "live"
            ? "The stock market is open. Prices change as trades happen, and flash green or red when they move."
            : `The stock market is open. Prices refresh about every ${status.pollSeconds ?? 15} seconds.`,
        );
        if (closeAt) lines.push(`It closes at ${bothZones(closeAt)}.`);
        lines.push(
          "The % is the change since yesterday's close; the little chart is today so far.",
        );
        break;
      case "pre":
        title = "Pre-market trading";
        lines.push(
          `Regular trading starts at ${bothZones(status.nextChangeAt)}. Until then each stock shows yesterday's close, and a PRE tag shows where it's trading early.`,
          "Early trading is thin, so those prices can jump around more than usual.",
        );
        break;
      case "after":
        title = "After-hours trading";
        lines.push(
          "Regular trading has ended for the day. Each stock shows today's close, and an AH tag shows trades since then (until 8 PM New York time).",
        );
        break;
      default:
        title = "Market closed";
        lines.push(
          `Prices are from the close on ${shortDay(status.sessionDay)}. The market opens again ${localWhen(status.nextOpenAt)}${localWhen(status.nextOpenAt).endsWith(nyWhen(status.nextOpenAt)) ? "" : ` your time (${nyWhen(status.nextOpenAt)} in New York)`}.`,
        );
    }
    lines.push(
      "Live prices come free from IEX, one US stock exchange, through your Alpaca account. Because it's one exchange, a price can be a few cents off the official one. The official closing price replaces it after the evening download.",
    );
    if (!connected) lines.push("Lost the connection to the app's server. Trying again…");
    if (status.problem) lines.push(status.problem);
  }
  return (
    <Box sx={{ maxWidth: 320, py: 0.5 }}>
      <Typography variant="subtitle2" sx={{ fontWeight: 650, mb: 0.5 }}>
        {title}
      </Typography>
      {lines.map((l, i) => (
        <Typography key={i} variant="caption" component="p" sx={{ mb: 0.5, lineHeight: 1.45 }}>
          {l}
        </Typography>
      ))}
    </Box>
  );
}

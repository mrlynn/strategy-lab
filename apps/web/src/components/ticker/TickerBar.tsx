"use client";

import PauseIcon from "@mui/icons-material/Pause";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import SettingsIcon from "@mui/icons-material/SettingsOutlined";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import NextLink from "next/link";
import { useLayoutEffect, useRef, useState } from "react";
import type { TickerItem, TickerStripData } from "@/lib/ticker";
import { StockLogo } from "@/components/stocks/StockLogo";

const UP = "success.main";
const DOWN = "error.main";
/** Each half of the loop holds at least this many entries so short lists still fill the bar. */
const MIN_PER_COPY = 12;

const shortDay = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

function price(x: number) {
  return x.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: x < 1 ? 4 : 2,
  });
}

function Item({ item, hidden }: { item: TickerItem; hidden: boolean }) {
  const ch = item.dayChange;
  const color = ch == null ? "text.secondary" : ch >= 0 ? UP : DOWN;
  const arrow = ch == null ? "" : ch > 0 ? "▲" : ch < 0 ? "▼" : "•";
  const label =
    item.close == null
      ? `${item.symbol}: prices still downloading`
      : `${item.symbol} closed at $${price(item.close)}` +
        (ch == null
          ? ""
          : `, ${ch >= 0 ? "up" : "down"} ${Math.abs(ch * 100).toFixed(2)}% on the day`);
  return (
    <Box
      component={NextLink}
      href={`/stocks/${encodeURIComponent(item.symbol)}`}
      aria-label={hidden ? undefined : label}
      aria-hidden={hidden || undefined}
      tabIndex={hidden ? -1 : undefined}
      title={label}
      sx={{
        display: "inline-flex",
        alignItems: "center",
        height: "100%",
        gap: 0.75,
        px: 1.75,
        color: "text.primary",
        textDecoration: "none",
        whiteSpace: "nowrap",
        fontSize: 12.5,
        fontVariantNumeric: "tabular-nums",
        borderRadius: 1,
        transition: "background-color 120ms",
        "&:hover, &:focus-visible": { bgcolor: "action.hover" },
        "& b": { fontWeight: 600 },
      }}
    >
      <StockLogo symbol={item.symbol} size={18} />
      <b>{item.symbol}</b>
      {item.close == null ? (
        <Box component="span" sx={{ color: "text.secondary" }}>
          getting prices…
        </Box>
      ) : (
        <>
          <span>{price(item.close)}</span>
          <Box component="span" sx={{ color }}>
            {arrow} {ch == null ? "" : `${Math.abs(ch * 100).toFixed(2)}%`}
          </Box>
        </>
      )}
    </Box>
  );
}

/**
 * A news-style ticker. The list is drawn twice side by side and slid left by
 * exactly one copy's width, so the loop is seamless. Hover or focus pauses it;
 * the pause button does too (for anyone who finds motion distracting), and with
 * "reduce motion" switched on in the operating system it doesn't move at all.
 */
export function TickerBar({ items, asOf, pxPerSec }: TickerStripData) {
  const [paused, setPaused] = useState(false);
  const [seconds, setSeconds] = useState(items.length * 3);
  const copyRef = useRef<HTMLDivElement>(null);
  const reps = Math.max(1, Math.ceil(MIN_PER_COPY / items.length));
  const copy = Array.from({ length: reps }, () => items).flat();

  useLayoutEffect(() => {
    const el = copyRef.current;
    if (!el) return;
    const measure = () => setSeconds(Math.max(10, el.scrollWidth / pxPerSec));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [pxPerSec, items]);

  return (
    <Box
      component="section"
      aria-label="Price ticker"
      sx={(t) => ({
        display: "flex",
        alignItems: "stretch",
        height: 34,
        position: "sticky",
        top: { xs: 52, md: 0 },
        zIndex: t.zIndex.appBar - 1,
        // Frosted, like a toolbar: the page scrolls softly underneath it.
        bgcolor: "rgba(245, 245, 247, 0.78)",
        backdropFilter: "saturate(180%) blur(20px)",
        borderBottom: `1px solid ${t.vars!.palette.divider}`,
        ...t.applyStyles("dark", { bgcolor: "rgba(22, 22, 24, 0.78)" }),
        "@keyframes tickerScroll": {
          from: { transform: "translateX(0)" },
          to: { transform: "translateX(-50%)" },
        },
      })}
    >
      <Tooltip
        title={
          asOf
            ? `These are closing prices from the last trading day (${shortDay(asOf)}), not live prices. They update each evening after the market closes. The % is the change from the day before.`
            : "Closing prices from the last trading day, not live. They update each evening."
        }
      >
        <Typography
          component="span"
          variant="caption"
          sx={{
            display: "flex",
            alignItems: "center",
            px: 1.5,
            color: "text.secondary",
            whiteSpace: "nowrap",
            fontWeight: 500,
            cursor: "help",
          }}
        >
          {asOf ? `As of close ${shortDay(asOf)}` : "As of last close"}
        </Typography>
      </Tooltip>
      <Box
        sx={{
          flex: 1,
          overflow: "hidden",
          position: "relative",
          "&:hover .ticker-track, &:focus-within .ticker-track": {
            animationPlayState: "paused",
          },
          "@media (prefers-reduced-motion: reduce)": {
            overflowX: "auto",
            scrollbarWidth: "none",
            "& .ticker-track": { animation: "none" },
            "& .ticker-dup": { display: "none" },
          },
        }}
      >
        <Box
          className="ticker-track"
          sx={{
            display: "flex",
            alignItems: "center",
            height: "100%",
            width: "max-content",
            animation: `tickerScroll ${seconds}s linear infinite`,
            animationPlayState: paused ? "paused" : "running",
          }}
        >
          <Box ref={copyRef} sx={{ display: "flex", height: "100%" }}>
            {copy.map((item, i) => (
              <Item key={`a${i}`} item={item} hidden={i >= items.length} />
            ))}
          </Box>
          <Box className="ticker-dup" aria-hidden sx={{ display: "flex", height: "100%" }}>
            {copy.map((item, i) => (
              <Item key={`b${i}`} item={item} hidden />
            ))}
          </Box>
        </Box>
      </Box>
      <Box sx={{ display: "flex", alignItems: "center", gap: 0.25, px: 0.5 }}>
        <Tooltip title={paused ? "Start scrolling" : "Pause scrolling"}>
          <IconButton
            size="small"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? "Start the ticker scrolling" : "Pause the ticker"}
            aria-pressed={paused}
          >
            {paused ? <PlayArrowIcon fontSize="small" /> : <PauseIcon fontSize="small" />}
          </IconButton>
        </Tooltip>
        <Tooltip title="Choose which stocks the ticker shows">
          <IconButton
            size="small"
            component={NextLink}
            href="/settings/ticker"
            aria-label="Ticker settings"
          >
            <SettingsIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      </Box>
    </Box>
  );
}

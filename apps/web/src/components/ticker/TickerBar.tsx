"use client";

import PauseIcon from "@mui/icons-material/Pause";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import SettingsIcon from "@mui/icons-material/SettingsOutlined";
import TableRowsIcon from "@mui/icons-material/TableRowsOutlined";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import GlobalStyles from "@mui/material/GlobalStyles";
import IconButton from "@mui/material/IconButton";
import Popover from "@mui/material/Popover";
import Tooltip from "@mui/material/Tooltip";
import useMediaQuery from "@mui/material/useMediaQuery";
import type { LiveQuote } from "@strategy-lab/shared";
import NextLink from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AllPrices } from "./AllPrices";
import { MarketDot, QuoteItem, StatusExplainer } from "./TickerParts";
import { badgeFor, shortDay } from "./format";
import { useLiveTicker } from "./useLiveTicker";

export interface TickerBarProps {
  symbols: string[];
  /** Last stored closes, shown until live prices arrive (or if there are none). */
  initial: LiveQuote[];
  asOf: string | null;
  pxPerSec: number;
  live: boolean;
  flash: boolean;
  chart: boolean;
  noKeys: boolean;
}

const FLASH_CSS = {
  "@keyframes tkFlashUp": {
    "0%": { backgroundColor: "rgba(var(--mui-palette-success-mainChannel) / 0.32)" },
    "100%": { backgroundColor: "rgba(var(--mui-palette-success-mainChannel) / 0)" },
  },
  "@keyframes tkFlashDown": {
    "0%": { backgroundColor: "rgba(var(--mui-palette-error-mainChannel) / 0.32)" },
    "100%": { backgroundColor: "rgba(var(--mui-palette-error-mainChannel) / 0)" },
  },
  ".tk-flash-up": { animation: "tkFlashUp 1s cubic-bezier(0.2, 0, 0, 1)" },
  ".tk-flash-down": { animation: "tkFlashDown 1s cubic-bezier(0.2, 0, 0, 1)" },
  "@media (prefers-reduced-motion: reduce)": {
    ".tk-flash-up, .tk-flash-down": { animation: "none" },
  },
} as const;

/**
 * The price strip across the top of every page.
 *
 * Prices stream in from the server while the market trades; the strip glides
 * by with a frame-by-frame animation (so prices can change width without the
 * loop jumping), eases to a stop when you hover, focus or press pause, and
 * stands still for anyone whose computer asks for reduced motion. The table
 * button shows every price at once, which is also the easy way in for
 * keyboards and screen readers.
 */
export function TickerBar({
  symbols,
  initial,
  asOf,
  pxPerSec,
  live,
  flash,
  chart,
  noKeys,
}: TickerBarProps) {
  const { quotes, status, connected, flashes } = useLiveTicker(symbols, initial, live);
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)", { noSsr: true });
  const [paused, setPaused] = useState(false);
  const [tableAnchor, setTableAnchor] = useState<HTMLElement | null>(null);
  const [reps, setReps] = useState(1);
  const [announce, setAnnounce] = useState("");
  const [, setClock] = useState(0);

  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const copyRef = useRef<HTMLDivElement>(null);
  const offset = useRef(0);
  const velocity = useRef(0);
  const copyWidth = useRef(0);
  const holding = useRef(0); // hover + focus inside
  const pausedRef = useRef(false);
  useEffect(() => {
    pausedRef.current = paused || tableAnchor != null;
  }, [paused, tableAnchor]);

  const showFlash = flash && !reduced;
  const copy = Array.from({ length: reps }, () => symbols).flat();

  // Keep the copy at least as wide as the strip so the loop never shows a gap.
  useLayoutEffect(() => {
    const vp = viewportRef.current;
    const el = copyRef.current;
    if (!vp || !el) return;
    const measure = () => {
      copyWidth.current = el.scrollWidth;
      const per = el.scrollWidth / Math.max(1, reps);
      const need = Math.max(1, Math.ceil((vp.clientWidth + 1) / Math.max(1, per)));
      if (need !== reps) setReps(need);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    ro.observe(vp);
    return () => ro.disconnect();
  }, [reps, symbols.length]);

  // The glide: a steady pixels-per-second pace, easing in and out of pauses.
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    if (reduced) {
      track.style.transform = "";
      return;
    }
    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const target = pausedRef.current || holding.current > 0 ? 0 : pxPerSec;
      velocity.current += (target - velocity.current) * Math.min(1, dt * 5);
      if (Math.abs(velocity.current) < 0.05 && target === 0) velocity.current = 0;
      const w = copyWidth.current;
      if (w > 0) {
        offset.current = (offset.current + velocity.current * dt) % w;
        track.style.transform = `translate3d(${-offset.current.toFixed(2)}px, 0, 0)`;
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [pxPerSec, reduced]);

  // Tell screen readers when the market opens or closes (never every price).
  const lastPhase = useRef<string | null>(null);
  useEffect(() => {
    const p = status?.phase ?? null;
    if (p && lastPhase.current && p !== lastPhase.current) {
      setAnnounce(
        p === "open"
          ? "The stock market just opened. Ticker prices are live."
          : p === "after"
            ? "The stock market just closed for the day."
            : p === "pre"
              ? "Pre-market trading has started."
              : "After-hours trading has ended.",
      );
    }
    lastPhase.current = p;
  }, [status?.phase]);

  // Re-render once a minute so "opens at …" text stays right.
  useEffect(() => {
    const t = setInterval(() => setClock((c) => c + 1), 60_000);
    return () => clearInterval(t);
  }, []);

  /** Keyboard focus on a stock: slide it into view (the strip is paused while focused). */
  const reveal = (el: HTMLElement) => {
    if (reduced) {
      el.scrollIntoView({ block: "nearest", inline: "nearest" });
      return;
    }
    offset.current = Math.max(0, el.offsetLeft - 48);
    velocity.current = 0;
  };

  const badge = badgeFor(status, connected, live);
  const isLive = badge.tone === "live" || (status?.mode === "live" && status.phase !== "closed");
  const footer =
    badge.tone === "off"
      ? asOf
        ? `Closing prices from ${shortDay(asOf)}.`
        : "Closing prices from the last trading day."
      : status?.phase === "open" && status.mode === "live"
        ? "Live from IEX through Alpaca. Can differ from the official price by a few cents."
        : status?.phase === "closed"
          ? `Closing prices from ${shortDay(status.sessionDay)}.`
          : "Prices from IEX through Alpaca, refreshed through the day.";

  return (
    <Box
      component="section"
      aria-label="Price ticker"
      sx={(t) => ({
        display: "flex",
        alignItems: "stretch",
        height: 36,
        position: "sticky",
        top: { xs: 52, md: 0 },
        zIndex: t.zIndex.appBar - 1,
        // Frosted, like a toolbar: the page scrolls softly underneath it.
        bgcolor: "rgba(245, 245, 247, 0.8)",
        backdropFilter: "saturate(180%) blur(20px)",
        borderBottom: `1px solid ${t.vars!.palette.divider}`,
        ...t.applyStyles("dark", { bgcolor: "rgba(22, 22, 24, 0.8)" }),
      })}
    >
      <GlobalStyles styles={FLASH_CSS} />
      <Box
        aria-live="polite"
        sx={{
          position: "absolute",
          width: 1,
          height: 1,
          overflow: "hidden",
          clip: "rect(0 0 0 0)",
        }}
      >
        {announce}
      </Box>

      <Tooltip
        title={
          <StatusExplainer
            status={status}
            connected={connected}
            live={live}
            noKeys={noKeys}
            asOf={asOf}
          />
        }
        enterDelay={150}
        slotProps={{ tooltip: { sx: { maxWidth: 340 } } }}
      >
        <ButtonBase
          aria-label={`Market status: ${badge.text || (asOf ? `as of close ${shortDay(asOf)}` : "last close")}. More details.`}
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 0.875,
            pl: 1.5,
            pr: 1.25,
            color: "text.secondary",
            whiteSpace: "nowrap",
            fontSize: 12,
            fontWeight: 600,
            cursor: "help",
            borderRight: 1,
            borderColor: "divider",
            "&:focus-visible": {
              outline: "2px solid",
              outlineColor: "primary.main",
              outlineOffset: -2,
            },
          }}
        >
          {badge.tone === "off" ? (
            <span>{asOf ? `As of close ${shortDay(asOf)}` : "As of last close"}</span>
          ) : (
            <>
              <MarketDot tone={badge.tone} pulse={badge.pulse && !reduced} />
              <Box
                component="span"
                sx={{
                  color:
                    badge.tone === "live" || badge.tone === "open"
                      ? "success.main"
                      : badge.tone === "ext"
                        ? "warning.main"
                        : "text.secondary",
                  textTransform: badge.tone === "live" ? "uppercase" : "none",
                  letterSpacing: badge.tone === "live" ? 0.6 : 0,
                  fontSize: badge.tone === "live" ? 11 : 12,
                }}
              >
                {badge.text}
              </Box>
            </>
          )}
        </ButtonBase>
      </Tooltip>

      <Box
        ref={viewportRef}
        onMouseEnter={() => (holding.current += 1)}
        onMouseLeave={() => (holding.current = Math.max(0, holding.current - 1))}
        onFocus={() => (holding.current += 1)}
        onBlur={() => (holding.current = Math.max(0, holding.current - 1))}
        sx={{
          flex: 1,
          minWidth: 0,
          overflow: "hidden",
          position: "relative",
          maskImage:
            "linear-gradient(to right, transparent 0, #000 20px, #000 calc(100% - 28px), transparent 100%)",
          "@media (prefers-reduced-motion: reduce)": {
            overflowX: "auto",
            scrollbarWidth: "none",
            "& .ticker-dup": { display: "none" },
          },
        }}
      >
        <Box
          ref={trackRef}
          sx={{
            display: "flex",
            alignItems: "center",
            height: "100%",
            width: "max-content",
            willChange: reduced ? "auto" : "transform",
          }}
        >
          <Box ref={copyRef} sx={{ display: "flex", height: "100%" }}>
            {copy.map((s, i) => (
              <QuoteItem
                key={`a${i}`}
                symbol={s}
                q={quotes[s]}
                hidden={i >= symbols.length}
                live={isLive}
                chart={chart}
                flash={flashes[s]}
                showFlash={showFlash}
                onFocus={reveal}
              />
            ))}
          </Box>
          <Box className="ticker-dup" aria-hidden sx={{ display: "flex", height: "100%" }}>
            {copy.map((s, i) => (
              <QuoteItem
                key={`b${i}`}
                symbol={s}
                q={quotes[s]}
                hidden
                live={isLive}
                chart={chart}
                flash={flashes[s]}
                showFlash={showFlash}
              />
            ))}
          </Box>
        </Box>
      </Box>

      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 0.25,
          px: 0.5,
          borderLeft: 1,
          borderColor: "divider",
        }}
      >
        <Tooltip title="See all prices in a table">
          <IconButton
            size="small"
            aria-label="Show all ticker prices in a table"
            aria-haspopup="dialog"
            aria-expanded={tableAnchor != null}
            onClick={(e) => setTableAnchor(e.currentTarget)}
          >
            <TableRowsIcon fontSize="small" />
          </IconButton>
        </Tooltip>
        {!reduced && (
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
        )}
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

      <Popover
        open={tableAnchor != null}
        anchorEl={tableAnchor}
        onClose={() => setTableAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        slotProps={{
          paper: {
            sx: { mt: 0.75, borderRadius: 2 },
            role: "dialog",
            "aria-label": "Ticker prices",
          },
        }}
      >
        <AllPrices
          symbols={symbols}
          quotes={quotes}
          flashes={flashes}
          chart={chart}
          showFlash={showFlash}
          footer={footer}
        />
      </Popover>
    </Box>
  );
}

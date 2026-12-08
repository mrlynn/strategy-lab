"use client";

import Box from "@mui/material/Box";
import { useState, useSyncExternalStore } from "react";

/** Tickers with no logo this session, so the page stops asking for them. */
const missing = new Set<string>();
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** Soft tints for letter badges, picked by ticker so each stock keeps its colour. */
const TINTS = [
  "#0A84FF",
  "#30B0C7",
  "#34C759",
  "#FF9F0A",
  "#FF375F",
  "#BF5AF2",
  "#5E5CE6",
  "#AC8E68",
];
function tint(symbol: string) {
  let h = 0;
  for (const ch of symbol) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TINTS[h % TINTS.length]!;
}

/**
 * A company's logo on a small rounded tile, like an app icon. Until the logo
 * arrives, and for tickers without one (most funds), it shows the first letter
 * on a tinted tile instead. Logos come from the app's own server, which keeps
 * a copy of each.
 */
export function StockLogo({ symbol, size = 24 }: { symbol: string; size?: number }) {
  const sym = symbol.toUpperCase();
  const gone = useSyncExternalStore(
    subscribe,
    () => missing.has(sym),
    () => false,
  );
  const [loaded, setLoaded] = useState(false);
  const markMissing = () => {
    if (missing.has(sym)) return;
    missing.add(sym);
    listeners.forEach((fn) => fn());
  };
  const radius = `${Math.round(size * 0.24)}px`;
  return (
    <Box
      component="span"
      aria-hidden
      sx={{
        position: "relative",
        display: "inline-flex",
        flexShrink: 0,
        alignItems: "center",
        justifyContent: "center",
        width: size,
        height: size,
        borderRadius: radius,
        overflow: "hidden",
        verticalAlign: "middle",
        bgcolor: loaded ? "transparent" : tint(sym),
        color: "#fff",
        fontSize: Math.round(size * 0.46),
        fontWeight: 700,
        lineHeight: 1,
        letterSpacing: 0,
        userSelect: "none",
      }}
    >
      {!loaded && sym[0]}
      {!gone && (
        <Box
          component="img"
          src={`/api/logos/${encodeURIComponent(sym)}`}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          // The image can finish before React attaches onLoad, so check on mount too.
          ref={(img: HTMLImageElement | null) => {
            if (!img?.complete) return;
            if (img.naturalWidth > 0) setLoaded(true);
            else queueMicrotask(markMissing);
          }}
          onLoad={() => setLoaded(true)}
          onError={markMissing}
          sx={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            opacity: loaded ? 1 : 0,
            transition: "opacity 160ms ease-out",
          }}
        />
      )}
    </Box>
  );
}

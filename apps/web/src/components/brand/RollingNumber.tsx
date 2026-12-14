"use client";

import { keyframes } from "@emotion/react";
import Box from "@mui/material/Box";
import { useEffect, useMemo, useRef, useState } from "react";
import { easeOut, formatFigure, parseFigure, type Figure } from "@/lib/delight";
import { BRAND } from "./brand";
import { easing } from "./motion";
import { prefersReducedMotion, useMountedInBrowser } from "./useDelight";

/** How long a figure takes to count up: long enough to notice, short enough to never wait for. */
export const ROLL_MS = 900;
const PULSE_MS = 1400;

export type Tone = "gain" | "loss";

const srOnly = {
  position: "absolute",
  width: 1,
  height: 1,
  margin: -1,
  padding: 0,
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
  border: 0,
} as const;

const pulse = keyframes`
  0%   { opacity: 0; transform: scale(0.96); }
  22%  { opacity: 1; transform: scale(1); }
  100% { opacity: 0; transform: scale(1.04); }
`;

/**
 * A figure that counts up to its value when it first comes into view, like an
 * instrument settling on a reading, and rolls from old to new when it changes.
 * With `tone`, it then pulses once in mint (a gain) or apricot (a loss).
 *
 * - The final text is always in the page for screen readers, copy and print;
 *   the moving digits are decoration and are hidden from assistive tech.
 * - The box is sized to the final text, so nothing around it shifts.
 * - Numbers already on screen when the page first loads stay put (no flash
 *   from the real value to zero); ones further down roll when scrolled to.
 * - Reduced motion: the value simply appears, with no count and no pulse.
 */
export function RollingNumber({ text, tone }: { text: string; tone?: Tone }) {
  const fig = useMemo(() => parseFigure(text), [text]);
  const browserMount = useMountedInBrowser();
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef<number | null>(null);
  const [display, setDisplay] = useState(() =>
    fig && browserMount && !prefersReducedMotion() ? formatFigure(fig, 0) : text,
  );
  const [pulseKey, setPulseKey] = useState(0);
  const frame = useRef(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduced = prefersReducedMotion();
    const firstTime = shown.current == null;
    const from = shown.current ?? 0;

    const settle = () => {
      setDisplay(text);
      shown.current = fig?.value ?? null;
    };
    const roll = (f: Figure, start: number) => {
      cancelAnimationFrame(frame.current);
      const t0 = performance.now();
      const step = (now: number) => {
        const k = easeOut((now - t0) / ROLL_MS);
        setDisplay(formatFigure(f, start + (f.value - start) * k));
        if (k < 1) frame.current = requestAnimationFrame(step);
        else {
          settle();
          if (tone) setPulseKey((n) => n + 1);
        }
      };
      frame.current = requestAnimationFrame(step);
    };

    if (reduced || !fig) {
      settle();
      return;
    }
    if (!firstTime) {
      // The value changed while on screen: roll from the old reading to the new.
      if (from !== fig.value) roll(fig, from);
      else settle();
      return () => cancelAnimationFrame(frame.current);
    }

    // First time. Hydrated over server HTML and already visible: keep it.
    const r = el.getBoundingClientRect();
    const onScreen = r.bottom > 0 && r.top < window.innerHeight;
    if (!browserMount && onScreen) {
      settle();
      if (tone) setPulseKey(1);
      return;
    }
    setDisplay(formatFigure(fig, 0));
    shown.current = 0;
    if (typeof IntersectionObserver === "undefined") {
      roll(fig, 0);
      return () => cancelAnimationFrame(frame.current);
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          roll(fig, 0);
        }
      },
      { threshold: 0.6 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(frame.current);
      // Not rolled yet (unmounted, or React's development double run): start over.
      if (shown.current === 0) shown.current = null;
    };
    // Re-run only when the figure itself changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  const glow = tone === "loss" ? BRAND.apricot : BRAND.mint;

  return (
    <Box
      component="span"
      ref={ref}
      sx={{
        position: "relative",
        display: "inline-grid",
        verticalAlign: "baseline",
        isolation: "isolate",
      }}
    >
      {/* Reserves the final width so neighbours never move while it counts. */}
      <Box component="span" aria-hidden sx={{ gridArea: "1 / 1", visibility: "hidden" }}>
        {text}
      </Box>
      <Box component="span" aria-hidden sx={{ gridArea: "1 / 1", whiteSpace: "nowrap" }}>
        {display}
      </Box>
      <Box component="span" sx={srOnly}>
        {text}
      </Box>
      {pulseKey > 0 && (
        <Box
          key={pulseKey}
          component="span"
          aria-hidden
          sx={(t) => ({
            position: "absolute",
            inset: "-0.06em -0.3em",
            borderRadius: "0.4em",
            pointerEvents: "none",
            zIndex: -1,
            background: `color-mix(in srgb, ${glow} 34%, transparent)`,
            ...t.applyStyles("dark", {
              background: `color-mix(in srgb, ${glow} 24%, transparent)`,
            }),
            animation: `${pulse} ${PULSE_MS}ms ${easing.enter} both`,
            "@media (prefers-reduced-motion: reduce)": { display: "none" },
          })}
        />
      )}
    </Box>
  );
}

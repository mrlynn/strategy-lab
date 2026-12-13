"use client";

import { keyframes } from "@emotion/react";
import Box from "@mui/material/Box";
import { useId } from "react";
import { duration, easing, loaderDelay } from "./motion";

/**
 * The Strategy Lab mark ("Chart in a Flask"), alive.
 *
 * Same artwork as apps/desktop/assets/icon.svg, cropped to its tile. It can:
 * - sit still (`animation="none"`, the default, identical to the old AppMark);
 * - draw itself in once (`"intro"`): tile settles, the flask is drawn, the
 *   market line traces left to right, the bubble arrives;
 * - "brew" while work is going on (`"brew"`): the bubble lifts off and a new
 *   one forms, small bubbles rise through the neck, and a highlight runs along
 *   the market line;
 * - fill with liquid to show how far a job has got (`progress`, 0 to 100);
 * - respond to hover on an ancestor marked with `LAB_MARK_HOVER` (`hover`).
 *
 * People who ask their system for reduced motion get the still mark, and a
 * slow fade of the bubble in place of movement while something is working.
 */
export type LabMarkAnimation = "none" | "intro" | "brew";

/** Put this class on a link or button to make a `hover` mark react to it. */
export const LAB_MARK_HOVER = "LabMark-hoverRoot";

const INDIGO = "#343369";
const MINT = "#8BD5BA";
const APRICOT = "#F2B18F";
const SHEEN = "#E4F7EF";

const FLASK =
  "M422 258 C438 304 432 334 405 366 L324 452 C277 505 255 547 255 595 C255 666 306 716 377 716 H647 C718 716 769 666 769 595 C769 547 747 505 700 452 L619 366 C592 334 586 304 602 258";
const LIP = "M396 256 H628";
const CHART = "M344 626 L426 562 L503 600 L603 514 L671 550";

/** Liquid surface: an even wave two periods wider than the flask, so it can slide. */
const WAVE = (() => {
  const period = 160;
  let d = `M60 0`;
  for (let x = 60; x < 1000; x += period) {
    d += ` Q${x + period / 4} -16 ${x + period / 2} 0 T${x + period} 0`;
  }
  return `${d} L1000 760 L60 760 Z`;
})();

// Liquid level: bottom of the flask's inside at 0%, just into the neck at 100%.
const LEVEL_EMPTY = 700;
const LEVEL_FULL = 340;

/* ---------- Intro ---------- */
const tileIn = keyframes`
  from { opacity: 0; transform: scale(0.94); }
  to   { opacity: 1; transform: scale(1); }
`;
const drawIn = keyframes`
  0%   { stroke-dashoffset: 1; opacity: 0; }
  12%  { opacity: 1; }
  100% { stroke-dashoffset: 0; opacity: 1; }
`;
const bubbleIn = keyframes`
  from { opacity: 0; transform: scale(0); }
  to   { opacity: 1; transform: scale(1); }
`;

/* ---------- Brewing ---------- */
// The bubble lifts off up the neck and fades; a fresh one forms where it sat.
const bubbleBrew = keyframes`
  0%, 8%  { opacity: 1; transform: translate(0, 0) scale(1); }
  48%     { opacity: 0; transform: translate(-12px, -150px) scale(0.72); }
  49%     { opacity: 0; transform: translate(0, 0) scale(0); }
  74%     { opacity: 1; transform: translate(0, 0) scale(1); }
  100%    { opacity: 1; transform: translate(0, 0) scale(1); }
`;
const fizzA = keyframes`
  0%   { opacity: 0; transform: translate(0, 0) scale(0.5); }
  15%  { opacity: 0.9; }
  80%  { opacity: 0; transform: translate(16px, -225px) scale(1); }
  100% { opacity: 0; transform: translate(16px, -225px) scale(1); }
`;
const fizzB = keyframes`
  0%   { opacity: 0; transform: translate(0, 0) scale(0.5); }
  15%  { opacity: 0.75; }
  80%  { opacity: 0; transform: translate(-38px, -195px) scale(1); }
  100% { opacity: 0; transform: translate(-38px, -195px) scale(1); }
`;
// A short highlight that runs along the market line, like a live price.
const sheenRun = keyframes`
  0%   { stroke-dashoffset: 0.22; opacity: 0; }
  12%  { opacity: 0.95; }
  70%  { opacity: 0.95; }
  86%  { stroke-dashoffset: -1; opacity: 0; }
  100% { stroke-dashoffset: -1; opacity: 0; }
`;
const waveSlide = keyframes`
  from { transform: translateX(0); }
  to   { transform: translateX(-160px); }
`;
const fadeIn = keyframes`
  from { opacity: 0; }
  to   { opacity: 1; }
`;
// Reduced motion: the bubble fades in place instead of moving.
const bubblePulse = keyframes`
  0%, 100% { opacity: 1; }
  50%      { opacity: 0.35; }
`;

export function LabMark({
  size = 28,
  animation = "none",
  hover = false,
  progress,
  delayed = false,
  label,
}: {
  size?: number;
  animation?: LabMarkAnimation;
  /** React to hover/focus on the nearest ancestor with the `LAB_MARK_HOVER` class. */
  hover?: boolean;
  /** 0 to 100: fill the flask to show how far a job has got. */
  progress?: number;
  /** Fade in after a beat, so a load that finishes quickly never flashes it. */
  delayed?: boolean;
  /** Announce it to screen readers as a progress indicator with this name. */
  label?: string;
}) {
  const id = useId().replace(/:/g, "");
  const brewing = animation === "brew";
  const intro = animation === "intro";
  const filling = typeof progress === "number" && Number.isFinite(progress);
  const pct = filling ? Math.min(100, Math.max(0, progress)) : 0;
  const level = LEVEL_EMPTY - (pct / 100) * (LEVEL_EMPTY - LEVEL_FULL);

  const center = { transformBox: "fill-box", transformOrigin: "center" } as const;
  const d = (ms: number) => `${ms}ms`;

  return (
    <Box
      component="svg"
      viewBox="100 100 824 824"
      width={size}
      height={size}
      role={label ? "progressbar" : undefined}
      aria-label={label}
      aria-valuemin={label && filling ? 0 : undefined}
      aria-valuemax={label && filling ? 100 : undefined}
      aria-valuenow={label && filling ? Math.round(pct) : undefined}
      aria-hidden={label ? undefined : true}
      sx={{
        flexShrink: 0,
        display: "block",
        overflow: "visible",
        ...(delayed && {
          animation: `${fadeIn} ${d(duration.micro)} ${easing.enter} ${d(loaderDelay)} both`,
        }),

        "& .lm-tile, & .lm-bubble, & .lm-fizz": center,
        "& .lm-liquid": {
          transform: `translateY(${level}px)`,
          transition: `transform 700ms ${easing.enter}`,
        },
        "& .lm-wave": { animation: `${waveSlide} 3.2s linear infinite` },
        "& .lm-sheen": { opacity: 0 },
        "& .lm-fizz": { opacity: 0 },

        ...(intro && {
          "& .lm-tile": { animation: `${tileIn} 520ms ${easing.enter} backwards` },
          "& .lm-flask": {
            strokeDasharray: "1 2",
            animation: `${drawIn} ${d(duration.draw)} ${easing.draw} 140ms backwards`,
          },
          "& .lm-lip": {
            strokeDasharray: "1 2",
            animation: `${drawIn} 380ms ${easing.draw} 300ms backwards`,
          },
          "& .lm-chart": {
            strokeDasharray: "1 2",
            animation: `${drawIn} 620ms ${easing.enter} 560ms backwards`,
          },
          "& .lm-bubble": {
            animation: `${bubbleIn} 460ms ${easing.pop} 900ms backwards`,
          },
        }),

        ...(brewing && {
          "& .lm-bubble": {
            animation: `${bubbleBrew} ${d(duration.brew)} ${easing.float} infinite`,
          },
          "& .lm-fizz-a": {
            animation: `${fizzA} ${d(duration.brew)} ${easing.float} 700ms infinite`,
          },
          "& .lm-fizz-b": {
            animation: `${fizzB} ${d(duration.brew)} ${easing.float} 1500ms infinite`,
          },
          "& .lm-sheen": {
            strokeDasharray: "0.2 2",
            animation: `${sheenRun} ${d(duration.brew)} ${easing.draw} infinite`,
          },
        }),

        ...(hover &&
          !brewing && {
            "& .lm-bubble": {
              transition: `transform 420ms ${easing.enter}`,
            },
            [`.${LAB_MARK_HOVER}:hover &, .${LAB_MARK_HOVER}:focus-visible &`]: {
              "& .lm-bubble": { transform: "translate(-4px, -34px) scale(1.06)" },
              "& .lm-sheen": {
                strokeDasharray: "0.2 2",
                animation: `${sheenRun} 1100ms ${easing.draw} 60ms 1 both`,
              },
            },
          }),

        "@media (prefers-reduced-motion: reduce)": {
          animation: "none",
          "& .lm-tile, & .lm-flask, & .lm-lip, & .lm-chart": {
            animation: "none",
            strokeDasharray: "none",
          },
          "& .lm-bubble": {
            transform: "none",
            transition: "none",
            animation: brewing ? `${bubblePulse} ${d(duration.brew)} ${easing.float} infinite` : "none",
          },
          "& .lm-fizz, & .lm-sheen": { animation: "none", opacity: 0 },
          [`.${LAB_MARK_HOVER}:hover & .lm-bubble`]: { transform: "none" },
          "& .lm-wave": { animation: "none" },
          "& .lm-liquid": { transition: "none" },
        },
      }}
    >
      {filling && (
        <defs>
          <clipPath id={`lm-in-${id}`}>
            <path d={`${FLASK} Z`} />
          </clipPath>
        </defs>
      )}
      <rect className="lm-tile" x="100" y="100" width="824" height="824" rx="185" fill={INDIGO} />
      {filling && (
        <g clipPath={`url(#lm-in-${id})`}>
          <g className="lm-liquid">
            <path className="lm-wave" d={WAVE} fill={MINT} fillOpacity={0.42} />
          </g>
        </g>
      )}
      <g fill="none" stroke={MINT} strokeWidth={58} strokeLinecap="round" strokeLinejoin="round">
        <path className="lm-flask" d={FLASK} pathLength={1} />
        <path className="lm-lip" d={LIP} pathLength={1} />
        <path className="lm-chart" d={CHART} strokeWidth={34} pathLength={1} />
        <path className="lm-sheen" d={CHART} strokeWidth={34} stroke={SHEEN} pathLength={1} />
      </g>
      <circle className="lm-fizz lm-fizz-a" cx="488" cy="505" r="21" fill={APRICOT} />
      <circle className="lm-fizz lm-fizz-b" cx="598" cy="482" r="15" fill={APRICOT} />
      <circle className="lm-bubble" cx="548" cy="448" r="30" fill={APRICOT} />
    </Box>
  );
}

/**
 * The app's "working on it" indicator: the mark, brewing. Use it for the
 * moments that matter (an answer being written, a chart loading, a backtest
 * running), and keep MUI's small spinner for tiny inline states like "Saving…".
 */
export function LabLoader({
  size = 40,
  label = "Working",
  progress,
  delayed = true,
}: {
  size?: number;
  label?: string;
  progress?: number;
  delayed?: boolean;
}) {
  return (
    <LabMark size={size} animation="brew" progress={progress} delayed={delayed} label={label} />
  );
}

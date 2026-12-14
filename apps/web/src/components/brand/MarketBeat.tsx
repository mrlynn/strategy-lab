"use client";

import { keyframes } from "@emotion/react";
import { FIGURE } from "@/fonts";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useId, useState } from "react";
import { signedPct } from "@/lib/format";
import { BRAND, BUBBLE, CHART_PATH, FLASK_PATH, LIP_PATH } from "./brand";
import { easing } from "./motion";
import { RollingNumber } from "./RollingNumber";
import { useFirstCelebration, useOnFirstView, useReducedMotion } from "./useDelight";

/**
 * The one celebration in the backtest report: when a strategy ends its test
 * period (the years it never saw while being set up) ahead of simply holding
 * the benchmark, the flask fills to the brim and bubbles over, once.
 *
 * It plays the first time you open that run in this browser, and only when the
 * card scrolls into view. After that, and for anyone who asks for reduced
 * motion, the card shows the calm, settled flask.
 */

const BURST_MS = 1700;

// Liquid: from a low level up past the shoulder (the "bubbling over"), then
// settling back to a comfortable two-thirds.
const LEVEL_LOW = 690;
const LEVEL_BRIM = 300;
const LEVEL_REST = 520;

const fillUp = keyframes`
  0%   { transform: translateY(${LEVEL_LOW}px); }
  42%  { transform: translateY(${LEVEL_BRIM}px); }
  58%  { transform: translateY(${LEVEL_BRIM + 18}px); }
  100% { transform: translateY(${LEVEL_REST}px); }
`;
const burst = keyframes`
  0%   { opacity: 0; transform: translate(0, 0) scale(0.3); }
  12%  { opacity: 1; }
  70%  { opacity: 0.9; }
  100% { opacity: 0; transform: translate(var(--dx), var(--dy)) scale(1); }
`;
const glowIn = keyframes`
  0%   { box-shadow: 0 0 0 0 transparent; }
  35%  { box-shadow: 0 0 0 6px var(--mb-ring), 0 10px 40px -8px var(--mb-halo); }
  100% { box-shadow: 0 0 0 1px var(--mb-ring), 0 8px 28px -12px var(--mb-halo); }
`;
const bubbleLift = keyframes`
  0%   { transform: translateY(0); }
  40%  { transform: translateY(-120px); }
  100% { transform: translateY(0); }
`;

/** Where each bubble flies: a loose fan out of the neck, never symmetrical. */
const SPRAY = [
  { dx: -218, dy: -246, r: 32, c: BRAND.mint, at: 560 },
  { dx: -102, dy: -362, r: 23, c: BRAND.apricot, at: 620 },
  { dx: 14, dy: -420, r: 38, c: BRAND.mint, at: 600 },
  { dx: 138, dy: -341, r: 20, c: BRAND.apricot, at: 680 },
  { dx: 246, dy: -218, r: 29, c: BRAND.mint, at: 640 },
  { dx: -297, dy: -102, r: 17, c: BRAND.mint, at: 720 },
  { dx: 312, dy: -87, r: 16, c: BRAND.apricot, at: 760 },
  { dx: -44, dy: -276, r: 14, c: BRAND.apricot, at: 700 },
];

function OverflowingFlask({ play }: { play: boolean }) {
  const id = useId().replace(/:/g, "");
  const center = { transformBox: "fill-box", transformOrigin: "center" } as const;
  return (
    <Box
      component="svg"
      aria-hidden
      viewBox="180 40 664 720"
      sx={{
        width: { xs: 76, sm: 92 },
        height: "auto",
        display: "block",
        overflow: "visible",
        flexShrink: 0,
        "& .mb-liquid": {
          transform: `translateY(${LEVEL_REST}px)`,
          ...(play && { animation: `${fillUp} ${BURST_MS}ms ${easing.float} both` }),
        },
        "& .mb-spray": { opacity: 0 },
        ...(play && {
          "& .mb-spray": {
            ...center,
            opacity: 0,
            animation: `${burst} 1100ms ${easing.enter} var(--at) both`,
          },
          "& .mb-bubble": {
            ...center,
            animation: `${bubbleLift} 900ms ${easing.float} 380ms both`,
          },
        }),
        "@media (prefers-reduced-motion: reduce)": {
          "& .mb-liquid, & .mb-spray, & .mb-bubble": { animation: "none" },
          "& .mb-spray": { opacity: 0 },
        },
      }}
    >
      <defs>
        <clipPath id={`mb-inside-${id}`}>
          <path d={`${FLASK_PATH} Z`} />
        </clipPath>
      </defs>
      <g clipPath={`url(#mb-inside-${id})`}>
        <g className="mb-liquid">
          <rect x={200} y={0} width={640} height={500} fill={BRAND.mint} opacity={0.4} />
        </g>
      </g>
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <g stroke="var(--mb-flask)" strokeWidth={46}>
          <path d={FLASK_PATH} />
          <path d={LIP_PATH} />
        </g>
        <path d={CHART_PATH} stroke="var(--mb-line)" strokeWidth={30} />
      </g>
      <circle
        className="mb-bubble"
        cx={BUBBLE.cx}
        cy={BUBBLE.cy}
        r={BUBBLE.r}
        fill={BRAND.apricot}
      />
      {SPRAY.map((b, i) => (
        <circle
          key={i}
          className="mb-spray"
          cx={512}
          cy={232}
          r={b.r}
          fill={b.c}
          style={
            {
              "--dx": `${b.dx}px`,
              "--dy": `${b.dy}px`,
              "--at": `${b.at}ms`,
            } as React.CSSProperties
          }
        />
      ))}
    </Box>
  );
}

export function MarketBeatCard({
  runId,
  benchmark,
  strategyReturn,
  benchmarkReturn,
}: {
  runId: string;
  benchmark: string;
  strategyReturn: number;
  benchmarkReturn: number;
}) {
  const first = useFirstCelebration(`beat:${runId}`);
  const reduced = useReducedMotion();
  const [inView, setInView] = useState(false);
  const ref = useOnFirstView<HTMLDivElement>(() => setInView(true), 0.5);
  const play = first && inView && !reduced;
  const points = Math.round((strategyReturn - benchmarkReturn) * 1000) / 10;
  const name = benchmark === "SPY" ? "the S&P 500" : `holding ${benchmark}`;

  return (
    <Card
      ref={ref}
      sx={(t) => ({
        position: "relative",
        overflow: "visible",
        "--mb-flask": BRAND.indigo,
        "--mb-line": BRAND.mintDeep,
        "--mb-ring": `color-mix(in srgb, ${BRAND.mint} 70%, transparent)`,
        "--mb-halo": `color-mix(in srgb, ${BRAND.mint} 55%, transparent)`,
        background: `linear-gradient(100deg, color-mix(in srgb, ${BRAND.mint} 14%, transparent), transparent 62%)`,
        boxShadow: "0 0 0 1px var(--mb-ring), 0 8px 28px -12px var(--mb-halo)",
        ...(play && { animation: `${glowIn} ${BURST_MS}ms ${easing.enter} both` }),
        ...t.applyStyles("dark", {
          "--mb-flask": BRAND.indigoLight,
          "--mb-line": BRAND.mint,
          "--mb-ring": `color-mix(in srgb, ${BRAND.mint} 45%, transparent)`,
          "--mb-halo": `color-mix(in srgb, ${BRAND.mint} 30%, transparent)`,
          background: `linear-gradient(100deg, color-mix(in srgb, ${BRAND.mint} 9%, transparent), transparent 62%)`,
          outline: "none",
        }),
      })}
    >
      <CardContent>
        <Stack direction="row" spacing={{ xs: 2, sm: 3 }} sx={{ alignItems: "center" }}>
          {/* Keyed so a first view replays the pour from the start. */}
          <OverflowingFlask key={play ? "play" : "still"} play={play} />
          <Box sx={{ minWidth: 0 }}>
            <Typography
              variant="overline"
              component="p"
              sx={(t) => ({
                color: BRAND.mintInk,
                fontWeight: 700,
                letterSpacing: "0.08em",
                lineHeight: 1.6,
                ...t.applyStyles("dark", { color: BRAND.mint }),
              })}
            >
              Test period
            </Typography>
            <Typography variant="h3" component="h2" data-jump-skip sx={{ mb: 0.5 }}>
              Beat {name} on years it never saw
            </Typography>
            <Typography
              sx={{
                fontSize: "1.125rem",
                fontWeight: 600,
                ...FIGURE,
                letterSpacing: "-0.01em",
              }}
            >
              <RollingNumber text={signedPct(strategyReturn)} tone="gain" />
              <Box component="span" sx={{ color: "text.secondary", fontWeight: 500, mx: 0.75 }}>
                vs
              </Box>
              <RollingNumber text={signedPct(benchmarkReturn)} />
              <Box component="span" sx={{ color: "text.secondary", fontWeight: 500, ml: 1 }}>
                ({points.toFixed(1)} points ahead)
              </Box>
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75, maxWidth: "70ch" }}>
              The test period was kept aside while the rules were set up, so this is the result that
              counts most. It&apos;s still one stretch of history, not a promise: following it on
              Today or in a play-money pot shows whether it keeps up.
            </Typography>
          </Box>
        </Stack>
      </CardContent>
    </Card>
  );
}

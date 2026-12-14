"use client";

import { keyframes } from "@emotion/react";
import Box from "@mui/material/Box";
import { useId } from "react";
import { BRAND, CHART_PATH, FLASK_BOX, FLASK_PATH, LIP_PATH } from "./brand";
import { easing } from "./motion";

/**
 * Small drawings of the lab's flask for empty states, so "nothing here yet"
 * feels like part of the lab rather than a blank box:
 *
 * - `empty`: an empty flask, its measuring marks waiting, a single bubble
 *   drifting up through it. For lists you haven't started yet.
 * - `search`: a bubble shaped like a magnifying glass, looking about inside the
 *   flask. For searches and filters that found nothing.
 * - `brewing`: a little liquid with bubbles rising. For things that will appear
 *   by themselves once data arrives or a job runs.
 *
 * Motion is slow and quiet (one loop every 4 to 6 seconds), and stops entirely
 * for people who ask for reduced motion. Hidden from screen readers: the
 * empty state's words say everything.
 */
export type FlaskScene = "empty" | "search" | "brewing";

const drift = keyframes`
  0%   { opacity: 0; transform: translate(0, 0) scale(0.6); }
  18%  { opacity: 1; }
  70%  { opacity: 0.9; transform: translate(-10px, -170px) scale(1); }
  100% { opacity: 0; transform: translate(-6px, -250px) scale(1); }
`;
const look = keyframes`
  0%, 100% { transform: translate(-46px, 6px) rotate(-8deg); }
  45%      { transform: translate(52px, -10px) rotate(10deg); }
  60%      { transform: translate(52px, -10px) rotate(10deg); }
`;
const rise = keyframes`
  0%   { opacity: 0; transform: translate(0, 0) scale(0.5); }
  20%  { opacity: 1; }
  100% { opacity: 0; transform: translate(0, -190px) scale(1); }
`;
const slosh = keyframes`
  0%, 100% { transform: translateX(0); }
  50%      { transform: translateX(-80px); }
`;

/** A gentle surface wave, wider than the flask so it can slide. */
const WAVE = (() => {
  let d = "M140 0";
  for (let x = 140; x < 900; x += 160) d += ` Q${x + 40} -14 ${x + 80} 0 T${x + 160} 0`;
  return `${d} L900 200 L140 200 Z`;
})();

export function FlaskIllustration({
  scene = "empty",
  size = 104,
}: {
  scene?: FlaskScene;
  size?: number;
}) {
  const id = useId().replace(/:/g, "");
  const pad = 40;
  const { x, y, w, h } = FLASK_BOX;
  const center = { transformBox: "fill-box", transformOrigin: "center" } as const;

  return (
    <Box
      component="svg"
      aria-hidden
      viewBox={`${x - pad} ${y - pad} ${w + pad * 2} ${h + pad * 2}`}
      width={size}
      height={(size * (h + pad * 2)) / (w + pad * 2)}
      sx={(t) => ({
        display: "block",
        overflow: "visible",
        "--fi-flask": BRAND.indigo,
        "--fi-line": BRAND.mintDeep,
        "--fi-liquid": BRAND.mint,
        "--fi-bubble": BRAND.apricot,
        ...t.applyStyles("dark", {
          "--fi-flask": BRAND.indigoLight,
          "--fi-line": BRAND.mint,
        }),
        "& .fi-drift": { ...center, animation: `${drift} 4.8s ${easing.float} 600ms infinite` },
        "& .fi-look": { ...center, animation: `${look} 6s ${easing.float} infinite` },
        "& .fi-rise-a": { ...center, animation: `${rise} 3.6s ${easing.float} infinite` },
        "& .fi-rise-b": { ...center, animation: `${rise} 3.6s ${easing.float} 1.4s infinite` },
        "& .fi-wave": { animation: `${slosh} 5s ${easing.float} infinite` },
        "@media (prefers-reduced-motion: reduce)": {
          "& .fi-drift, & .fi-look, & .fi-rise-a, & .fi-rise-b, & .fi-wave": { animation: "none" },
          "& .fi-drift": { transform: "translate(-8px, -120px)" },
          "& .fi-rise-b": { opacity: 0 },
        },
      })}
    >
      <defs>
        <clipPath id={`fi-inside-${id}`}>
          <path d={`${FLASK_PATH} Z`} />
        </clipPath>
      </defs>

      {/* A soft floor shadow, so the flask sits on something. */}
      <ellipse cx={512} cy={752} rx={210} ry={16} fill="var(--fi-flask)" opacity={0.08} />

      {scene === "brewing" && (
        <g clipPath={`url(#fi-inside-${id})`}>
          <g transform="translate(0 600)">
            <path className="fi-wave" d={WAVE} fill="var(--fi-liquid)" opacity={0.42} />
          </g>
        </g>
      )}

      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <g stroke="var(--fi-flask)" strokeWidth={30}>
          <path d={FLASK_PATH} />
          <path d={LIP_PATH} />
          <g strokeWidth={16} opacity={0.55}>
            <path d="M708 586 H742" />
            <path d="M722 628 H742" />
            <path d="M708 670 H742" />
          </g>
        </g>
        {scene === "empty" && (
          // Where the line will be, once there's something to draw.
          <path
            d={CHART_PATH}
            stroke="var(--fi-line)"
            strokeWidth={18}
            strokeDasharray="2 40"
            opacity={0.55}
          />
        )}
      </g>

      {scene === "empty" && (
        <circle className="fi-drift" cx={512} cy={650} r={20} fill="var(--fi-bubble)" />
      )}

      {scene === "brewing" && (
        <>
          <circle className="fi-rise-a" cx={470} cy={660} r={18} fill="var(--fi-bubble)" />
          <circle className="fi-rise-b" cx={566} cy={668} r={13} fill="var(--fi-bubble)" />
        </>
      )}

      {scene === "search" && (
        <g className="fi-look">
          <circle
            cx={512}
            cy={560}
            r={54}
            fill="var(--fi-bubble)"
            fillOpacity={0.22}
            stroke="var(--fi-bubble)"
            strokeWidth={22}
          />
          <path
            d="M551 599 L602 650"
            stroke="var(--fi-bubble)"
            strokeWidth={26}
            strokeLinecap="round"
          />
        </g>
      )}
    </Box>
  );
}

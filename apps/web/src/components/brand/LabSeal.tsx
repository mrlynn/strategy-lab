"use client";

import { keyframes } from "@emotion/react";
import Box from "@mui/material/Box";
import { useId } from "react";
import { FIGURE_FONT } from "@/fonts";
import { SEAL_RING } from "@/lib/lab-report";
import { BRAND, FLASK_BOX } from "./brand";
import { FlaskArt } from "./FlaskArt";
import { easing } from "./motion";

// Pressed onto the page: arrives a little large and lifted, lands, and leaves a
// faint ring of ink spreading out from the impact. Plays once per page load.
const press = keyframes`
  0%   { opacity: 0; transform: rotate(-16deg) scale(1.45); }
  55%  { opacity: 1; transform: rotate(-8deg) scale(0.97); }
  100% { opacity: 1; transform: rotate(-9deg) scale(1); }
`;
const ink = keyframes`
  0%   { opacity: 0; transform: scale(0.9); }
  30%  { opacity: 0.5; }
  100% { opacity: 0; transform: scale(1.22); }
`;

/**
 * The "Verified: no look-ahead" stamp on a backtest's lab report: an ink seal
 * with the flask at its center and the run number under the word VERIFIED.
 * It only claims what the engine enforces (see lib/lab-report.ts), and only a
 * finished run gets one. Reduced motion: it is simply there, already stamped.
 */
export function LabSeal({
  label,
  size = 148,
  animate = true,
}: {
  /** The run number, such as "No. 0042". */
  label: string;
  size?: number;
  animate?: boolean;
}) {
  const id = useId().replace(/:/g, "");
  const r = 81;
  const ring = `M100 ${100 - r} a${r} ${r} 0 1 1 0 ${2 * r} a${r} ${r} 0 1 1 0 ${-2 * r}`;
  const circumference = 2 * Math.PI * r;
  const flaskW = 70;
  const flaskH = (flaskW * FLASK_BOX.h) / FLASK_BOX.w;
  return (
    <Box
      role="img"
      aria-label={`Verified seal: no look-ahead, filled at the next day's open. Run ${label}.`}
      sx={(t) => ({
        position: "relative",
        width: size,
        height: size,
        flexShrink: 0,
        "--seal-ink": BRAND.indigo,
        "--fa-flask": BRAND.indigo,
        "--fa-line": BRAND.mintDeep,
        "--fa-bubble": BRAND.apricot,
        color: "var(--seal-ink)",
        transform: "rotate(-9deg)",
        "@media (prefers-reduced-motion: no-preference)": animate
          ? {
              animation: `${press} 520ms ${easing.enter} 260ms backwards`,
              "& .seal-ink": { animation: `${ink} 900ms ${easing.enter} 500ms backwards` },
            }
          : {},
        ...t.applyStyles("dark", {
          "--seal-ink": BRAND.indigoLight,
          "--fa-flask": BRAND.indigoLight,
          "--fa-line": BRAND.mint,
        }),
      })}
    >
      <Box
        className="seal-ink"
        aria-hidden
        sx={{
          position: "absolute",
          inset: 4,
          borderRadius: "50%",
          border: "2px solid var(--seal-ink)",
          opacity: 0,
          pointerEvents: "none",
        }}
      />
      <svg
        viewBox="0 0 200 200"
        width={size}
        height={size}
        aria-hidden
        style={{ display: "block" }}
      >
        <defs>
          <path id={`ring-${id}`} d={ring} />
        </defs>
        <g fill="none" stroke="currentColor">
          <circle cx="100" cy="100" r="96" strokeWidth="3" />
          <circle cx="100" cy="100" r="91" strokeWidth="0.9" />
          <circle cx="100" cy="100" r="68" strokeWidth="0.9" />
        </g>
        <text
          fill="currentColor"
          style={{ fontFamily: FIGURE_FONT, fontSize: 10.5, fontWeight: 600 }}
        >
          <textPath
            href={`#ring-${id}`}
            textLength={circumference - 2}
            lengthAdjust="spacing"
            dominantBaseline="central"
          >
            {SEAL_RING}
          </textPath>
        </text>
        <svg
          x={100 - flaskW / 2}
          y={42}
          width={flaskW}
          height={flaskH}
          viewBox={`${FLASK_BOX.x} ${FLASK_BOX.y} ${FLASK_BOX.w} ${FLASK_BOX.h}`}
        >
          <FlaskArt weight={0.62} graduations />
        </svg>
        <g fill="currentColor" textAnchor="middle" style={{ fontFamily: FIGURE_FONT }}>
          <text x="100" y="132" style={{ fontSize: 15, fontWeight: 600, letterSpacing: "0.14em" }}>
            VERIFIED
          </text>
          <text x="100" y="148" style={{ fontSize: 9.5, fontWeight: 500, letterSpacing: "0.08em" }}>
            {label.toUpperCase()}
          </text>
        </g>
      </svg>
    </Box>
  );
}

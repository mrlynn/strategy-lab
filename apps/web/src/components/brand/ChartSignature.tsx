"use client";

import Box from "@mui/material/Box";
import { useDrawingArea } from "@mui/x-charts/hooks";
import { BRAND, FLASK_BOX } from "./brand";
import { FlaskArt } from "./FlaskArt";

/**
 * The Strategy Lab signature on a chart: a small flask and the name, faint,
 * tucked into a corner of the plot. It says where the picture came from (as a
 * printed chart in a research note does) without competing with the data.
 *
 * Two flavors share one look:
 * - `ChartSignature` goes inside an MUI X chart (`<LineChart>…</LineChart>`)
 *   and finds the plot area itself;
 * - `ChartSignatureOverlay` sits over any other chart (the candlestick charts)
 *   in a `position: relative` box.
 */

/** Light: ink-indigo flask, dark: mint, like the page watermark. */
const colors = {
  "--fa-flask": BRAND.indigo,
  "--fa-line": BRAND.mintDeep,
  "--fa-bubble": BRAND.apricot,
} as const;
const darkColors = { "--fa-flask": BRAND.mint, "--fa-line": BRAND.mint } as const;

const OPACITY = 0.5;
const DARK_OPACITY = 0.55;
const NAME = "Strategy Lab";

/** Height of the flask in the signature, in pixels. */
const MARK = 13;
const MARK_W = (MARK * FLASK_BOX.w) / FLASK_BOX.h;

export function ChartSignature({
  corner = "bottom-right",
  inset = 10,
}: {
  corner?: "bottom-right" | "top-right" | "top-left" | "bottom-left";
  inset?: number;
}) {
  const { left, top, width, height } = useDrawingArea();
  // Too small to carry a name (a mini chart): show the flask alone.
  const withName = width >= 220;
  if (width < 80 || height < 60) return null;

  const right = corner.endsWith("right");
  const bottom = corner.startsWith("bottom");
  const y = bottom ? top + height - inset - MARK : top + inset;
  // Right corners: name then flask, both ending at the edge. Left: flask then name.
  const markX = right ? left + width - inset - MARK_W : left + inset;
  const textX = right ? markX - 5 : markX + MARK_W + 5;
  const s = MARK / FLASK_BOX.h;

  return (
    <Box
      component="g"
      aria-hidden
      className="StrategyLab-chartSignature"
      sx={(t) => ({
        pointerEvents: "none",
        userSelect: "none",
        opacity: OPACITY,
        ...colors,
        ...t.applyStyles("dark", { opacity: DARK_OPACITY, ...darkColors }),
      })}
    >
      <g
        transform={`translate(${markX} ${y}) scale(${s}) translate(${-FLASK_BOX.x} ${-FLASK_BOX.y})`}
      >
        <FlaskArt weight={1.15} />
      </g>
      {withName && (
        <Box
          component="text"
          x={textX}
          y={y + MARK - 2}
          textAnchor={right ? "end" : "start"}
          sx={{
            fill: "var(--mui-palette-text-secondary)",
            fontSize: 11,
            fontWeight: 600,
            letterSpacing: "0.02em",
          }}
        >
          {NAME}
        </Box>
      )}
    </Box>
  );
}

/** The same signature as HTML, for charts that are not MUI X charts. */
export function ChartSignatureOverlay({
  top,
  right,
  bottom,
  left,
  compact = false,
}: {
  top?: number;
  right?: number;
  bottom?: number;
  left?: number;
  /** Flask only, for small charts. */
  compact?: boolean;
}) {
  const { x, y, w, h } = FLASK_BOX;
  return (
    <Box
      aria-hidden
      className="StrategyLab-chartSignature"
      sx={(t) => ({
        position: "absolute",
        top,
        right,
        bottom,
        left,
        zIndex: 2,
        display: "flex",
        alignItems: "center",
        gap: "5px",
        pointerEvents: "none",
        userSelect: "none",
        opacity: OPACITY,
        color: "text.secondary",
        fontSize: 11,
        fontWeight: 600,
        letterSpacing: "0.02em",
        lineHeight: 1,
        ...colors,
        ...t.applyStyles("dark", { opacity: DARK_OPACITY, ...darkColors }),
      })}
    >
      {!compact && <span>{NAME}</span>}
      <svg
        viewBox={`${x} ${y} ${w} ${h}`}
        width={MARK_W}
        height={MARK}
        style={{ display: "block" }}
      >
        <FlaskArt weight={1.15} />
      </svg>
    </Box>
  );
}

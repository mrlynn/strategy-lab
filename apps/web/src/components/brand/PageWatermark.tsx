"use client";

import Box from "@mui/material/Box";
import { BRAND, FLASK_BOX } from "./brand";
import { FlaskArt } from "./FlaskArt";

/**
 * A large, faint drawing of the flask behind every page, anchored to the
 * bottom-right of the window and running slightly off its edges, like a
 * blind-embossed mark on good letterhead. It never moves, never takes clicks,
 * is hidden from screen readers and from print, and sits under the page's
 * cards, so text and charts read exactly as before.
 */
export function PageWatermark() {
  const { x, y, w, h } = FLASK_BOX;
  return (
    <Box
      aria-hidden
      component="svg"
      viewBox={`${x} ${y} ${w} ${h}`}
      preserveAspectRatio="xMaxYMax meet"
      sx={(t) => ({
        position: "fixed",
        right: { xs: "-22vw", md: "-3vw" },
        bottom: "-6vh",
        height: { xs: "62vh", md: "min(84vh, 860px)" },
        width: "auto",
        aspectRatio: `${w} / ${h}`,
        pointerEvents: "none",
        userSelect: "none",
        zIndex: 0,
        opacity: 0.05,
        "--fa-flask": BRAND.indigo,
        "--fa-line": BRAND.mintDeep,
        "--fa-bubble": BRAND.apricot,
        ...t.applyStyles("dark", {
          opacity: 0.055,
          "--fa-flask": BRAND.mint,
          "--fa-line": BRAND.mint,
        }),
        "@media print": { display: "none" },
      })}
    >
      <FlaskArt weight={0.24} graduations />
    </Box>
  );
}

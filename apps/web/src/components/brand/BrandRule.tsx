"use client";

import Box from "@mui/material/Box";
import { brandGradient } from "./brand";

/**
 * A short rule in the brand's three colors: ink indigo, mint, apricot. It
 * opens every page title, the way a publication marks its section heads, so
 * each page reads as part of one designed whole.
 */
export function BrandRule({ width = 28, height = 3 }: { width?: number; height?: number }) {
  return (
    <Box
      aria-hidden
      sx={(t) => ({
        width,
        height,
        borderRadius: height,
        backgroundImage: brandGradient("90deg"),
        ...t.applyStyles("dark", { backgroundImage: brandGradient("90deg", true) }),
        "@media (forced-colors: active)": {
          backgroundColor: "CanvasText",
          backgroundImage: "none",
        },
      })}
    />
  );
}

/** The 1-pixel-high version, for the top edge of the window. */
export function BrandHairline() {
  return (
    <Box
      aria-hidden
      sx={(t) => ({
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        height: 2,
        zIndex: t.zIndex.appBar + 2,
        pointerEvents: "none",
        backgroundImage: brandGradient("90deg"),
        opacity: 0.9,
        ...t.applyStyles("dark", { backgroundImage: brandGradient("90deg", true), opacity: 0.85 }),
        "@media print": { display: "none" },
      })}
    />
  );
}

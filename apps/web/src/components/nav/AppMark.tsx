"use client";

import ShowChart from "@mui/icons-material/ShowChartRounded";
import Box from "@mui/material/Box";

/** The app's small rounded-square mark: a rising line on the accent color. */
export function AppMark({ size = 28 }: { size?: number }) {
  return (
    <Box
      aria-hidden
      sx={(t) => ({
        width: size,
        height: size,
        flexShrink: 0,
        borderRadius: `${Math.round(size * 0.28)}px`,
        display: "grid",
        placeItems: "center",
        color: "#fff",
        background: `linear-gradient(180deg, ${t.vars!.palette.primary.light}, ${t.vars!.palette.primary.dark})`,
        boxShadow: "0 1px 2px rgba(0,0,0,0.2)",
      })}
    >
      <ShowChart sx={{ fontSize: Math.round(size * 0.68) }} />
    </Box>
  );
}

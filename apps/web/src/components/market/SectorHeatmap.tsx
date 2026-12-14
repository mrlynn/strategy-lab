"use client";

import Box from "@mui/material/Box";
import { FIGURE } from "@/fonts";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Stack from "@mui/material/Stack";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { heatStrength, sectorSpread, type SectorTile } from "@strategy-lab/shared";
import NextLink from "next/link";
import { useState } from "react";
import { Term } from "@/components/Term";

const pctText = (x: number | null) =>
  x == null ? "—" : `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(x * 100).toFixed(1)}%`;

/**
 * The 11 sectors as equal squares, green for up and red for down, stronger
 * for bigger moves. Switch between the latest day and the last month.
 */
export function SectorHeatmap({
  sectors,
  story,
}: {
  sectors: SectorTile[];
  /** A sentence about the latest day, worked out on the server. */
  story: string | null;
}) {
  const [period, setPeriod] = useState<"day" | "month">("day");
  const spread = sectorSpread(sectors, period);
  const monthStory = spread
    ? `Over the last month ${spread.best.name} did best (${pctText(spread.best.month)}) and ${spread.worst.name} did worst (${pctText(spread.worst.month)}).`
    : null;
  return (
    <Card sx={{ height: "100%" }}>
      <CardContent>
        <Stack
          direction={{ xs: "column", sm: "row" }}
          spacing={1}
          sx={{ alignItems: { sm: "center" }, mb: 1 }}
        >
          <Typography variant="h2" sx={{ flexGrow: 1 }} data-jump-label="Sectors">
            Where money went: <Term k="heatmap">sectors</Term>
          </Typography>
          <ToggleButtonGroup
            size="small"
            exclusive
            value={period}
            onChange={(_, v) => v && setPeriod(v)}
            aria-label="Period"
          >
            <ToggleButton value="day">Latest day</ToggleButton>
            <ToggleButton value="month">1 month</ToggleButton>
          </ToggleButtonGroup>
        </Stack>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2, maxWidth: "75ch" }}>
          {(period === "day" ? story : monthStory) ??
            "Sector prices are still downloading. They appear after the next update."}
        </Typography>
        <Box
          sx={{
            display: "grid",
            gap: 1,
            gridTemplateColumns: {
              xs: "repeat(2, minmax(0, 1fr))",
              sm: "repeat(3, minmax(0, 1fr))",
              lg: "repeat(4, minmax(0, 1fr))",
            },
          }}
        >
          {sectors.map((s) => {
            const v = s[period];
            const k = heatStrength(v, period);
            const channel =
              v == null || v === 0
                ? "var(--mui-palette-text-primaryChannel)"
                : v > 0
                  ? "var(--mui-palette-success-mainChannel)"
                  : "var(--mui-palette-error-mainChannel)";
            const alpha = v == null ? 0.04 : 0.08 + 0.5 * k;
            return (
              <Tooltip
                key={s.symbol}
                arrow
                title={`${s.name} (${s.symbol}): ${s.examples}. Latest day ${pctText(s.day)}, last month ${pctText(s.month)}.`}
              >
                <Box
                  component={NextLink}
                  href={`/stocks/${s.symbol}`}
                  sx={{
                    display: "block",
                    textDecoration: "none",
                    color: "text.primary",
                    borderRadius: 2,
                    p: 1.25,
                    minHeight: 76,
                    bgcolor: `rgba(${channel} / ${alpha})`,
                    transition: "transform 120ms ease, box-shadow 120ms ease",
                    "&:hover": { transform: "translateY(-1px)", boxShadow: 2 },
                    "&:focus-visible": { outline: "2px solid", outlineColor: "primary.main" },
                  }}
                >
                  <Typography variant="body2" sx={{ fontWeight: 600, lineHeight: 1.25 }}>
                    {s.name}
                  </Typography>
                  <Typography
                    sx={(t) => ({
                      fontWeight: 700,
                      fontSize: "1.125rem",
                      ...FIGURE,
                      color:
                        v == null || k < 0.15
                          ? (t.vars ?? t).palette.text.primary
                          : v > 0
                            ? (t.vars ?? t).palette.success.dark
                            : (t.vars ?? t).palette.error.dark,
                      ...t.applyStyles("dark", {
                        color:
                          v == null || k < 0.15
                            ? (t.vars ?? t).palette.text.primary
                            : v > 0
                              ? (t.vars ?? t).palette.success.light
                              : (t.vars ?? t).palette.error.light,
                      }),
                    })}
                  >
                    {pctText(v)}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {s.symbol}
                  </Typography>
                </Box>
              </Tooltip>
            );
          })}
        </Box>
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1.5 }}>
          Each square is a sector fund (all the same size, not weighted by company size). Hover for
          the big names inside; click to research it.
        </Typography>
      </CardContent>
    </Card>
  );
}

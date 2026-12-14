"use client";

import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useState } from "react";
import { BRAND, brandGradient } from "@/components/brand/brand";
import { MilestoneBadge, MilestoneGlow } from "@/components/brand/Milestone";
import { easing } from "@/components/brand/motion";
import { RollingNumber } from "@/components/brand/RollingNumber";
import { useOnFirstView } from "@/components/brand/useDelight";
import { TextLink } from "@/components/links";
import { goalProgress } from "@/lib/delight";
import { day, money, pct } from "@/lib/format";

const MARKS = [0.25, 0.5, 0.75, 1];

/**
 * How far what you own has come from the goal's starting amount toward its
 * target, as a bar in the brand's colors that fills when it comes into view.
 * Each quarter passed lights up in mint, and the card glows softly at a
 * milestone (first time: one slow bloom).
 */
export function GoalProgress({
  worth,
  asOf,
  start,
  target,
}: {
  worth: number;
  asOf: string | null;
  start: number;
  target: number;
}) {
  const { share, milestone } = goalProgress(worth, { start, target });
  const [filled, setFilled] = useState(false);
  const ref = useOnFirstView<HTMLDivElement>(() => setFilled(true), 0.3);
  const below = worth < start;

  return (
    <MilestoneGlow
      milestone={milestone}
      celebrateId={milestone ? `${milestone.id}:${target}` : undefined}
    >
      <Card>
        <CardContent>
          <Stack
            direction="row"
            spacing={1.25}
            sx={{ alignItems: "center", flexWrap: "wrap", rowGap: 1, mb: 1 }}
          >
            <Typography variant="h2" data-jump-label="Progress">
              How far you&apos;ve come
            </Typography>
            {milestone && <MilestoneBadge milestone={milestone} />}
          </Stack>
          <Typography
            component="p"
            sx={{ fontSize: "1.375rem", fontWeight: 600, fontVariantNumeric: "tabular-nums" }}
          >
            <RollingNumber text={money(worth, 0)} />
            <Box
              component="span"
              sx={{ color: "text.secondary", fontWeight: 500, fontSize: "1rem", ml: "0.1em" }}
            >
              {below
                ? `, under your ${money(start, 0)} start for now`
                : share >= 1
                  ? `, past your ${money(target, 0)} goal`
                  : `, ${pct(share, 0)} of the way from ${money(start, 0)} to ${money(target, 0)}`}
            </Box>
          </Typography>

          <Box ref={ref} sx={{ position: "relative", mt: 2, mb: 1 }}>
            <Box
              role="progressbar"
              aria-label="Progress toward your goal"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(share * 100)}
              sx={{
                height: 10,
                borderRadius: 99,
                overflow: "hidden",
                bgcolor: "action.hover",
              }}
            >
              <Box
                sx={(t) => ({
                  height: "100%",
                  borderRadius: 99,
                  width: filled ? `${Math.max(share * 100, share > 0 ? 2 : 0)}%` : 0,
                  background: brandGradient("90deg"),
                  transition: `width 1200ms ${easing.enter}`,
                  ...t.applyStyles("dark", { background: brandGradient("90deg", true) }),
                })}
              />
            </Box>
            {MARKS.map((m) => {
              const reached = share >= m - 1e-9;
              return (
                <Box
                  key={m}
                  aria-hidden
                  sx={(t) => ({
                    position: "absolute",
                    top: "50%",
                    left: `${m * 100}%`,
                    width: 14,
                    height: 14,
                    ml: m === 1 ? "-14px" : "-7px",
                    mt: "-7px",
                    borderRadius: "50%",
                    bgcolor: "background.paper",
                    border: "2px solid",
                    borderColor: reached ? BRAND.mint : "divider",
                    boxShadow: reached
                      ? `0 0 0 4px color-mix(in srgb, ${BRAND.mint} 28%, transparent)`
                      : "none",
                    transition: `border-color 400ms ${easing.enter}, box-shadow 400ms ${easing.enter}`,
                    transitionDelay: filled ? `${300 + m * 700}ms` : "0ms",
                    ...t.applyStyles("dark", {
                      boxShadow: reached
                        ? `0 0 0 4px color-mix(in srgb, ${BRAND.mint} 20%, transparent)`
                        : "none",
                    }),
                  })}
                />
              );
            })}
          </Box>
          <Stack direction="row" sx={{ justifyContent: "space-between", mb: 1.5 }}>
            {["Start", "¼", "½", "¾", "Goal"].map((l) => (
              <Typography key={l} variant="caption" color="text.secondary">
                {l}
              </Typography>
            ))}
          </Stack>
          <Typography variant="body2" color="text.secondary">
            Counting everything on <TextLink href="/holdings">What I own</TextLink>
            {asOf ? `, at the ${day(asOf)} close` : ""}. If some of that money isn&apos;t meant for
            this goal, the bar runs ahead of you.
          </Typography>
        </CardContent>
      </Card>
    </MilestoneGlow>
  );
}

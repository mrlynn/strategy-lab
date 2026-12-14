"use client";

import { keyframes } from "@emotion/react";
import Box, { type BoxProps } from "@mui/material/Box";
import Tooltip from "@mui/material/Tooltip";
import { useState } from "react";
import type { Milestone } from "@/lib/delight";
import { BRAND } from "./brand";
import { easing } from "./motion";
import { useFirstCelebration, useOnFirstView } from "./useDelight";

/**
 * Milestones (a pot up 25%, a goal half reached) get a soft mint glow around
 * their card and a small badge. The first time a milestone is seen in this
 * browser the glow blooms once, slowly; after that it simply rests there.
 * Reduced motion: the resting glow only.
 */

const RING = `color-mix(in srgb, ${BRAND.mint} 62%, transparent)`;
const HALO = `color-mix(in srgb, ${BRAND.mint} 50%, transparent)`;
const RING_DARK = `color-mix(in srgb, ${BRAND.mint} 42%, transparent)`;
const HALO_DARK = `color-mix(in srgb, ${BRAND.mint} 26%, transparent)`;

const bloom = keyframes`
  0%   { box-shadow: 0 0 0 0 transparent, 0 0 0 0 transparent; }
  40%  { box-shadow: 0 0 0 7px var(--ms-ring), 0 12px 44px -6px var(--ms-halo); }
  100% { box-shadow: 0 0 0 1px var(--ms-ring), 0 6px 26px -12px var(--ms-halo); }
`;

export function MilestoneGlow({
  milestone,
  celebrateId,
  children,
  sx,
}: {
  milestone: Milestone | null;
  /** Unique per thing and milestone, e.g. `pot:<id>:up-25`. */
  celebrateId?: string;
  children: React.ReactNode;
  sx?: BoxProps["sx"];
}) {
  const first = useFirstCelebration(milestone ? (celebrateId ?? milestone.id) : null);
  const [seen, setSeen] = useState(false);
  const ref = useOnFirstView<HTMLDivElement>(() => setSeen(true), 0.5);
  if (!milestone)
    return (
      <Box ref={ref} sx={sx}>
        {children}
      </Box>
    );
  return (
    <Box
      ref={ref}
      sx={[
        (t) => ({
          borderRadius: "16px",
          "--ms-ring": RING,
          "--ms-halo": HALO,
          boxShadow: "0 0 0 1px var(--ms-ring), 0 6px 26px -12px var(--ms-halo)",
          ...(first &&
            seen && {
              animation: `${bloom} 1800ms ${easing.enter} both`,
              "@media (prefers-reduced-motion: reduce)": { animation: "none" },
            }),
          ...t.applyStyles("dark", { "--ms-ring": RING_DARK, "--ms-halo": HALO_DARK }),
        }),
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {children}
    </Box>
  );
}

/** The small mint pill that names a milestone, with its sentence on hover. */
export function MilestoneBadge({ milestone }: { milestone: Milestone }) {
  return (
    <Tooltip title={milestone.detail}>
      <Box
        component="span"
        tabIndex={0}
        sx={(t) => ({
          display: "inline-flex",
          alignItems: "center",
          gap: 0.75,
          px: 1,
          py: 0.25,
          borderRadius: 99,
          fontSize: "0.75rem",
          fontWeight: 650,
          lineHeight: 1.6,
          whiteSpace: "nowrap",
          color: BRAND.mintInk,
          bgcolor: `color-mix(in srgb, ${BRAND.mint} 22%, transparent)`,
          boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${BRAND.mint} 55%, transparent)`,
          ...t.applyStyles("dark", {
            color: BRAND.mint,
            bgcolor: `color-mix(in srgb, ${BRAND.mint} 14%, transparent)`,
          }),
        })}
      >
        {/* The mark's bubble, rising out of a tiny flask lip. */}
        <Box component="svg" viewBox="0 0 12 12" aria-hidden sx={{ width: 10, height: 10 }}>
          <circle cx={6} cy={4.2} r={2.6} fill={BRAND.apricot} />
          <path d="M2 10.5 H10" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" />
        </Box>
        {milestone.label}
      </Box>
    </Tooltip>
  );
}

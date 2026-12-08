"use client";

import Avatar from "@mui/material/Avatar";
import Chip from "@mui/material/Chip";
import Tooltip from "@mui/material/Tooltip";
import type { Party } from "@strategy-lab/shared";
import { PARTY_LABEL } from "@/lib/politician-filters";

const PARTY_COLOR = { D: "primary", R: "error", I: "secondary" } as const;
const PARTY_BG = { D: "primary.main", R: "error.main", I: "secondary.main" } as const;

/** "Nancy Pelosi" -> "NP", tinted by party. */
export function PersonAvatar({
  name,
  party,
  size = 32,
}: {
  name: string;
  party?: Party;
  size?: number;
}) {
  const words = name
    .replace(/[^A-Za-z\s'-]/g, "")
    .split(/\s+/)
    .filter(Boolean);
  const initials = `${words[0]?.[0] ?? ""}${words.length > 1 ? words[words.length - 1]![0] : ""}`;
  return (
    <Avatar
      aria-hidden
      sx={{
        width: size,
        height: size,
        fontSize: size * 0.4,
        fontWeight: 600,
        bgcolor: party ? PARTY_BG[party] : "grey.500",
        color: "common.white",
      }}
    >
      {initials.toUpperCase()}
    </Avatar>
  );
}

/** A small tinted "D", "R" or "I" with the full name on hover. */
export function PartyBadge({ party, full = false }: { party?: Party; full?: boolean }) {
  if (!party) return null;
  return (
    <Tooltip title={PARTY_LABEL[party]}>
      <Chip
        size="small"
        label={full ? PARTY_LABEL[party] : party}
        color={PARTY_COLOR[party]}
        sx={{ minWidth: full ? undefined : 24, "& .MuiChip-label": { px: full ? 1 : 0.75 } }}
      />
    </Tooltip>
  );
}

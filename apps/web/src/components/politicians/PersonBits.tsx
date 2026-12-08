"use client";

import Avatar from "@mui/material/Avatar";
import Chip from "@mui/material/Chip";
import Tooltip from "@mui/material/Tooltip";
import type { Party } from "@strategy-lab/shared";
import { PARTY_LABEL } from "@/lib/politician-filters";

const PARTY_COLOR = { D: "primary", R: "error", I: "secondary" } as const;
const PARTY_BG = { D: "primary.main", R: "error.main", I: "secondary.main" } as const;

/** Where the app serves a stored member photo. */
export function memberPhotoSrc(photoId: string): string {
  return `/api/politicians/photo/${encodeURIComponent(photoId)}`;
}

/**
 * The person's official photo when one is stored, otherwise their initials
 * ("Nancy Pelosi" -> "NP") on their party's colour. Photos get a thin ring in
 * the party colour so the party still reads at a glance. If a photo fails to
 * load, the initials show instead.
 */
export function PersonAvatar({
  name,
  party,
  photoId,
  size = 32,
}: {
  name: string;
  party?: Party;
  photoId?: string;
  size?: number;
}) {
  const words = name
    .replace(/[^A-Za-z\s'-]/g, "")
    .split(/\s+/)
    .filter(Boolean);
  const initials = `${words[0]?.[0] ?? ""}${words.length > 1 ? words[words.length - 1]![0] : ""}`;
  const ring = Math.max(1.5, Math.round(size / 20));
  return (
    <Avatar
      aria-hidden
      {...(photoId
        ? {
            src: memberPhotoSrc(photoId),
            alt: "",
            slotProps: {
              img: { loading: "lazy" as const, decoding: "async" as const, draggable: false },
            },
          }
        : {})}
      sx={{
        width: size,
        height: size,
        flexShrink: 0,
        fontSize: size * 0.4,
        fontWeight: 600,
        bgcolor: party ? PARTY_BG[party] : "grey.500",
        color: "common.white",
        ...(photoId
          ? {
              // A hairline inside, then a party-coloured ring with a gap, like iOS contact rings.
              boxShadow: (t) => {
                const p = t.vars?.palette ?? t.palette;
                return `0 0 0 ${ring}px ${p.background.paper}, 0 0 0 ${ring * 2}px ${
                  party ? p[PARTY_COLOR[party]].main : p.grey[400]
                }`;
              },
              "& img": { objectFit: "cover", objectPosition: "50% 18%" },
            }
          : {}),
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

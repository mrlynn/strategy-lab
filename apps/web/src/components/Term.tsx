"use client";

import Box from "@mui/material/Box";
import Link from "@mui/material/Link";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { glossaryEntry } from "@strategy-lab/shared";
import NextLink from "next/link";

/**
 * A word with a dotted underline that explains itself on hover, using the
 * plain-English glossary. `k` is a glossary key such as "sharpe" or "sma".
 */
export function Term({ k, children }: { k: string; children?: React.ReactNode }) {
  const e = glossaryEntry(k);
  if (!e) return <>{children ?? k}</>;
  return (
    <Tooltip
      arrow
      enterDelay={150}
      title={
        <Box sx={{ p: 0.5, maxWidth: 340 }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
            {e.term}
          </Typography>
          <Typography variant="body2" sx={{ mt: 0.5 }}>
            {e.short}
          </Typography>
          <Typography variant="body2" sx={{ mt: 0.75, opacity: 0.85 }}>
            {e.long}
          </Typography>
          {"goodBad" in e && e.goodBad && (
            <Typography variant="body2" sx={{ mt: 0.75, opacity: 0.85 }}>
              <b>Good or bad?</b> {e.goodBad}
            </Typography>
          )}
          <Link
            component={NextLink}
            href={`/glossary#${k}`}
            variant="caption"
            sx={{ mt: 1, display: "inline-block" }}
          >
            Open in glossary
          </Link>
        </Box>
      }
      slotProps={{ tooltip: { sx: { maxWidth: 360 } } }}
    >
      <Box
        component="span"
        tabIndex={0}
        sx={{
          borderBottom: "1px dotted",
          borderColor: "text.secondary",
          cursor: "help",
          "&:focus-visible": { outline: "2px solid", outlineColor: "primary.main" },
        }}
      >
        {children ?? e.term}
      </Box>
    </Tooltip>
  );
}

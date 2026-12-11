"use client";

import LightbulbOutlined from "@mui/icons-material/LightbulbOutlined";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Collapse from "@mui/material/Collapse";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { HIDDEN_NOTES_COOKIE, MAX_HIDDEN_NOTES, noteKey } from "@/lib/page-notes";

function remember(key: string, hide: boolean, current: string[]) {
  const next = hide
    ? [...current.filter((p) => p !== key), key].slice(-MAX_HIDDEN_NOTES)
    : current.filter((p) => p !== key);
  document.cookie = `${HIDDEN_NOTES_COOKIE}=${encodeURIComponent(JSON.stringify(next))}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
  return next;
}

export function PageNote({
  hiddenPaths,
  foldAll = false,
  children,
}: {
  hiddenPaths: string[];
  /** Settings turned page notes off: start folded, and don't remember per page. */
  foldAll?: boolean;
  children: React.ReactNode;
}) {
  const key = noteKey(usePathname());
  const [paths, setPaths] = useState(hiddenPaths);
  const [shown, setShown] = useState(false);
  const open = foldAll ? shown : !paths.includes(key);
  const toggle = (hide: boolean) =>
    foldAll ? setShown(!hide) : setPaths((p) => remember(key, hide, p));

  return (
    <Box component="aside" aria-label="What this page means">
      <Collapse in={open} timeout={200}>
        <Stack
          direction="row"
          sx={{
            gap: 1.5,
            alignItems: "flex-start",
            px: 2,
            py: 1.5,
            borderRadius: "12px",
            bgcolor: "rgba(var(--mui-palette-primary-mainChannel) / 0.07)",
          }}
        >
          <LightbulbOutlined sx={{ mt: 0.15, fontSize: 20, color: "primary.main" }} />
          <Typography variant="body2" sx={{ color: "text.primary", flex: 1 }}>
            <b>What this page means: </b>
            {children}
          </Typography>
          <Button
            size="small"
            onClick={() => toggle(true)}
            // On a wide window the note's text stops at a reading width; keep
            // the button at the far right of the band.
            sx={{ mt: -0.25, ml: "auto", flexShrink: 0 }}
            aria-label="Hide this explanation"
          >
            Got it
          </Button>
        </Stack>
      </Collapse>
      {!open && (
        <Button
          size="small"
          startIcon={<LightbulbOutlined />}
          onClick={() => toggle(false)}
          sx={{ color: "text.secondary", ml: -1 }}
        >
          What does this page mean?
        </Button>
      )}
    </Box>
  );
}

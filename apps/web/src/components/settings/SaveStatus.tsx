"use client";

import Check from "@mui/icons-material/CheckRounded";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { SaveState } from "./useSettingsSection";

/** "Saved" after a change, and "Restore defaults" for the section. */
export function SaveStatus({
  state,
  error,
  onReset,
}: {
  state: SaveState;
  error: string | null;
  onReset: () => void;
}) {
  return (
    <Stack spacing={1}>
      {state === "error" && error && <Alert severity="error">{error}</Alert>}
      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between" }}>
        <Typography
          variant="caption"
          role="status"
          aria-live="polite"
          sx={{ color: "text.secondary", display: "flex", alignItems: "center", gap: 0.5 }}
        >
          {state === "saving" && (
            <>
              <CircularProgress size={12} /> Saving…
            </>
          )}
          {state === "saved" && (
            <>
              <Check sx={{ fontSize: 16, color: "success.main" }} /> Saved. Changes apply right
              away.
            </>
          )}
          {state === "idle" && "Changes save as you make them."}
        </Typography>
        <Button size="small" onClick={onReset} sx={{ color: "text.secondary" }}>
          Restore defaults
        </Button>
      </Stack>
    </Stack>
  );
}

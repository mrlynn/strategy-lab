"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Typography from "@mui/material/Typography";
import { useEffect, useState, useTransition } from "react";
import type { AppearanceSettings } from "@strategy-lab/shared";
import { saveSettings } from "@/app/settings/actions";
import { claimDailyTip, dailyTip } from "@/lib/daily-tip";
import { LinkButton } from "../links";

export function DailyTip({
  appearance,
  preview = false,
}: {
  appearance: AppearanceSettings;
  preview?: boolean;
}) {
  const [tip, setTip] = useState<ReturnType<typeof dailyTip> | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  useEffect(() => {
    if (preview || !appearance.dailyTips) return;
    try {
      if (claimDailyTip(window.localStorage)) setTip(dailyTip());
    } catch {
      /* Preview still works when storage is unavailable. */
    }
  }, [appearance.dailyTips, preview]);
  return (
    <>
      {preview && (
        <Button size="small" onClick={() => setTip(dailyTip())}>
          Show today&apos;s tip
        </Button>
      )}
      <Dialog
        open={!!tip}
        onClose={() => setTip(null)}
        fullWidth
        maxWidth="sm"
        aria-labelledby="daily-tip-title"
      >
        <DialogTitle id="daily-tip-title">One thing to learn today</DialogTitle>
        <DialogContent>
          {tip && (
            <>
              <Typography variant="h6" component="h2" sx={{ mb: 1 }}>
                {tip.entry.term}
              </Typography>
              <Typography sx={{ mb: 1.5 }}>{tip.entry.short}</Typography>
              <Typography variant="body2" color="text.secondary">
                {tip.entry.long}
              </Typography>
            </>
          )}
          {error && (
            <Alert severity="warning" sx={{ mt: 2 }}>
              {error}
            </Alert>
          )}
        </DialogContent>
        <DialogActions sx={{ flexWrap: "wrap", gap: 1, px: 3, pb: 2 }}>
          {appearance.dailyTips && !preview && (
            <Button
              size="small"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  try {
                    const result = await saveSettings("appearance", {
                      ...appearance,
                      dailyTips: false,
                    });
                    if (result.ok) setTip(null);
                    else setError(result.error);
                  } catch {
                    setError("Could not save your preference. Try again in Settings > Appearance.");
                  }
                })
              }
            >
              Turn off daily tips
            </Button>
          )}
          <LinkButton href="/glossary" onClick={() => setTip(null)}>
            Explore the glossary
          </LinkButton>
          <Button variant="contained" onClick={() => setTip(null)}>
            Got it
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

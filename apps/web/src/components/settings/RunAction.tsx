"use client";

import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { ActionOutcome } from "@/app/settings/actions";

/**
 * A button on a Settings row that does one thing (restart onboarding, clear a
 * cache). Anything that deletes asks first, in a sheet that says what goes.
 */
export function RunAction({
  label,
  action,
  confirm,
  destructive,
}: {
  label: string;
  action: () => Promise<ActionOutcome>;
  /** Ask before running: what will happen, in a sentence or two. */
  confirm?: { title: string; body: string; yes: string };
  destructive?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const run = () => {
    setOpen(false);
    start(async () => {
      const r = await action();
      setResult(r.ok ? { ok: true, text: r.message } : { ok: false, text: r.error });
      router.refresh();
    });
  };
  return (
    <Stack spacing={0.75} sx={{ alignItems: { sm: "flex-end" } }}>
      <Button
        variant="outlined"
        size="small"
        color={destructive ? "error" : "primary"}
        disabled={pending}
        onClick={() => (confirm ? setOpen(true) : run())}
      >
        {pending ? "Working…" : label}
      </Button>
      {result && (
        <Typography
          variant="caption"
          role="status"
          sx={{
            color: result.ok ? "text.secondary" : "error.main",
            maxWidth: 320,
            textAlign: { sm: "right" },
          }}
        >
          {result.text}
        </Typography>
      )}
      {confirm && (
        <Dialog open={open} onClose={() => setOpen(false)} maxWidth="xs">
          <DialogTitle>{confirm.title}</DialogTitle>
          <DialogContent>
            <DialogContentText>{confirm.body}</DialogContentText>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setOpen(false)}>Cancel</Button>
            <Button
              variant="contained"
              color={destructive ? "error" : "primary"}
              onClick={run}
              autoFocus
            >
              {confirm.yes}
            </Button>
          </DialogActions>
        </Dialog>
      )}
    </Stack>
  );
}

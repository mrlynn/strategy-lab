"use client";

import Alert from "@mui/material/Alert";
import Button, { type ButtonProps } from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

type Outcome = { ok: true } | { ok: false; error: string } | void;

/** A button that runs a server action (pass it pre-bound), then refreshes the page. */
export function ActionButton({
  action,
  children,
  pendingLabel,
  doneLabel,
  ...props
}: Omit<ButtonProps, "action" | "onClick"> & {
  action: () => Promise<Outcome>;
  pendingLabel?: string;
  doneLabel?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  return (
    <Stack spacing={1} sx={{ alignItems: "flex-start" }}>
      <Button
        {...props}
        disabled={props.disabled || pending || (done && !!doneLabel)}
        onClick={() =>
          startTransition(async () => {
            setError(null);
            const r = await action();
            if (r && !r.ok) setError(r.error);
            else {
              setDone(true);
              router.refresh();
            }
          })
        }
      >
        {pending && pendingLabel ? pendingLabel : done && doneLabel ? doneLabel : children}
      </Button>
      {error && <Alert severity="error">{error}</Alert>}
    </Stack>
  );
}

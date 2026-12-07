"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { followStrategy } from "@/app/today/actions";

/** Pick a saved strategy to show on the Today page. */
export function FollowPicker({ strategies }: { strategies: { id: string; name: string }[] }) {
  const router = useRouter();
  const [id, setId] = useState("");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <Stack spacing={1}>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={1}
        sx={{ alignItems: { sm: "center" } }}
      >
        <TextField
          select
          size="small"
          label="Saved strategy"
          value={id}
          onChange={(e) => setId(e.target.value)}
          sx={{ minWidth: 320 }}
        >
          {strategies.map((s) => (
            <MenuItem key={s.id} value={s.id}>
              {s.name}
            </MenuItem>
          ))}
        </TextField>
        <Button
          variant="contained"
          disabled={!id || pending}
          onClick={() =>
            startTransition(async () => {
              setError(null);
              const r = await followStrategy(id);
              if (!r.ok) setError(r.error);
              else {
                setId("");
                router.refresh();
              }
            })
          }
        >
          {pending ? "Adding…" : "Follow"}
        </Button>
      </Stack>
      {error && <Alert severity="error">{error}</Alert>}
    </Stack>
  );
}

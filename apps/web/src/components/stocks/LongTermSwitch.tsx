"use client";

import FormControlLabel from "@mui/material/FormControlLabel";
import Switch from "@mui/material/Switch";
import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";
import { markLongTerm } from "@/app/today/actions";

/** Marks a stock as a long-term holding: its daily signals become information only. */
export function LongTermSwitch({ symbol, value }: { symbol: string; value: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [checked, setChecked] = useOptimistic(value);
  return (
    <FormControlLabel
      control={
        <Switch
          size="small"
          checked={checked}
          disabled={pending}
          onChange={(e) => {
            const next = e.target.checked;
            startTransition(async () => {
              setChecked(next);
              await markLongTerm(symbol, next);
              router.refresh();
            });
          }}
        />
      }
      label={checked ? "Keeping long-term" : "No"}
      slotProps={{ typography: { variant: "body2" } }}
    />
  );
}

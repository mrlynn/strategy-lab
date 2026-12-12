"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import InputAdornment from "@mui/material/InputAdornment";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { GoalSettings } from "@strategy-lab/shared";
import { saveGoalAction } from "@/app/goal/actions";

const asText = (n: number) => (n ? n.toLocaleString("en-US") : "");
const asNumber = (s: string) => Number(s.replace(/[^0-9.]/g, "")) || 0;

/** The three amounts: what you have, what you want, what you might add each month. */
export function GoalForm({ goal }: { goal: GoalSettings }) {
  const router = useRouter();
  const [start, setStart] = useState(asText(goal.start));
  const [target, setTarget] = useState(asText(goal.target));
  const [monthly, setMonthly] = useState(asText(goal.monthly));
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const s = asNumber(start);
  const t = asNumber(target);
  const changed = s !== goal.start || t !== goal.target || asNumber(monthly) !== goal.monthly;

  const save = () => {
    setError(null);
    if (!(s > 0) || !(t > s)) {
      setError("The goal needs to be more than what you have now.");
      return;
    }
    startTransition(async () => {
      await saveGoalAction({ ...goal, start: s, target: t, monthly: asNumber(monthly) });
      router.refresh();
    });
  };

  const field = (label: string, value: string, set: (v: string) => void, helper: string) => (
    <TextField
      label={label}
      value={value}
      onChange={(e) => set(e.target.value.replace(/[^0-9,.]/g, ""))}
      onBlur={() => set(asText(asNumber(value)))}
      onKeyDown={(e) => e.key === "Enter" && save()}
      helperText={helper}
      inputMode="decimal"
      slotProps={{
        input: { startAdornment: <InputAdornment position="start">$</InputAdornment> },
      }}
      sx={{ flex: 1, minWidth: 180 }}
    />
  );

  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: "column", md: "row" }} spacing={2} sx={{ alignItems: "flex-start" }}>
        {field("I have now", start, setStart, "Money you could invest today")}
        {field("I'd like it to become", target, setTarget, "Your goal")}
        {field("I could add each month", monthly, setMonthly, "Optional. Leave empty for none")}
        <Button
          variant="contained"
          onClick={save}
          disabled={pending || !changed}
          sx={{ mt: { md: 1 }, minWidth: 120 }}
        >
          {pending ? "Working…" : "Update"}
        </Button>
      </Stack>
      {error && <Alert severity="warning">{error}</Alert>}
    </Stack>
  );
}

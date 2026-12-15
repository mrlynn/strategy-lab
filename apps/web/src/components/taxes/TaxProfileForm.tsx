"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import InputAdornment from "@mui/material/InputAdornment";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import { FILING_STATUS_LABELS, type FilingStatus, type TaxProfile } from "@strategy-lab/shared";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveProfileAction, type ProfileForm } from "@/app/taxes/actions";

const fromProfile = (p: TaxProfile): ProfileForm => ({
  filingStatus: p.filingStatus,
  wages: p.wages != null ? String(Math.round(p.wages)) : "",
  stateName: p.stateName,
  stateRatePct: String(+(p.stateRate * 100).toFixed(3)),
  carryShort: p.carryover.short ? String(p.carryover.short) : "",
  carryLong: p.carryover.long ? String(p.carryover.long) : "",
  countFoundWashSales: p.countFoundWashSales,
});

/** The few facts the estimate needs. Stored only in the local database. */
export function TaxProfileForm({ profile }: { profile: TaxProfile }) {
  const router = useRouter();
  const [v, setV] = useState(() => fromProfile(profile));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const set = (k: keyof ProfileForm) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setV((o) => ({ ...o, [k]: e.target.value }));
  const money = { input: { startAdornment: <InputAdornment position="start">$</InputAdornment> } };

  return (
    <Stack spacing={2} sx={{ maxWidth: 820 }}>
      <Stack direction={{ xs: "column", md: "row" }} spacing={1.5}>
        <TextField
          select
          size="small"
          label="How you file"
          value={v.filingStatus}
          onChange={(e) => setV((o) => ({ ...o, filingStatus: e.target.value as FilingStatus }))}
          sx={{ minWidth: 230 }}
        >
          {Object.entries(FILING_STATUS_LABELS).map(([k, label]) => (
            <MenuItem key={k} value={k}>
              {label}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          size="small"
          label="Yearly pay before tax"
          value={v.wages}
          onChange={set("wages")}
          placeholder="150000"
          helperText="Salary and bonus, not counting stock awards. Your last pay stub's year-to-date gross is a good guide."
          slotProps={money}
          sx={{ flexGrow: 1 }}
        />
      </Stack>
      <Stack direction={{ xs: "column", md: "row" }} spacing={1.5}>
        <TextField
          size="small"
          label="State"
          value={v.stateName}
          onChange={set("stateName")}
          sx={{ width: { md: 200 } }}
        />
        <TextField
          size="small"
          label="State tax rate"
          value={v.stateRatePct}
          onChange={set("stateRatePct")}
          helperText="Pennsylvania is a flat 3.07%. Use 0 for a state with no income tax."
          slotProps={{ input: { endAdornment: <InputAdornment position="end">%</InputAdornment> } }}
          sx={{ width: { md: 260 } }}
        />
      </Stack>
      <Stack direction={{ xs: "column", md: "row" }} spacing={1.5}>
        <TextField
          size="small"
          label="Losses carried in: short term"
          value={v.carryShort}
          onChange={set("carryShort")}
          helperText="From last year's tax return (Schedule D). Leave empty if none."
          slotProps={money}
          sx={{ flexGrow: 1 }}
        />
        <TextField
          size="small"
          label="Losses carried in: long term"
          value={v.carryLong}
          onChange={set("carryLong")}
          slotProps={money}
          sx={{ flexGrow: 1 }}
        />
      </Stack>
      <FormControlLabel
        control={
          <Checkbox
            checked={v.countFoundWashSales}
            onChange={(e) => setV((o) => ({ ...o, countFoundWashSales: e.target.checked }))}
          />
        }
        label="Count wash sales the lab finds that your broker didn't report (safer)"
      />
      {msg && <Alert severity={msg.ok ? "success" : "error"}>{msg.text}</Alert>}
      <Stack direction="row">
        <Button
          variant="contained"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await saveProfileAction(v);
              setMsg(
                r.ok
                  ? { ok: true, text: "Saved. The estimate above is updated." }
                  : { ok: false, text: r.error },
              );
              if (r.ok) router.refresh();
            })
          }
        >
          {pending ? "Saving…" : "Save"}
        </Button>
      </Stack>
    </Stack>
  );
}

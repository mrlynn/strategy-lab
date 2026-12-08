"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import InputAdornment from "@mui/material/InputAdornment";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { startCopyPot } from "@/app/politicians/actions";

const num = (s: string) => Number(s.replace(/[^0-9.]/g, ""));

/** Start a play-money pot that copies one person's future reports. */
export function CopyPotForm({
  memberKey,
  memberName,
  defaultAmount = 10_000,
}: {
  memberKey: string;
  memberName: string;
  /** Settings > Testing defaults. */
  defaultAmount?: number;
}) {
  const router = useRouter();
  const [amount, setAmount] = useState(String(defaultAmount));
  const [perBuy, setPerBuy] = useState("1000");
  const [family, setFamily] = useState(true);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const a = num(amount);
  const p = num(perBuy);
  return (
    <Stack spacing={2}>
      <Typography variant="body2">
        From tomorrow on, every purchase {memberName} reports is bought with play money at the next
        market open after the report goes public, and every sale they report sells what the pot
        copied. Nothing real is bought. The pot shows up under Play money and updates each evening.
      </Typography>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
        <TextField
          label="Pot size"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          slotProps={{
            input: { startAdornment: <InputAdornment position="start">$</InputAdornment> },
          }}
          size="small"
        />
        <TextField
          label="Per reported purchase"
          value={perBuy}
          onChange={(e) => setPerBuy(e.target.value)}
          slotProps={{
            input: { startAdornment: <InputAdornment position="start">$</InputAdornment> },
          }}
          helperText={
            a > 0 && p > 0
              ? `Room for about ${Math.floor(a / p)} purchases before cash runs out`
              : " "
          }
          size="small"
        />
      </Stack>
      <FormControlLabel
        control={<Checkbox checked={family} onChange={(e) => setFamily(e.target.checked)} />}
        label="Include trades in a spouse's or child's account"
      />
      {error && <Alert severity="error">{error}</Alert>}
      <div>
        <Button
          variant="contained"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              setError(null);
              const r = await startCopyPot({
                memberKey,
                amount: a,
                perBuy: p,
                includeFamily: family,
              });
              if (r.ok) router.push(`/pots/${r.potId}`);
              else setError(r.error);
            })
          }
        >
          {pending ? "Starting…" : "Start the play-money pot"}
        </Button>
      </div>
    </Stack>
  );
}

"use client";

import Alert from "@mui/material/Alert";
import Autocomplete from "@mui/material/Autocomplete";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import InputAdornment from "@mui/material/InputAdornment";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  addHoldingAction,
  editHoldingAction,
  forgetAllHoldings,
  removeHoldingAction,
} from "@/app/holdings/actions";

const MANUAL = "My holdings";

/** Type in a holding by hand: ticker, how many shares, what you paid. */
export function AddHoldingForm({ accounts }: { accounts: string[] }) {
  const router = useRouter();
  const [symbol, setSymbol] = useState("");
  const [shares, setShares] = useState("");
  const [cost, setCost] = useState("");
  const [account, setAccount] = useState(accounts.length === 1 ? accounts[0]! : MANUAL);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const options = [...new Set([MANUAL, ...accounts])];

  const submit = () =>
    startTransition(async () => {
      setMsg(null);
      const r = await addHoldingAction({ symbol, shares, costPerShare: cost, account });
      if (!r.ok) return setMsg({ ok: false, text: r.error });
      setMsg({ ok: true, text: `Added ${shares} ${symbol.toUpperCase()}.` });
      setSymbol("");
      setShares("");
      setCost("");
      router.refresh();
    });

  return (
    <Stack spacing={1.5}>
      <Stack
        component="form"
        direction={{ xs: "column", md: "row" }}
        spacing={1.5}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <TextField
          label="Ticker"
          size="small"
          value={symbol}
          onChange={(e) => setSymbol(e.target.value)}
          placeholder="AAPL"
          sx={{ width: { md: 120 } }}
        />
        <TextField
          label="Shares"
          size="small"
          value={shares}
          onChange={(e) => setShares(e.target.value)}
          placeholder="10"
          slotProps={{ htmlInput: { inputMode: "decimal" } }}
          sx={{ width: { md: 120 } }}
        />
        <TextField
          label="Price paid per share"
          size="small"
          value={cost}
          onChange={(e) => setCost(e.target.value)}
          placeholder="optional"
          helperText="Your average, if you bought more than once"
          slotProps={{
            input: { startAdornment: <InputAdornment position="start">$</InputAdornment> },
            htmlInput: { inputMode: "decimal" },
          }}
          sx={{ width: { md: 220 } }}
        />
        <Autocomplete
          freeSolo
          size="small"
          options={options}
          value={account}
          onInputChange={(_, v) => setAccount(v)}
          renderInput={(p) => <TextField {...p} label="Account" />}
          sx={{ width: { md: 240 } }}
        />
        <Button
          type="submit"
          variant="contained"
          disabled={pending || !symbol.trim() || !shares.trim()}
          sx={{ alignSelf: { md: "flex-start" } }}
        >
          {pending ? "Adding…" : "Add"}
        </Button>
      </Stack>
      {msg && <Alert severity={msg.ok ? "success" : "error"}>{msg.text}</Alert>}
    </Stack>
  );
}

/** Edit and Remove buttons for one holding row. */
export function HoldingRowActions({
  id,
  symbol,
  account,
  shares,
  costPerShare,
  imported,
}: {
  id: string;
  symbol: string;
  account: string;
  shares: number;
  costPerShare: number | null;
  imported: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [s, setS] = useState(String(shares));
  const [c, setC] = useState(
    costPerShare == null ? "" : String(Math.round(costPerShare * 10000) / 10000),
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const run = (fn: () => Promise<{ ok: true } | { ok: false; error: string }>) =>
    startTransition(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) return setError(r.error);
      setOpen(false);
      router.refresh();
    });

  return (
    <>
      <Button size="small" onClick={() => setOpen(true)}>
        Edit
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>
          {symbol} in {account}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField
              label="Shares"
              value={s}
              onChange={(e) => setS(e.target.value)}
              slotProps={{ htmlInput: { inputMode: "decimal" } }}
            />
            <TextField
              label="Price paid per share"
              value={c}
              onChange={(e) => setC(e.target.value)}
              helperText="Leave empty if you don't know it."
              slotProps={{
                input: { startAdornment: <InputAdornment position="start">$</InputAdornment> },
                htmlInput: { inputMode: "decimal" },
              }}
            />
            {imported && (
              <Typography variant="body2" color="text.secondary">
                This came from a file. Importing a newer file from the same account will replace
                your edit.
              </Typography>
            )}
            {error && <Alert severity="error">{error}</Alert>}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ justifyContent: "space-between" }}>
          <Button
            color="error"
            disabled={pending}
            onClick={() => run(() => removeHoldingAction(id))}
          >
            Remove
          </Button>
          <Stack direction="row" spacing={1}>
            <Button color="inherit" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="contained"
              disabled={pending}
              onClick={() => run(() => editHoldingAction(id, { shares: s, costPerShare: c }))}
            >
              Save
            </Button>
          </Stack>
        </DialogActions>
      </Dialog>
    </>
  );
}

/** Deletes every holding, account and import record, after asking. */
export function ForgetAllButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  return (
    <>
      <Button size="small" color="inherit" onClick={() => setOpen(true)}>
        Forget everything I own
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)}>
        <DialogTitle>Forget all holdings?</DialogTitle>
        <DialogContent>
          <Typography>
            This deletes every holding, account and cash amount from the lab&apos;s database. Your
            stocks stay on My stocks, and nothing changes at E*TRADE. You can import again any time.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>Keep them</Button>
          <Button
            color="error"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                await forgetAllHoldings();
                setOpen(false);
                router.refresh();
              })
            }
          >
            Forget them
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import InputAdornment from "@mui/material/InputAdornment";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { parseVestingSchedule, sharesText } from "@strategy-lab/shared";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import {
  removeGrantAction,
  saveGrantAction,
  setManualPriceAction,
} from "@/app/holdings/award-actions";
import { day } from "@/lib/format";

export interface GrantFormValues {
  symbol: string;
  grantDate: string;
  name: string;
  schedule: string;
}

const EMPTY: GrantFormValues = { symbol: "", grantDate: "", name: "", schedule: "" };

/**
 * Add or edit a stock award: ticker, grant date and the vesting schedule
 * pasted as text. Shows what it read before saving, so typos are easy to spot.
 */
export function GrantForm({
  id = null,
  initial = EMPTY,
  onDone,
}: {
  id?: string | null;
  initial?: GrantFormValues;
  onDone?: () => void;
}) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const parsed = useMemo(() => parseVestingSchedule(v.schedule), [v.schedule]);
  const total = parsed.vests.reduce((s, x) => s + x.shares, 0);
  const set = (k: keyof GrantFormValues) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setV((o) => ({ ...o, [k]: e.target.value }));

  const save = () =>
    startTransition(async () => {
      setMsg(null);
      const r = await saveGrantAction(id, v);
      if (!r.ok) return setMsg({ ok: false, text: r.error });
      const sym = v.symbol.trim().toUpperCase();
      setMsg({
        ok: true,
        text: `Saved ${sharesText(total)} ${sym} shares on ${parsed.vests.length} vest dates.${r.queued ? ` ${sym} is now on My stocks and its prices are downloading.` : ""}`,
      });
      if (!id) setV(EMPTY);
      router.refresh();
      onDone?.();
    });

  return (
    // A form reads best at a form's width, even on a wide window.
    <Stack spacing={2} sx={{ maxWidth: 820 }}>
      <Stack direction={{ xs: "column", md: "row" }} spacing={1.5}>
        <TextField
          label="Ticker"
          size="small"
          value={v.symbol}
          onChange={set("symbol")}
          placeholder="MSFT"
          sx={{ width: { md: 120 } }}
        />
        <TextField
          label="Grant date"
          size="small"
          value={v.grantDate}
          onChange={set("grantDate")}
          placeholder="1-Mar-2026"
          helperText="When the award was given"
          sx={{ width: { md: 180 } }}
        />
        <TextField
          label="Name (optional)"
          size="small"
          value={v.name}
          onChange={set("name")}
          placeholder="New-hire grant"
          sx={{ flexGrow: 1 }}
        />
      </Stack>
      <TextField
        label="Vesting schedule"
        multiline
        minRows={6}
        value={v.schedule}
        onChange={set("schedule")}
        placeholder={"1-Mar-2027 400\n1-Jun-2027 100\n1-Sep-2027 100\n..."}
        helperText="One vest per line: the date and the number of shares. Paste it straight from your offer letter or E*TRADE."
        slotProps={{ htmlInput: { style: { fontFamily: "monospace" } } }}
      />

      {v.schedule.trim() && (
        <Stack spacing={1}>
          {parsed.problems.map((p) => (
            <Alert key={p} severity="error">
              {p}
            </Alert>
          ))}
          {parsed.warnings.map((w) => (
            <Alert key={w} severity="warning">
              {w}
            </Alert>
          ))}
          {parsed.rows.length > 0 && (
            <>
              <Typography variant="body2" color="text.secondary">
                The lab reads this as <b>{sharesText(total)} shares</b> over {parsed.vests.length}{" "}
                vest dates, from {day(parsed.vests[0]!.date)} to {day(parsed.vests.at(-1)!.date)}:
              </Typography>
              <Table size="small" sx={{ maxWidth: 420 }}>
                <TableHead>
                  <TableRow>
                    <TableCell>Vest date</TableCell>
                    <TableCell align="right">Shares</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {parsed.rows.map((r) => {
                    const dup = parsed.rows.filter((x) => x.date === r.date).length > 1;
                    return (
                      <TableRow
                        key={r.line}
                        sx={dup ? { bgcolor: "warning.light", "& td": { fontWeight: 600 } } : {}}
                      >
                        <TableCell>{day(r.date)}</TableCell>
                        <TableCell align="right">{sharesText(r.shares)}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </>
          )}
        </Stack>
      )}

      <Stack direction="row" spacing={1}>
        <Button
          variant="contained"
          onClick={save}
          disabled={pending || !v.symbol.trim() || parsed.problems.length > 0}
        >
          {pending ? "Saving…" : id ? "Save changes" : "Save award"}
        </Button>
        {onDone && (
          <Button color="inherit" onClick={onDone}>
            Cancel
          </Button>
        )}
      </Stack>
      {msg && <Alert severity={msg.ok ? "success" : "error"}>{msg.text}</Alert>}
    </Stack>
  );
}

/** Edit and Remove for one award. */
export function GrantActions({
  id,
  symbol,
  initial,
}: {
  id: string;
  symbol: string;
  initial: GrantFormValues;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [pending, startTransition] = useTransition();
  return (
    <>
      <Button size="small" onClick={() => setOpen(true)}>
        Edit
      </Button>
      <Button size="small" color="error" onClick={() => setConfirm(true)}>
        Remove
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>Edit your {symbol} award</DialogTitle>
        <DialogContent>
          <Stack sx={{ mt: 1 }}>
            <GrantForm id={id} initial={initial} onDone={() => setOpen(false)} />
          </Stack>
        </DialogContent>
      </Dialog>
      <Dialog open={confirm} onClose={() => setConfirm(false)}>
        <DialogTitle>Remove this {symbol} award?</DialogTitle>
        <DialogContent>
          <Typography>
            This deletes its vesting schedule from the lab. {symbol} stays on My stocks, and nothing
            changes at your employer or broker.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirm(false)}>Keep it</Button>
          <Button
            color="error"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                await removeGrantAction(id);
                setConfirm(false);
                router.refresh();
              })
            }
          >
            Remove
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

/** Type a price by hand, for a stock the lab has no market prices for. */
export function ManualPriceForm({ id, current }: { id: string; current: number | null }) {
  const router = useRouter();
  const [price, setPrice] = useState(current == null ? "" : String(current));
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <Stack spacing={1}>
      <Stack
        component="form"
        direction="row"
        spacing={1}
        onSubmit={(e) => {
          e.preventDefault();
          startTransition(async () => {
            setError(null);
            const r = await setManualPriceAction(id, price);
            if (!r.ok) return setError(r.error);
            router.refresh();
          });
        }}
      >
        <TextField
          size="small"
          label="Price per share"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          slotProps={{
            input: { startAdornment: <InputAdornment position="start">$</InputAdornment> },
            htmlInput: { inputMode: "decimal" },
          }}
          sx={{ width: 180 }}
        />
        <Button type="submit" variant="outlined" disabled={pending}>
          {current == null ? "Use this price" : "Update"}
        </Button>
      </Stack>
      {error && <Alert severity="error">{error}</Alert>}
    </Stack>
  );
}

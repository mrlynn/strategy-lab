"use client";

import DeleteOutline from "@mui/icons-material/DeleteOutlined";
import EditOutlined from "@mui/icons-material/EditOutlined";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import IconButton from "@mui/material/IconButton";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { longTermFrom, sharesText, type SaleLot, type TaxSale } from "@strategy-lab/shared";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  addBuyAction,
  addSaleAction,
  deleteSaleAction,
  updateSaleAction,
  type BuyForm,
  type SaleForm,
} from "@/app/taxes/actions";
import { day, money } from "@/lib/format";

const mdy = (d: string | null) =>
  d ? `${+d.slice(5, 7)}/${+d.slice(8, 10)}/${d.slice(0, 4)}` : "";
const EMPTY: SaleForm = { symbol: "", shares: "", acquired: "", sold: "", proceeds: "", cost: "" };

/** Every lot sold in the year, with its gain, term and any wash-sale note. */
export function SalesTable({ lots, sales }: { lots: SaleLot[]; sales: TaxSale[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<{ id: string | null; form: SaleForm } | null>(null);
  const [pending, start] = useTransition();
  const byId = new Map(sales.map((s) => [s.id, s]));

  const edit = (id: string) => {
    const s = byId.get(id);
    if (!s) return;
    setEditing({
      id,
      form: {
        symbol: s.symbol,
        shares: String(s.shares),
        acquired: mdy(s.acquired),
        sold: mdy(s.sold),
        proceeds: String(+s.proceeds.toFixed(2)),
        cost: s.cost != null ? String(+s.cost.toFixed(2)) : "",
      },
    });
  };

  return (
    <Stack spacing={1.5}>
      {lots.length > 0 && (
        <Box sx={{ overflowX: "auto" }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Stock</TableCell>
                <TableCell align="right">Shares</TableCell>
                <TableCell>Bought</TableCell>
                <TableCell>Sold</TableCell>
                <TableCell>Kind</TableCell>
                <TableCell align="right">You got</TableCell>
                <TableCell align="right">You paid</TableCell>
                <TableCell align="right">Gain or loss</TableCell>
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {lots.map((l, i) => {
                const wash = l.washReported + l.washFound;
                return (
                  <TableRow key={`${l.saleId}-${i}`}>
                    <TableCell sx={{ fontWeight: 700 }}>
                      {l.symbol}
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ display: "block", fontWeight: 400 }}
                      >
                        {l.account}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">{sharesText(l.shares)}</TableCell>
                    <TableCell>
                      {l.acquired ? (
                        day(l.acquired)
                      ) : (
                        <Chip size="small" color="warning" variant="outlined" label="unknown" />
                      )}
                    </TableCell>
                    <TableCell>{day(l.sold)}</TableCell>
                    <TableCell>
                      <Tooltip
                        title={
                          l.acquired
                            ? l.term === "long"
                              ? "Held more than a year: lower long-term rates."
                              : `Held a year or less: taxed like pay. It would have been long term from ${day(longTermFrom(l.acquired))}.`
                            : l.termFrom === "file"
                              ? "As your broker's file says."
                              : "No date bought, so the lab assumes short term (the higher tax). Add the date to fix it."
                        }
                      >
                        <Chip
                          size="small"
                          label={l.term === "long" ? "Long term" : "Short term"}
                          color={l.term === "long" ? "success" : "default"}
                          variant={l.termFrom === "assumed" ? "outlined" : "filled"}
                        />
                      </Tooltip>
                    </TableCell>
                    <TableCell align="right">{money(l.proceeds)}</TableCell>
                    <TableCell align="right">
                      {l.cost != null ? (
                        <>
                          {money(l.cost)}
                          {l.basisFrom === "matched" && (
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              sx={{ display: "block" }}
                            >
                              from your buys
                            </Typography>
                          )}
                        </>
                      ) : (
                        <Chip
                          size="small"
                          color="warning"
                          label="add it"
                          onClick={() => edit(l.saleId)}
                        />
                      )}
                    </TableCell>
                    <TableCell
                      align="right"
                      sx={{
                        fontWeight: 700,
                        color:
                          l.taxGain < 0 ? "error.main" : l.taxGain > 0 ? "success.main" : undefined,
                      }}
                    >
                      {money(l.taxGain)}
                      {wash > 0.005 && (
                        <Tooltip
                          title={
                            l.washFound > 0
                              ? `You bought ${l.symbol} again within 30 days (${l.washBuys.map((b) => `${day(b.date)}${b.source === "vest" ? ", a stock award vest" : ""}`).join("; ")}), so ${money(l.washFound)} of this loss doesn't count yet. Your broker didn't report it, probably because the buy was in another account.`
                              : `Your broker disallowed ${money(l.washReported)} of this loss as a wash sale.`
                          }
                        >
                          <Chip size="small" color="warning" label="wash sale" sx={{ ml: 1 }} />
                        </Tooltip>
                      )}
                    </TableCell>
                    <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                      <IconButton
                        size="small"
                        aria-label="Edit sale"
                        onClick={() => edit(l.saleId)}
                      >
                        <EditOutlined fontSize="small" />
                      </IconButton>
                      <IconButton
                        size="small"
                        aria-label="Delete sale"
                        disabled={pending}
                        onClick={() =>
                          start(async () => {
                            await deleteSaleAction(l.saleId);
                            router.refresh();
                          })
                        }
                      >
                        <DeleteOutline fontSize="small" />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Box>
      )}
      <Stack direction="row" spacing={1}>
        <Button variant="outlined" onClick={() => setEditing({ id: null, form: EMPTY })}>
          Add a sale by hand
        </Button>
        <AddBuyButton />
      </Stack>
      {editing && (
        <SaleDialog
          id={editing.id}
          initial={editing.form}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            router.refresh();
          }}
        />
      )}
    </Stack>
  );
}

function SaleDialog({
  id,
  initial,
  onClose,
  onSaved,
}: {
  id: string | null;
  initial: SaleForm;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [v, setV] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = (k: keyof SaleForm) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setV((o) => ({ ...o, [k]: e.target.value }));
  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{id ? "Fix this sale" : "Add a sale"}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Stack direction="row" spacing={1.5}>
            <TextField
              size="small"
              label="Ticker"
              value={v.symbol}
              onChange={set("symbol")}
              sx={{ width: 130 }}
            />
            <TextField
              size="small"
              label="Shares sold"
              value={v.shares}
              onChange={set("shares")}
              fullWidth
            />
          </Stack>
          <Stack direction="row" spacing={1.5}>
            <TextField
              size="small"
              label="Date bought"
              value={v.acquired}
              onChange={set("acquired")}
              placeholder="3/15/2025"
              helperText="For RSUs, the vest date"
              fullWidth
            />
            <TextField
              size="small"
              label="Date sold"
              value={v.sold}
              onChange={set("sold")}
              placeholder="6/1/2026"
              fullWidth
            />
          </Stack>
          <Stack direction="row" spacing={1.5}>
            <TextField
              size="small"
              label="What you got ($, after fees)"
              value={v.proceeds}
              onChange={set("proceeds")}
              fullWidth
            />
            <TextField
              size="small"
              label="What you paid ($, total)"
              value={v.cost}
              onChange={set("cost")}
              helperText="For RSUs: shares × the price on the vest day"
              fullWidth
            />
          </Stack>
          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="contained"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = id ? await updateSaleAction(id, v) : await addSaleAction(v);
              if (!r.ok) setError(r.error);
              else onSaved();
            })
          }
        >
          {pending ? "Saving…" : "Save"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

const EMPTY_BUY: BuyForm = { symbol: "", shares: "", date: "", price: "" };

/** A buy typed in by hand: lets the lab match sales and spot wash sales. */
function AddBuyButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [v, setV] = useState(EMPTY_BUY);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = (k: keyof BuyForm) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setV((o) => ({ ...o, [k]: e.target.value }));
  return (
    <>
      <Button variant="text" onClick={() => setOpen(true)}>
        Add a buy by hand
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Add a buy</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Buys let the lab work out what you paid for shares you later sold, and catch wash sales
            (buying back within 30 days of selling at a loss).
          </Typography>
          <Stack spacing={2}>
            <Stack direction="row" spacing={1.5}>
              <TextField
                size="small"
                label="Ticker"
                value={v.symbol}
                onChange={set("symbol")}
                sx={{ width: 130 }}
              />
              <TextField
                size="small"
                label="Shares"
                value={v.shares}
                onChange={set("shares")}
                fullWidth
              />
            </Stack>
            <Stack direction="row" spacing={1.5}>
              <TextField
                size="small"
                label="Date"
                value={v.date}
                onChange={set("date")}
                placeholder="3/15/2026"
                fullWidth
              />
              <TextField
                size="small"
                label="Price per share ($)"
                value={v.price}
                onChange={set("price")}
                fullWidth
              />
            </Stack>
            {error && <Alert severity="error">{error}</Alert>}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button color="inherit" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            variant="contained"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await addBuyAction(v);
                if (!r.ok) return setError(r.error);
                setOpen(false);
                setV(EMPTY_BUY);
                setError(null);
                router.refresh();
              })
            }
          >
            {pending ? "Saving…" : "Save"}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

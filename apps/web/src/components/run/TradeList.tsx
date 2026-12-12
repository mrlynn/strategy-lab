"use client";

import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import KeyboardArrowRightIcon from "@mui/icons-material/KeyboardArrowRight";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Collapse from "@mui/material/Collapse";
import IconButton from "@mui/material/IconButton";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TablePagination from "@mui/material/TablePagination";
import TableRow from "@mui/material/TableRow";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import { EXIT_REASON_GLOSSARY, type ExitReason } from "@strategy-lab/shared";
import { Fragment, useMemo, useState } from "react";
import { Term } from "@/components/Term";
import { day, money, signedPct } from "@/lib/format";
import type { TradeItem } from "@/lib/views";
import { TickerLink } from "@/components/links";

const REASON_LABEL: Record<ExitReason, string> = {
  rule: "Sell rule",
  stopLoss: "Stop loss",
  trailingStop: "Trailing stop",
  takeProfit: "Take profit",
  timeStop: "Time stop",
  endOfData: "Still open",
};

function TradeRow({ t }: { t: TradeItem }) {
  const [open, setOpen] = useState(false);
  const reason: ExitReason = t.exit?.reason ?? "endOfData";
  const win = t.pnl > 0;
  return (
    <Fragment>
      <TableRow
        hover
        onClick={() => setOpen((o) => !o)}
        sx={{ cursor: "pointer", "& > td": { borderBottom: open ? "none" : undefined } }}
      >
        <TableCell padding="checkbox">
          <IconButton size="small" aria-label={open ? "Hide details" : "Show why"}>
            {open ? (
              <KeyboardArrowDownIcon fontSize="small" />
            ) : (
              <KeyboardArrowRightIcon fontSize="small" />
            )}
          </IconButton>
        </TableCell>
        <TableCell sx={{ fontWeight: 600 }}>
          <TickerLink symbol={t.symbol} />
        </TableCell>
        <TableCell>{day(t.entry.date)}</TableCell>
        <TableCell align="right">{money(t.entry.price)}</TableCell>
        <TableCell>{t.exit ? day(t.exit.date) : "—"}</TableCell>
        <TableCell align="right">{t.exit ? money(t.exit.price) : "—"}</TableCell>
        <TableCell>
          <Term k={reason}>
            <Chip
              size="small"
              variant="outlined"
              label={REASON_LABEL[reason]}
              color={
                reason === "stopLoss" ? "error" : reason === "endOfData" ? "default" : "primary"
              }
            />
          </Term>
        </TableCell>
        <TableCell align="right">{t.barsHeld}</TableCell>
        <TableCell
          align="right"
          sx={{ color: win ? "success.main" : "error.main", whiteSpace: "nowrap" }}
        >
          {money(t.pnl, 0)}
        </TableCell>
        <TableCell align="right" sx={{ color: win ? "success.main" : "error.main" }}>
          {signedPct(t.pnlPct)}
        </TableCell>
        <TableCell>
          <Chip
            size="small"
            label={t.period === "inSample" ? "Training" : "Test"}
            variant={t.period === "inSample" ? "outlined" : "filled"}
          />
        </TableCell>
      </TableRow>
      <TableRow>
        <TableCell colSpan={11} sx={{ py: 0 }}>
          <Collapse in={open} unmountOnExit>
            <Stack spacing={1} sx={{ py: 1.5, pl: 6 }}>
              <Typography variant="body2">
                <b>Why it bought:</b> {t.entry.why}
              </Typography>
              <Typography variant="body2">
                <b>Why it sold:</b>{" "}
                {t.exit?.why ??
                  "It didn't: the test ended while this was still held, so it's valued at the last close."}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {t.shares.toLocaleString("en-US")} shares. Bought at the {day(t.entry.date)} open of{" "}
                {money(t.entry.open)} a share; slippage cost {money(t.entry.slippage)} in total
                {t.entry.commission ? ` and commission ${money(t.entry.commission)}` : ""}.
                {t.exit &&
                  ` Sold at the ${day(t.exit.date)} open of ${money(t.exit.open)} a share; slippage cost ${money(t.exit.slippage)}${t.exit.commission ? ` and commission ${money(t.exit.commission)}` : ""}.`}
                {t.dividends ? ` Dividends received while holding: ${money(t.dividends)}.` : ""}
              </Typography>
            </Stack>
          </Collapse>
        </TableCell>
      </TableRow>
    </Fragment>
  );
}

/** Every simulated trade, with the reason for each buy and sale one click away. */
export function TradeList({ trades }: { trades: TradeItem[] }) {
  const [period, setPeriod] = useState<"all" | "inSample" | "outOfSample">("all");
  const [page, setPage] = useState(0);
  const [perPage, setPerPage] = useState(25);
  const shown = useMemo(
    () => (period === "all" ? trades : trades.filter((t) => t.period === period)),
    [trades, period],
  );
  const counts = useMemo(() => {
    const out: Partial<Record<ExitReason, number>> = {};
    for (const t of shown) {
      const r = t.exit?.reason ?? "endOfData";
      out[r] = (out[r] ?? 0) + 1;
    }
    return out;
  }, [shown]);

  return (
    <Box>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={2}
        sx={{ alignItems: { sm: "center" }, mb: 1 }}
      >
        <ToggleButtonGroup
          size="small"
          exclusive
          value={period}
          onChange={(_, v) => {
            if (v) {
              setPeriod(v);
              setPage(0);
            }
          }}
        >
          <ToggleButton value="all">All ({trades.length})</ToggleButton>
          <ToggleButton value="inSample">Training</ToggleButton>
          <ToggleButton value="outOfSample">Test</ToggleButton>
        </ToggleButtonGroup>
        <Typography variant="body2" color="text.secondary">
          How they ended:{" "}
          {(Object.keys(counts) as ExitReason[])
            .map((r) => `${counts[r]} ${EXIT_REASON_GLOSSARY[r].term.toLowerCase()}`)
            .join(", ") || "none"}
          . Click a trade to see why it was bought and sold.
        </Typography>
      </Stack>
      <Box sx={{ overflowX: "auto" }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell padding="checkbox" />
              <TableCell>Ticker</TableCell>
              <TableCell>Bought</TableCell>
              <TableCell align="right">Price</TableCell>
              <TableCell>Sold</TableCell>
              <TableCell align="right">Price</TableCell>
              <TableCell>Why sold</TableCell>
              <TableCell align="right">Days</TableCell>
              <TableCell align="right">Profit</TableCell>
              <TableCell align="right">%</TableCell>
              <TableCell>Period</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {shown.length === 0 && (
              <TableRow>
                <TableCell colSpan={11}>
                  <Typography variant="body2" color="text.secondary">
                    No trades in this period.
                  </Typography>
                </TableCell>
              </TableRow>
            )}
            {shown.slice(page * perPage, page * perPage + perPage).map((t) => (
              <TradeRow key={t.id} t={t} />
            ))}
          </TableBody>
        </Table>
      </Box>
      <TablePagination
        component="div"
        count={shown.length}
        page={page}
        onPageChange={(_, p) => setPage(p)}
        rowsPerPage={perPage}
        onRowsPerPageChange={(e) => {
          setPerPage(Number(e.target.value));
          setPage(0);
        }}
        rowsPerPageOptions={[25, 50, 100]}
      />
      <Typography variant="caption" color="text.secondary">
        Prices are what you&apos;d actually have paid that day (not adjusted for later splits),
        after slippage. Profit includes commissions and dividends. A trade counts in the period it
        was bought in.
      </Typography>
    </Box>
  );
}

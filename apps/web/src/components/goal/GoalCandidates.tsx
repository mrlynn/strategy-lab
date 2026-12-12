"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useState, useTransition } from "react";
import { MAX_GOAL_CANDIDATES, type GoalSettings } from "@strategy-lab/shared";
import { fetchPrices, saveGoalAction } from "@/app/goal/actions";
import { TickerLink } from "@/components/links";
import { money, pct, signedPct } from "@/lib/format";
import { yearsText } from "./years";

/** What one past-history simulation boils down to, for the table. */
export interface GoalSummary {
  /** Share of starts that reached the goal by year 1..10 (null = not enough history). */
  shares: (number | null)[];
  typicalYears: number | null;
  worstDrop: number;
  worstYear: number | null;
  historyYears: number;
  firstDate: string;
}

export interface CandidateRow {
  symbol: string;
  name: string | null;
  isFund: boolean;
  why: "owned" | "mine" | "picked";
  mine: GoalSummary | null;
  spy: GoalSummary | null;
}

const HORIZONS = [3, 5, 7, 10];

function note(r: CandidateRow, start: number): string | null {
  const h = r.mine;
  if (!h) return "No prices yet. They download in the background; refresh in a minute.";
  if (h.historyYears < 4)
    return `Only ${h.historyYears.toFixed(1)} years of prices, too few to say much about a goal years away.`;
  if (!r.isFund)
    return `One company. Its worst fall here was ${pct(-h.worstDrop, 0)}: ${money(start, 0)} would have dropped to ${money(start * (1 + h.worstDrop), 0)} at the low.`;
  return null;
}

/** Tickers you're looking at, each replayed toward your goal next to SPY over the same years. */
export function GoalCandidates({
  goal,
  rows,
  suggested,
}: {
  goal: GoalSettings;
  rows: CandidateRow[];
  suggested: boolean;
}) {
  const router = useRouter();
  const [horizon, setHorizon] = useState(5);
  const [input, setInput] = useState("");
  const [pending, startTransition] = useTransition();
  const symbols = rows.map((r) => r.symbol);

  const saveList = (list: string[]) =>
    startTransition(async () => {
      await saveGoalAction({ ...goal, candidates: list });
      router.refresh();
    });
  const add = () => {
    const extra = input
      .toUpperCase()
      .split(/[\s,]+/)
      .filter((s) => /^[A-Z][A-Z0-9.-]{0,9}$/.test(s));
    setInput("");
    if (extra.length) saveList([...new Set([...symbols, ...extra])].slice(0, MAX_GOAL_CANDIDATES));
  };
  const missing = rows.filter((r) => !r.mine).map((r) => r.symbol);
  const shareAt = (h: GoalSummary | null) => h?.shares[horizon - 1] ?? null;

  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} sx={{ alignItems: "center" }}>
        <TextField
          size="small"
          label="Add tickers"
          placeholder="e.g. VTI, MSFT"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
          sx={{ minWidth: 220 }}
        />
        <Button onClick={add} disabled={pending || !input.trim()}>
          Add
        </Button>
        <Box sx={{ flexGrow: 1 }} />
        <Typography variant="body2" color="text.secondary">
          Reached the goal within
        </Typography>
        <ToggleButtonGroup
          size="small"
          exclusive
          value={horizon}
          onChange={(_, v) => v && setHorizon(v)}
        >
          {HORIZONS.map((y) => (
            <ToggleButton key={y} value={y}>
              {y} yrs
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      </Stack>

      {suggested && rows.length > 0 && (
        <Typography variant="body2" color="text.secondary">
          Starting with what you own and your stocks. Add or remove tickers and the list is saved
          for next time.
        </Typography>
      )}
      {missing.length > 0 && (
        <Alert
          severity="info"
          action={
            <Button
              size="small"
              disabled={pending}
              onClick={() => startTransition(() => fetchPrices(missing))}
            >
              Download
            </Button>
          }
        >
          No prices yet for {missing.join(", ")}. Download them, then refresh in a minute.
        </Alert>
      )}

      {rows.length === 0 ? (
        <Typography color="text.secondary">
          Nothing here yet. Add a ticker you&apos;re curious about, or find ideas on Look up &amp;
          screen.
        </Typography>
      ) : (
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Ticker</TableCell>
                <TableCell align="right">Got there within {horizon} yrs</TableCell>
                <TableCell align="right">SPY, same years</TableCell>
                <TableCell align="right">Half got there by</TableCell>
                <TableCell align="right">Worst fall</TableCell>
                <TableCell align="right">Worst 12 months</TableCell>
                <TableCell>Look closer</TableCell>
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((r) => {
                const n = note(r, goal.start);
                const mine = shareAt(r.mine);
                const spy = shareAt(r.spy);
                return (
                  <Fragment key={r.symbol}>
                    <TableRow sx={n ? { "& td": { borderBottom: 0 } } : undefined}>
                      <TableCell>
                        <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                          <TickerLink symbol={r.symbol} sx={{ fontWeight: 600 }} />
                          {r.why === "owned" && <Chip size="small" label="you own" />}
                          {r.isFund && <Chip size="small" variant="outlined" label="fund" />}
                        </Stack>
                        {r.name && (
                          <Typography variant="caption" color="text.secondary">
                            {r.name}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell align="right" sx={{ fontWeight: 600 }}>
                        {r.mine ? (mine == null ? "—" : pct(mine, 0)) : "—"}
                      </TableCell>
                      <TableCell align="right" sx={{ color: "text.secondary" }}>
                        {spy == null ? "—" : pct(spy, 0)}
                      </TableCell>
                      <TableCell align="right">
                        {r.mine ? yearsText(r.mine.typicalYears, true) : "—"}
                        {r.spy && r.mine && (
                          <Typography variant="caption" color="text.secondary" component="div">
                            SPY {yearsText(r.spy.typicalYears, true)}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell align="right">
                        {r.mine ? pct(-r.mine.worstDrop, 0) : "—"}
                      </TableCell>
                      <TableCell align="right">
                        {r.mine?.worstYear == null ? "—" : signedPct(r.mine.worstYear, 0)}
                      </TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={1.5} sx={{ whiteSpace: "nowrap" }}>
                          <Link
                            component={NextLink}
                            href={`/research/check?symbol=${r.symbol}&amount=${goal.start}`}
                          >
                            Buy check
                          </Link>
                          <Link component={NextLink} href={`/compare?symbols=${r.symbol},SPY`}>
                            Vs SPY
                          </Link>
                          <Link
                            component={NextLink}
                            href={`/stocks/${r.symbol}#try-a-rule-on-${r.symbol.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
                            data-quicklook-skip
                          >
                            Test rules
                          </Link>
                        </Stack>
                      </TableCell>
                      <TableCell padding="checkbox">
                        <Button
                          size="small"
                          color="inherit"
                          disabled={pending}
                          onClick={() => saveList(symbols.filter((s) => s !== r.symbol))}
                          aria-label={`Remove ${r.symbol}`}
                        >
                          ×
                        </Button>
                      </TableCell>
                    </TableRow>
                    {n && (
                      <TableRow>
                        <TableCell colSpan={8} sx={{ pt: 0 }}>
                          <Typography variant="caption" color="text.secondary">
                            {n}
                          </Typography>
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Stack>
  );
}

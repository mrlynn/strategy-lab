"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import LinearProgress from "@mui/material/LinearProgress";
import Popover from "@mui/material/Popover";
import Stack from "@mui/material/Stack";
import Tab from "@mui/material/Tab";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Tabs from "@mui/material/Tabs";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import AddAlertIcon from "@mui/icons-material/AddAlertOutlined";
import CandlestickChartIcon from "@mui/icons-material/CandlestickChartOutlined";
import { SCANS, runScan, type ScanId, type ScanRow } from "@strategy-lab/shared";
import NextLink from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Term } from "@/components/Term";
import { AlertForm } from "@/components/live/AlertForm";
import { StockLogo } from "@/components/stocks/StockLogo";
import { money, signedPct } from "@/lib/format";
import type { ScanPayload, ScanList } from "@/lib/live/scanner";

const PHASE: Record<ScanPayload["phase"], string> = {
  pre: "Pre-market",
  open: "Market open",
  after: "After hours",
  closed: "Market closed",
};

function tone(x: number | null | undefined) {
  return x == null ? undefined : x > 0 ? "success.main" : x < 0 ? "error.main" : undefined;
}

/** Live lists of stocks that are moving: gaps, big movers, new highs and lows, busy trading. */
export function Scanner() {
  const [list, setList] = useState<ScanList>("sp500");
  const [scanId, setScanId] = useState<ScanId>("gap-up");
  const [data, setData] = useState<ScanPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [alertFor, setAlertFor] = useState<{ el: HTMLElement; row: ScanRow } | null>(null);

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = async () => {
      try {
        const res = await fetch(`/api/scanner?list=${list}`, { cache: "no-store" });
        const body = (await res.json()) as ScanPayload;
        if (stop) return;
        setData(body);
        timer = setTimeout(load, body.phase === "closed" ? 10 * 60_000 : 30_000);
      } catch {
        if (!stop) timer = setTimeout(load, 30_000);
      } finally {
        if (!stop) setLoading(false);
      }
    };
    setLoading(true);
    void load();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [list]);

  const counts = useMemo(() => {
    const out = {} as Record<ScanId, number>;
    for (const s of SCANS) out[s.id] = data ? runScan(data.rows, s.id, 999).length : 0;
    return out;
  }, [data]);
  const rows = useMemo(() => (data ? runScan(data.rows, scanId, 40) : []), [data, scanId]);
  const def = SCANS.find((s) => s.id === scanId)!;
  const pre = data?.phase === "pre";

  return (
    <Stack spacing={2}>
      <Stack direction="row" sx={{ gap: 1.5, alignItems: "center", flexWrap: "wrap" }}>
        <ToggleButtonGroup
          size="small"
          exclusive
          value={list}
          onChange={(_, v: ScanList | null) => v && setList(v)}
          aria-label="Stocks to scan"
        >
          <ToggleButton value="sp500">
            <Term k="sp500">S&amp;P 500</Term>
          </ToggleButton>
          <Tooltip title="Your desk watchlist, My stocks and what you own.">
            <ToggleButton value="mine">My stocks</ToggleButton>
          </Tooltip>
        </ToggleButtonGroup>
        {data && !data.noKeys && (
          <>
            <Chip
              size="small"
              color={data.phase === "open" ? "success" : "default"}
              variant={data.phase === "open" ? "filled" : "outlined"}
              label={PHASE[data.phase]}
            />
            <Typography variant="caption" color="text.secondary">
              {data.rows.length} of {data.universe} stocks · updated{" "}
              {new Date(data.asOf).toLocaleTimeString("en-US", {
                timeZone: "America/New_York",
                hour: "numeric",
                minute: "2-digit",
                second: "2-digit",
              })}{" "}
              New York time
              {data.phase === "closed"
                ? ` · showing the session of ${data.day}`
                : " · refreshes every 30 seconds"}
            </Typography>
          </>
        )}
      </Stack>

      {data?.noKeys && (
        <Alert severity="info">
          The scanner needs free Alpaca API keys (ALPACA_API_KEY_ID and ALPACA_API_SECRET_KEY in
          .env.local). Run <code>npm run setup</code> to add them.
        </Alert>
      )}
      {data?.error && <Alert severity="warning">{data.error}</Alert>}
      {pre && (
        <Alert severity="info" variant="outlined">
          Before the 9:30 AM bell, &ldquo;gapping&rdquo; compares the latest{" "}
          <Term k="extendedHours">pre-market</Term> price with last night&apos;s close. Volume and
          new highs fill in once the market opens.
        </Alert>
      )}

      <Card>
        {loading && <LinearProgress />}
        <Tabs
          value={scanId}
          onChange={(_, v: ScanId) => setScanId(v)}
          variant="scrollable"
          scrollButtons="auto"
          sx={{ borderBottom: 1, borderColor: "divider", px: 1 }}
        >
          {SCANS.map((s) => (
            <Tab
              key={s.id}
              value={s.id}
              label={
                <Stack direction="row" sx={{ gap: 0.75, alignItems: "center" }}>
                  <span>{s.label}</span>
                  <Chip size="small" label={counts[s.id]} sx={{ height: 20 }} />
                </Stack>
              }
              sx={{ textTransform: "none" }}
            />
          ))}
        </Tabs>
        <CardContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
            <Term k={def.term}>{def.label}</Term>: {def.what}
          </Typography>
          {rows.length === 0 ? (
            <Typography color="text.secondary" sx={{ py: 3, textAlign: "center" }}>
              {loading ? "Scanning…" : "Nothing matches right now."}
            </Typography>
          ) : (
            <Box sx={{ overflowX: "auto" }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Stock</TableCell>
                    <TableCell align="right">Price</TableCell>
                    <TableCell align="right">
                      <Term k="dayChange">Today</Term>
                    </TableCell>
                    <TableCell align="right">
                      <Term k="gap">Gap</Term>
                    </TableCell>
                    <TableCell align="right">
                      <Term k="relativeVolume">Volume vs normal</Term>
                    </TableCell>
                    <TableCell align="right">
                      <Term k="vwap">vs VWAP</Term>
                    </TableCell>
                    <TableCell>
                      <Term k="week52High">Year range</Term>
                    </TableCell>
                    <TableCell />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {rows.map((r) => (
                    <TableRow key={r.symbol} hover>
                      <TableCell>
                        <Stack direction="row" sx={{ gap: 1, alignItems: "center" }}>
                          <StockLogo symbol={r.symbol} size={22} />
                          <Box>
                            <Typography
                              component={NextLink}
                              href={`/stocks/${r.symbol}`}
                              variant="body2"
                              sx={{
                                fontWeight: 700,
                                color: "text.primary",
                                textDecoration: "none",
                              }}
                            >
                              {r.symbol}
                            </Typography>
                            {r.name && (
                              <Typography
                                variant="caption"
                                color="text.secondary"
                                sx={{ display: "block", maxWidth: 220 }}
                                noWrap
                              >
                                {r.name}
                              </Typography>
                            )}
                          </Box>
                        </Stack>
                      </TableCell>
                      <TableCell align="right" sx={{ fontVariantNumeric: "tabular-nums" }}>
                        {money(r.price)}
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={{
                          color: tone(r.changePct),
                          fontWeight: 600,
                          fontVariantNumeric: "tabular-nums",
                        }}
                      >
                        {signedPct(r.changePct)}
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={{ color: tone(r.gapPct), fontVariantNumeric: "tabular-nums" }}
                      >
                        {signedPct(r.gapPct)}
                      </TableCell>
                      <TableCell align="right" sx={{ fontVariantNumeric: "tabular-nums" }}>
                        {r.relVolume == null ? (
                          "—"
                        ) : (
                          <Box
                            component="span"
                            sx={{
                              fontWeight: r.relVolume >= 2 ? 700 : 400,
                              color: r.relVolume >= 2 ? "warning.main" : undefined,
                            }}
                          >
                            {r.relVolume.toFixed(1)}×
                          </Box>
                        )}
                      </TableCell>
                      <TableCell align="right">
                        {r.aboveVwap == null ? (
                          "—"
                        ) : (
                          <Chip
                            size="small"
                            variant="outlined"
                            color={r.aboveVwap ? "success" : "error"}
                            label={r.aboveVwap ? "Above" : "Below"}
                          />
                        )}
                      </TableCell>
                      <TableCell>
                        {r.newHigh52 ? (
                          <Chip size="small" color="success" label="New high" />
                        ) : r.newLow52 ? (
                          <Chip size="small" color="error" label="New low" />
                        ) : r.high52 ? (
                          <Typography variant="caption" color="text.secondary">
                            {signedPct(r.price / r.high52 - 1)} from high
                          </Typography>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                        <Tooltip title="Open on the Trading desk">
                          <IconButton
                            size="small"
                            component={NextLink}
                            href={`/desk?symbol=${r.symbol}`}
                            aria-label={`Chart ${r.symbol}`}
                          >
                            <CandlestickChartIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Add a live alert">
                          <IconButton
                            size="small"
                            onClick={(e) => setAlertFor({ el: e.currentTarget, row: r })}
                            aria-label={`Alert for ${r.symbol}`}
                          >
                            <AddAlertIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Box>
          )}
        </CardContent>
      </Card>
      <Popover
        open={!!alertFor}
        anchorEl={alertFor?.el}
        onClose={() => setAlertFor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
      >
        {alertFor && (
          <Box sx={{ p: 2, maxWidth: 520 }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>
              Alert for {alertFor.row.symbol}
            </Typography>
            <AlertForm
              symbol={alertFor.row.symbol}
              lastDate={data?.day ?? new Date().toISOString().slice(0, 10)}
              lastPrice={alertFor.row.price}
              compact
              onSaved={() => setTimeout(() => setAlertFor(null), 600)}
            />
            <Button size="small" sx={{ mt: 1 }} onClick={() => setAlertFor(null)}>
              Close
            </Button>
          </Box>
        )}
      </Popover>
    </Stack>
  );
}

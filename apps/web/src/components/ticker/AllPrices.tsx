"use client";

import Box from "@mui/material/Box";
import Link from "@mui/material/Link";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import type { LiveQuote } from "@strategy-lab/shared";
import NextLink from "next/link";
import { StockLogo } from "@/components/stocks/StockLogo";
import { DaySpark } from "./TickerParts";
import { arrowFor, fmtChange, fmtPct, fmtPrice, toneFor } from "./format";
import type { Flash } from "./useLiveTicker";

/**
 * Every ticker price at once, as a still table: easier to read than the moving
 * strip, and the way in for keyboard and screen-reader users.
 */
export function AllPrices({
  symbols,
  quotes,
  flashes,
  chart,
  showFlash,
  footer,
}: {
  symbols: readonly string[];
  quotes: Record<string, LiveQuote>;
  flashes: Record<string, Flash>;
  chart: boolean;
  showFlash: boolean;
  footer: string;
}) {
  const anyExt = symbols.some((s) => quotes[s]?.ext);
  return (
    <Box
      sx={{
        width: { xs: "calc(100vw - 32px)", sm: "max-content" },
        minWidth: { sm: 480 },
        maxWidth: "calc(100vw - 32px)",
        maxHeight: "70vh",
        overflow: "auto",
      }}
    >
      <Table size="small" stickyHeader aria-label="Ticker prices">
        <TableHead>
          <TableRow>
            <TableCell>Stock</TableCell>
            <TableCell align="right">Price</TableCell>
            <TableCell align="right">Change</TableCell>
            {chart && <TableCell align="center">Today</TableCell>}
            {anyExt && <TableCell align="right">Extended hours</TableCell>}
          </TableRow>
        </TableHead>
        <TableBody>
          {symbols.map((s) => {
            const q = quotes[s];
            const f = flashes[s];
            return (
              <TableRow
                key={s}
                hover
                sx={{ "& > td": { height: 44, py: 0.5, verticalAlign: "middle" } }}
              >
                <TableCell>
                  <Link
                    component={NextLink}
                    href={`/stocks/${encodeURIComponent(s)}`}
                    underline="hover"
                    color="inherit"
                    sx={{ display: "inline-flex", alignItems: "center", gap: 1, fontWeight: 600 }}
                  >
                    <StockLogo symbol={s} size={20} />
                    {s}
                  </Link>
                </TableCell>
                <TableCell align="right" sx={{ fontVariantNumeric: "tabular-nums" }}>
                  {q?.price == null ? (
                    "—"
                  ) : (
                    <Box
                      component="span"
                      key={showFlash && f && !q.ext ? f.n : "still"}
                      className={showFlash && f && !q.ext ? `tk-flash-${f.dir}` : undefined}
                      sx={{ px: 0.5, borderRadius: 0.75 }}
                    >
                      {fmtPrice(q.price)}
                    </Box>
                  )}
                </TableCell>
                <TableCell
                  align="right"
                  sx={{
                    color: toneFor(q?.changePct ?? null),
                    fontVariantNumeric: "tabular-nums",
                    whiteSpace: "nowrap",
                  }}
                >
                  {q?.changePct == null
                    ? "—"
                    : `${arrowFor(q.changePct)} ${fmtChange(q.change ?? 0)} (${fmtPct(q.changePct, true)})`}
                </TableCell>
                {chart && (
                  <TableCell align="center">
                    {q && q.spark.some((v) => v != null) ? (
                      <Box sx={{ display: "inline-flex", verticalAlign: "middle" }}>
                        <DaySpark q={q} width={88} height={24} />
                      </Box>
                    ) : (
                      <Typography variant="caption" color="text.disabled">
                        —
                      </Typography>
                    )}
                  </TableCell>
                )}
                {anyExt && (
                  <TableCell
                    align="right"
                    sx={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}
                  >
                    {q?.ext ? (
                      <>
                        <Typography component="span" variant="caption" color="text.secondary">
                          {q.ext.kind === "pre" ? "Pre-market " : "After hours "}
                        </Typography>
                        {fmtPrice(q.ext.price)}{" "}
                        <Box component="span" sx={{ color: toneFor(q.ext.changePct) }}>
                          {fmtPct(q.ext.changePct, true)}
                        </Box>
                      </>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                )}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <Typography
        variant="caption"
        color="text.secondary"
        component="p"
        sx={{ px: 2, py: 1.25, borderTop: 1, borderColor: "divider" }}
      >
        {footer}
      </Typography>
    </Box>
  );
}

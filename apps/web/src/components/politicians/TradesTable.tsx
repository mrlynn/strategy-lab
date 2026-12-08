"use client";

import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Collapse from "@mui/material/Collapse";
import IconButton from "@mui/material/IconButton";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import { Fragment, useState, type ReactNode } from "react";
import { TextLink } from "@/components/links";
import { Term } from "@/components/Term";
import { day, money, signedPct } from "@/lib/format";
import {
  CHAMBER_LABEL,
  OWNER_LABEL,
  TYPE_LABEL,
  placeLabel,
  shortAmount,
  type TradeView,
} from "@/lib/politician-filters";
import { PersonAvatar } from "./PersonBits";
import { StockLogo } from "../stocks/StockLogo";

/** Renders a header cell; sortable lists pass one that adds a sort arrow. */
export type SortHeader = (key: string, label: ReactNode, align?: "right") => ReactNode;

/** Plain, unsortable headers (the stock page's short list). */
export const plainHeader: SortHeader = (key, label, align) => (
  <TableCell key={key} align={align}>
    {label}
  </TableCell>
);

/** Tighter cells so the columns fit a laptop screen without scrolling. */
export const compact = {
  "& td, & th": { px: 0.75 },
  "& td:first-of-type, & th:first-of-type": { pl: 2.5 },
  "& td:last-of-type, & th:last-of-type": { pr: 2 },
} as const;

const THIS_YEAR = new Date().getFullYear().toString();
/** "Dec 7" this year, "Dec 7, 2025" before. */
const shortDay = (d: string) => (d.startsWith(THIS_YEAR) ? day(d).replace(/, \d{4}$/, "") : day(d));

const changeColor = (x: number) => (x >= 0 ? "success.main" : "error.main");

/** A share price: cents under $1,000, whole dollars above. */
const price = (x: number) => money(x, x >= 1000 ? 0 : 2);

/** 12.3 -> "12", 0.42 -> "0.4", 15384 -> "15,384". */
const shareCount = (x: number) =>
  x < 10
    ? (Math.round(x * 10) / 10).toLocaleString("en-US")
    : Math.round(x).toLocaleString("en-US");

/**
 * Reported trades, one row each, with an estimated share price. A row opens to
 * show the reported range, a rough share count and the prices around the trade.
 */
export function TradesTable({
  rows,
  mode,
  sortHeader = plainHeader,
}: {
  rows: TradeView[];
  /** "all" shows who traded; "person" and "stock" leave out the column the page is about. */
  mode: "all" | "person" | "stock";
  /** Sortable lists pass a header that adds sort arrows. */
  sortHeader?: SortHeader;
}) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  const toggle = (id: string) =>
    setOpen((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const columns = 9 - (mode === "person" ? 1 : 0) - (mode === "stock" ? 1 : 0);
  return (
    <Table size="small" sx={compact}>
      <TableHead>
        <TableRow>
          {sortHeader("disclosed", "Made public")}
          {mode !== "person" && sortHeader("name", "Who")}
          <TableCell>What</TableCell>
          {mode !== "stock" && sortHeader("symbol", "Stock")}
          {sortHeader("amount", <Term k="amountRange">Amount</Term>)}
          <TableCell align="right">
            <Term k="estimatedPrice">Price</Term>
          </TableCell>
          {sortHeader("traded", "Traded")}
          <TableCell align="right">
            <Term k="copyTrade">$1,000 copied</Term>
          </TableCell>
          <TableCell padding="checkbox" />
        </TableRow>
      </TableHead>
      <TableBody>
        {rows.map((t) => {
          const isOpen = open.has(t.id);
          const p = t.prices;
          return (
            <Fragment key={t.id}>
              <TableRow
                hover
                onClick={(e) => {
                  // Links inside the row keep working; anywhere else opens the details.
                  if ((e.target as HTMLElement).closest("a, button")) return;
                  toggle(t.id);
                }}
                sx={{ cursor: "pointer", "& > td": isOpen ? { borderBottom: "none" } : {} }}
              >
                <TableCell sx={{ whiteSpace: "nowrap" }}>{shortDay(t.disclosedDate)}</TableCell>
                {mode !== "person" && (
                  <TableCell>
                    <Stack direction="row" sx={{ gap: 1.25, alignItems: "center" }}>
                      <PersonAvatar
                        name={t.memberName}
                        party={t.party}
                        photoId={t.photoId}
                        size={28}
                      />
                      <Box sx={{ minWidth: 0 }}>
                        <TextLink
                          href={`/politicians/${t.memberKey}`}
                          sx={{ fontWeight: 600, whiteSpace: "nowrap" }}
                        >
                          {t.memberName}
                        </TextLink>
                        <Typography variant="caption" color="text.secondary" component="div">
                          {t.party ? `${t.party} · ` : ""}
                          {CHAMBER_LABEL[t.chamber]} {placeLabel(t.chamber, t.state)}
                        </Typography>
                      </Box>
                    </Stack>
                  </TableCell>
                )}
                <TableCell>
                  <Chip
                    size="small"
                    label={TYPE_LABEL[t.type]}
                    color={
                      t.type === "buy"
                        ? "success"
                        : t.type === "sell" || t.type === "partial-sell"
                          ? "error"
                          : "default"
                    }
                  />
                  {t.owner !== "self" && t.owner !== "unknown" && (
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      component="div"
                      sx={{ mt: 0.25 }}
                    >
                      {OWNER_LABEL[t.owner]}
                    </Typography>
                  )}
                </TableCell>
                {mode !== "stock" && (
                  <TableCell>
                    <Stack direction="row" sx={{ gap: 1.25, alignItems: "center" }}>
                      {t.symbol ? (
                        <StockLogo symbol={t.symbol} size={28} />
                      ) : (
                        <Box sx={{ width: 28, flexShrink: 0 }} />
                      )}
                      <Box sx={{ minWidth: 0 }}>
                        {t.symbol && t.copyable ? (
                          <TextLink href={`/stocks/${t.symbol}`} sx={{ fontWeight: 700 }}>
                            {t.symbol}
                          </TextLink>
                        ) : (
                          <Typography component="span" sx={{ fontWeight: 600 }}>
                            {t.symbol ?? ""}
                          </Typography>
                        )}
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          component="div"
                          sx={{ maxWidth: 130 }}
                          noWrap
                          title={t.assetName}
                        >
                          {t.assetName}
                          {t.assetType && t.assetType !== "Stock" ? ` (${t.assetType})` : ""}
                        </Typography>
                      </Box>
                    </Stack>
                  </TableCell>
                )}
                <TableCell sx={{ whiteSpace: "nowrap" }}>
                  <Tooltip title={t.amountText}>
                    <span>{shortAmount(t.amountMin, t.amountMax)}</span>
                  </Tooltip>
                  {p?.shares && (
                    <Typography variant="caption" color="text.secondary" component="div">
                      ~{shareCount(p.shares.low)}
                      {p.shares.high != null ? `–${shareCount(p.shares.high)}` : "+"} shares
                    </Typography>
                  )}
                </TableCell>
                <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                  {p?.traded ? (
                    <>
                      {price(p.traded.close)}
                      {p.latest && p.sinceTrade != null && (
                        <Typography variant="caption" color="text.secondary" component="div">
                          now {price(p.latest.close)}{" "}
                          <Typography
                            component="span"
                            variant="caption"
                            color={changeColor(p.sinceTrade)}
                          >
                            {signedPct(p.sinceTrade)}
                          </Typography>
                        </Typography>
                      )}
                    </>
                  ) : (
                    <Typography variant="caption" color="text.disabled">
                      —
                    </Typography>
                  )}
                </TableCell>
                <TableCell sx={{ whiteSpace: "nowrap" }}>
                  {shortDay(t.tradeDate)}
                  <Typography
                    variant="caption"
                    color={t.lateDays > 45 ? "warning.main" : "text.secondary"}
                    component="div"
                  >
                    {t.lateDays}d to report
                  </Typography>
                </TableCell>
                <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                  {t.copied ? (
                    <>
                      {money(t.copied.value, 0)}{" "}
                      <Typography
                        component="span"
                        variant="body2"
                        color={changeColor(t.copied.change)}
                      >
                        {signedPct(t.copied.change)}
                      </Typography>
                    </>
                  ) : t.copyPending ? (
                    <Typography variant="caption" color="text.secondary">
                      Buys at the next open
                    </Typography>
                  ) : (
                    ""
                  )}
                </TableCell>
                <TableCell padding="checkbox">
                  <IconButton
                    size="small"
                    aria-label={isOpen ? "Hide details" : "Show details"}
                    aria-expanded={isOpen}
                    onClick={() => toggle(t.id)}
                  >
                    <KeyboardArrowDownIcon
                      fontSize="small"
                      sx={{
                        transition: "transform 150ms",
                        transform: isOpen ? "rotate(180deg)" : "none",
                      }}
                    />
                  </IconButton>
                </TableCell>
              </TableRow>
              <TableRow>
                <TableCell colSpan={columns} sx={{ py: 0, ...(isOpen ? {} : { border: 0 }) }}>
                  <Collapse in={isOpen} unmountOnExit>
                    <TradeDetails t={t} />
                  </Collapse>
                </TableCell>
              </TableRow>
            </Fragment>
          );
        })}
      </TableBody>
    </Table>
  );
}

function Fact({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <Box>
      <Typography
        variant="overline"
        color="text.secondary"
        component="div"
        sx={{ lineHeight: 1.6 }}
      >
        {label}
      </Typography>
      <Typography variant="body2" component="div">
        {children}
      </Typography>
    </Box>
  );
}

/** Everything the report says about one trade, plus price estimates from stored prices. */
function TradeDetails({ t }: { t: TradeView }) {
  const p = t.prices;
  const verb = t.type === "buy" ? "bought" : t.type === "exchange" ? "exchanged" : "sold";
  return (
    <Box sx={{ py: 2, pl: 0.5 }}>
      <Box
        sx={{
          display: "grid",
          gap: 2,
          gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)", lg: "repeat(4, 1fr)" },
        }}
      >
        <Fact label={<Term k="amountRange">Amount reported</Term>}>
          {t.amountText}
          {p?.shares && p.traded && (
            <Typography variant="caption" color="text.secondary" component="div">
              About {shareCount(p.shares.low)}
              {p.shares.high != null ? ` to ${shareCount(p.shares.high)}` : " or more"} shares at{" "}
              {price(p.traded.close)}
              {p.shares.mid != null ? ` (middle of the range: ~${shareCount(p.shares.mid)})` : ""}
            </Typography>
          )}
        </Fact>
        <Fact label={`When they ${verb}`}>
          {day(t.tradeDate)}
          {p?.traded ? (
            <Typography variant="caption" color="text.secondary" component="div">
              {p.tradedExact ? "Closed at" : `Market closed; ${day(p.traded.date)} closed at`}{" "}
              {price(p.traded.close)}, traded between {price(p.traded.low)} and{" "}
              {price(p.traded.high)} that day
            </Typography>
          ) : null}
        </Fact>
        <Fact label="When the report went public">
          {day(t.disclosedDate)}{" "}
          <Typography component="span" variant="caption" color="text.secondary">
            ({t.lateDays} days later)
          </Typography>
          {p?.reported && (
            <Typography variant="caption" color="text.secondary" component="div">
              Closed at {price(p.reported.close)}
            </Typography>
          )}
        </Fact>
        <Fact label="Latest price">
          {p?.latest ? (
            <>
              {price(p.latest.close)}{" "}
              <Typography component="span" variant="caption" color="text.secondary">
                ({day(p.latest.date)})
              </Typography>
              <Typography variant="caption" color="text.secondary" component="div">
                {p.sinceTrade != null && (
                  <>
                    <Typography
                      component="span"
                      variant="caption"
                      color={changeColor(p.sinceTrade)}
                    >
                      {signedPct(p.sinceTrade)}
                    </Typography>{" "}
                    since they traded
                  </>
                )}
                {p.sinceTrade != null && p.sinceReport != null && " · "}
                {p.sinceReport != null && (
                  <>
                    <Typography
                      component="span"
                      variant="caption"
                      color={changeColor(p.sinceReport)}
                    >
                      {signedPct(p.sinceReport)}
                    </Typography>{" "}
                    since the report
                  </>
                )}
              </Typography>
            </>
          ) : (
            "No stored prices"
          )}
        </Fact>
      </Box>
      <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 1.5 }}>
        {p?.traded
          ? "Prices are estimates from daily market prices: reports give a dollar range and a date, never the price paid. Changes include dividends."
          : t.copyable
            ? "No prices stored for this ticker yet. They download each evening for recent trades and for people you follow."
            : "Not a stock or fund with a market price (for example a bond, option or private holding), so there's no price to show."}
        {p?.splitSince
          ? " The stock has split since, so the old and new prices aren't directly comparable."
          : ""}{" "}
        {OWNER_LABEL[t.owner] !== OWNER_LABEL.unknown && (
          <>
            <Term k="tradeOwner">Account</Term>: {OWNER_LABEL[t.owner].toLowerCase()}.{" "}
          </>
        )}
        {t.theirs && (
          <>
            $1,000 at their own timing would be {money(t.theirs.value, 0)} (
            {signedPct(t.theirs.change)}), which nobody outside could have done.{" "}
          </>
        )}
        <Link href={t.url} target="_blank" rel="noopener noreferrer">
          Open the original report
        </Link>
      </Typography>
    </Box>
  );
}

"use client";

import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Chip from "@mui/material/Chip";
import FormControlLabel from "@mui/material/FormControlLabel";
import IconButton from "@mui/material/IconButton";
import LinearProgress from "@mui/material/LinearProgress";
import Link from "@mui/material/Link";
import MenuItem from "@mui/material/MenuItem";
import Pagination from "@mui/material/Pagination";
import Select from "@mui/material/Select";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TableSortLabel from "@mui/material/TableSortLabel";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import SearchOffIcon from "@mui/icons-material/SearchOff";
import StarIcon from "@mui/icons-material/Star";
import StarBorderIcon from "@mui/icons-material/StarBorder";
import type { PoliticianSummary } from "@strategy-lab/shared";
import { useRouter } from "next/navigation";
import { useCallback, useTransition, type ReactNode } from "react";
import { followAction, unfollowAction } from "@/app/politicians/actions";
import { TextLink } from "@/components/links";
import { Term } from "@/components/Term";
import { day, int, money, signedPct } from "@/lib/format";
import {
  AMOUNTS,
  CHAMBER_LABEL,
  DEFAULTS,
  OWNER_LABEL,
  PERIODS,
  TYPE_LABEL,
  filtersHref,
  hasFilters,
  placeLabel,
  shortAmount,
  type PoliticianFilters,
  type TradeView,
} from "@/lib/politician-filters";
import { PartyBadge, PersonAvatar } from "./PersonBits";
import { PoliticianSearch } from "./PoliticianSearch";

export interface Paged<T> {
  rows: T[];
  total: number;
  page: number;
  pageSize: number;
}

/**
 * Search, filter, sort and page through reported trades (or the people who
 * made them). Every choice lives in the URL, so the server does the work and
 * the back button undoes it.
 */
export function PoliticianExplorer({
  mode,
  base,
  filters: f,
  extra = {},
  trades,
  people,
  followingCount = 0,
  periodLabel,
}: {
  /** "all" is the main page; "person" is one person's own trades. */
  mode: "all" | "person";
  base: string;
  filters: PoliticianFilters;
  /** Other URL settings on the page to keep while filtering. */
  extra?: Record<string, string>;
  trades?: Paged<TradeView>;
  people?: Paged<PoliticianSummary>;
  followingCount?: number;
  periodLabel?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const href = useCallback(
    (patch: Partial<PoliticianFilters>) => {
      const h = filtersHref(base, f, patch);
      const keep = new URLSearchParams(extra).toString();
      return keep ? `${h}${h.includes("?") ? "&" : "?"}${keep}` : h;
    },
    [base, f, extra],
  );
  const go = useCallback(
    (patch: Partial<PoliticianFilters>) =>
      start(() => router.replace(href(patch), { scroll: false })),
    [href, router],
  );
  const onSearch = useCallback((q: string) => go({ q }), [go]);
  const isPeople = mode === "all" && f.view === "people";
  const paged = isPeople ? people : trades;
  const total = paged?.total ?? 0;

  const segmented = <V extends string>(
    label: string,
    value: V,
    choices: [V, string][],
    onPick: (v: V) => void,
  ) => (
    <ToggleButtonGroup
      size="small"
      exclusive
      value={value}
      aria-label={label}
      onChange={(_, v: V | null) => v != null && onPick(v)}
    >
      {choices.map(([v, l]) => (
        <ToggleButton key={v} value={v} sx={{ px: 1.5, py: 0.4 }}>
          {l}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );

  const sortKey = f.sort || (isPeople ? "trades" : "disclosed");
  const sortHeader = (key: string, label: ReactNode, align?: "right") => {
    const active = sortKey === key;
    const natural = key === "name" || key === "symbol" ? "asc" : "desc";
    const dir = active ? (isPeople ? natural : f.dir) : natural;
    return (
      <TableCell align={align} sortDirection={active ? dir : false}>
        <TableSortLabel
          active={active}
          direction={dir}
          onClick={() =>
            isPeople
              ? go({ sort: key, dir: "desc" })
              : go({
                  sort: key,
                  dir: active ? (f.dir === "asc" ? "desc" : "asc") : natural,
                })
          }
        >
          {label}
        </TableSortLabel>
      </TableCell>
    );
  };

  const summary = isPeople
    ? `${int(total)} ${total === 1 ? "person" : "people"}`
    : `${int(total)} ${total === 1 ? "trade" : "trades"}`;

  return (
    <Card>
      <Box sx={{ p: { xs: 2, md: 2.5 }, pb: 1.5 }}>
        <Stack spacing={1.5}>
          <PoliticianSearch
            value={f.q}
            onSearch={onSearch}
            suggest={mode === "all"}
            placeholder={
              mode === "all"
                ? "Search people, tickers, companies or states"
                : "Search their trades: ticker or company"
            }
          />
          <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap", alignItems: "center" }}>
            {mode === "all" &&
              segmented(
                "Show",
                f.view,
                [
                  ["trades", "Trades"],
                  ["people", "People"],
                ],
                (view) => go({ view }),
              )}
            {!isPeople &&
              segmented(
                "Bought or sold",
                f.side,
                [
                  ["all", "Buys & sells"],
                  ["buy", "Buys"],
                  ["sell", "Sells"],
                ],
                (side) => go({ side }),
              )}
            {mode === "all" &&
              segmented(
                "Chamber",
                f.chamber || "both",
                [
                  ["both", "House & Senate"],
                  ["house", "House"],
                  ["senate", "Senate"],
                ],
                (c) => go({ chamber: c === "both" ? "" : c }),
              )}
            {mode === "all" &&
              segmented(
                "Party",
                f.party || "any",
                [
                  ["any", "Any party"],
                  ["D", "Democrat"],
                  ["R", "Republican"],
                  ["I", "Independent"],
                ],
                (p) => go({ party: p === "any" ? "" : p }),
              )}
          </Stack>
          <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap", alignItems: "center" }}>
            {mode === "all" && (
              <Select
                size="small"
                value={f.period}
                onChange={(e) => go({ period: e.target.value as PoliticianFilters["period"] })}
                inputProps={{ "aria-label": "Reported in" }}
              >
                {PERIODS.map((p) => (
                  <MenuItem key={p.value} value={p.value}>
                    Reported {p.label.toLowerCase()}
                  </MenuItem>
                ))}
              </Select>
            )}
            {!isPeople && (
              <Select
                size="small"
                value={f.min}
                onChange={(e) => go({ min: Number(e.target.value) })}
                inputProps={{ "aria-label": "Amount" }}
              >
                {AMOUNTS.map((a) => (
                  <MenuItem key={a.value} value={a.value}>
                    {a.label}
                  </MenuItem>
                ))}
              </Select>
            )}
            {mode === "all" && (
              <Chip
                icon={f.following ? <StarIcon /> : <StarBorderIcon />}
                label={`People I follow${followingCount ? ` (${followingCount})` : ""}`}
                color={f.following ? "primary" : "default"}
                variant={f.following ? "filled" : "outlined"}
                onClick={() => go({ following: !f.following })}
              />
            )}
            {mode === "all" && !isPeople && (
              <Tooltip title="Bonds, options, private companies and other things you can't simply buy on the stock market. Hidden by default so the list shows stocks and funds.">
                <FormControlLabel
                  sx={{ ml: 0.5 }}
                  control={
                    <Switch
                      size="small"
                      checked={f.everything}
                      onChange={(e) => go({ everything: e.target.checked })}
                    />
                  }
                  label={<Typography variant="body2">Include bonds & other assets</Typography>}
                />
              </Tooltip>
            )}
            <Box sx={{ flexGrow: 1 }} />
            <Typography variant="body2" color="text.secondary" aria-live="polite">
              {summary}
              {mode === "all" && periodLabel ? ` ${periodLabel}` : ""}
            </Typography>
            {hasFilters({ ...f, ...(mode === "person" ? { period: DEFAULTS.period } : {}) }) && (
              <Button
                size="small"
                onClick={() =>
                  go({
                    q: "",
                    side: "all",
                    chamber: "",
                    party: "",
                    period: DEFAULTS.period,
                    min: 0,
                    everything: false,
                    following: false,
                  })
                }
              >
                Clear all
              </Button>
            )}
          </Stack>
        </Stack>
      </Box>
      <Box sx={{ height: 3 }}>
        {pending && <LinearProgress sx={{ height: 3, borderRadius: 0 }} />}
      </Box>
      <Box sx={{ opacity: pending ? 0.6 : 1, transition: "opacity 150ms", overflowX: "auto" }}>
        {total === 0 ? (
          <EmptyResults
            f={f}
            mode={mode}
            followingCount={followingCount}
            onClear={() =>
              go({
                q: "",
                side: "all",
                chamber: "",
                party: "",
                min: 0,
                following: false,
                everything: false,
              })
            }
            onAllTime={() => go({ period: "all" })}
          />
        ) : isPeople && people ? (
          <PeopleTable rows={people.rows} sortHeader={sortHeader} />
        ) : trades ? (
          <TradesTable rows={trades.rows} mode={mode} sortHeader={sortHeader} />
        ) : null}
      </Box>
      {paged && total > paged.pageSize && (
        <Stack
          direction="row"
          sx={{
            alignItems: "center",
            justifyContent: "space-between",
            p: 2,
            gap: 1,
            flexWrap: "wrap",
          }}
        >
          <Typography variant="body2" color="text.secondary">
            {int((paged.page - 1) * paged.pageSize + 1)}–
            {int(Math.min(paged.page * paged.pageSize, total))} of {int(total)}
          </Typography>
          <Pagination
            page={paged.page}
            count={Math.ceil(total / paged.pageSize)}
            shape="rounded"
            onChange={(_, page) => {
              go({ page });
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
        </Stack>
      )}
      {!isPeople && total > 0 && (
        <Typography variant="caption" color="text.secondary" component="p" sx={{ px: 2.5, pb: 2 }}>
          “$1,000 copied” buys at the market open after the report went public and values it at the
          latest close, dividends included. A blank means the lab has no prices for that ticker yet
          (they download each evening for recent purchases and for people you follow), or it
          isn&apos;t a stock or fund.
        </Typography>
      )}
    </Card>
  );
}

type SortHeader = (key: string, label: ReactNode, align?: "right") => ReactNode;

/** Tighter cells so eight columns fit a laptop screen without scrolling. */
const compact = {
  "& td, & th": { px: 1 },
  "& td:first-of-type, & th:first-of-type": { pl: 2.5 },
  "& td:last-of-type, & th:last-of-type": { pr: 2.5 },
} as const;

const wide = { display: { xs: "none", md: "table-cell" } } as const;

const THIS_YEAR = new Date().getFullYear().toString();
/** "Dec 7" this year, "Dec 7, 2025" before. */
const shortDay = (d: string) => (d.startsWith(THIS_YEAR) ? day(d).replace(/, \d{4}$/, "") : day(d));

const changeColor = (x: number) => (x >= 0 ? "success.main" : "error.main");

function TradesTable({
  rows,
  mode,
  sortHeader,
}: {
  rows: TradeView[];
  mode: "all" | "person";
  sortHeader: SortHeader;
}) {
  return (
    <Table size="small" sx={compact}>
      <TableHead>
        <TableRow>
          {sortHeader("disclosed", "Made public")}
          {mode === "all" && sortHeader("name", "Who")}
          <TableCell>What</TableCell>
          {sortHeader("symbol", "Stock")}
          {sortHeader("amount", <Term k="amountRange">Amount</Term>)}
          {sortHeader("traded", "Traded")}
          {sortHeader("delay", <Term k="reportDelay">Delay</Term>, "right")}
          <TableCell align="right">
            <Term k="copyTrade">$1,000 copied</Term>
          </TableCell>
          {mode === "person" && <TableCell align="right">At their date</TableCell>}
          {mode === "person" && <TableCell sx={wide} />}
        </TableRow>
      </TableHead>
      <TableBody>
        {rows.map((t) => (
          <TableRow key={t.id} hover>
            <TableCell sx={{ whiteSpace: "nowrap" }}>{shortDay(t.disclosedDate)}</TableCell>
            {mode === "all" && (
              <TableCell>
                <Stack direction="row" sx={{ gap: 1.25, alignItems: "center" }}>
                  <PersonAvatar name={t.memberName} party={t.party} size={28} />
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
                  <Term k="tradeOwner">{OWNER_LABEL[t.owner]}</Term>
                </Typography>
              )}
            </TableCell>
            <TableCell>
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
                sx={{ maxWidth: 200 }}
                noWrap
                title={t.assetName}
              >
                {t.assetName}
                {t.assetType && t.assetType !== "Stock" ? ` (${t.assetType})` : ""}
              </Typography>
            </TableCell>
            <TableCell sx={{ whiteSpace: "nowrap" }}>
              <Tooltip title={t.amountText}>
                <span>{shortAmount(t.amountMin, t.amountMax)}</span>
              </Tooltip>
            </TableCell>
            <TableCell sx={{ whiteSpace: "nowrap" }}>{shortDay(t.tradeDate)}</TableCell>
            <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
              <Typography
                component="span"
                variant="body2"
                color={t.lateDays > 45 ? "warning.main" : "inherit"}
              >
                {t.lateDays}d
              </Typography>
            </TableCell>
            <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
              {t.copied ? (
                <>
                  {money(t.copied.value, 0)}{" "}
                  <Typography component="span" variant="body2" color={changeColor(t.copied.change)}>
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
            {mode === "person" && (
              <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                {t.theirs ? (
                  <Typography component="span" variant="body2" color="text.secondary">
                    {money(t.theirs.value, 0)} {signedPct(t.theirs.change)}
                  </Typography>
                ) : (
                  ""
                )}
              </TableCell>
            )}
            {mode === "person" && (
              <TableCell sx={wide}>
                <Link href={t.url} target="_blank" rel="noopener noreferrer" variant="body2">
                  Report
                </Link>
              </TableCell>
            )}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function PeopleTable({ rows, sortHeader }: { rows: PoliticianSummary[]; sortHeader: SortHeader }) {
  return (
    <Table size="small" sx={compact}>
      <TableHead>
        <TableRow>
          {sortHeader("name", "Who")}
          {sortHeader("trades", "Trades", "right")}
          {sortHeader("buys", "Buys", "right")}
          {sortHeader("sells", "Sells", "right")}
          {sortHeader("delay", <Term k="reportDelay">Typical delay</Term>, "right")}
          <TableCell sx={wide}>Most traded</TableCell>
          {sortHeader("recent", "Last report")}
          <TableCell padding="checkbox" />
        </TableRow>
      </TableHead>
      <TableBody>
        {rows.map((p) => (
          <TableRow key={p.memberKey} hover>
            <TableCell>
              <Stack direction="row" sx={{ gap: 1.25, alignItems: "center" }}>
                <PersonAvatar name={p.memberName} party={p.party} />
                <Box sx={{ minWidth: 0 }}>
                  <TextLink href={`/politicians/${p.memberKey}`} sx={{ fontWeight: 600 }}>
                    {p.memberName}
                  </TextLink>
                  <Typography variant="caption" color="text.secondary" component="div">
                    {CHAMBER_LABEL[p.chamber]} {placeLabel(p.chamber, p.state)}
                  </Typography>
                </Box>
                <PartyBadge party={p.party} />
              </Stack>
            </TableCell>
            <TableCell align="right">{int(p.trades)}</TableCell>
            <TableCell align="right">{int(p.buys)}</TableCell>
            <TableCell align="right">{int(p.sells)}</TableCell>
            <TableCell align="right">
              {p.medianLateDays == null ? "—" : `${p.medianLateDays} days`}
            </TableCell>
            <TableCell sx={wide}>
              <Stack direction="row" sx={{ gap: 0.5, flexWrap: "wrap" }}>
                {p.topSymbols.map((s) => (
                  <Chip key={s} size="small" variant="outlined" label={s} />
                ))}
              </Stack>
            </TableCell>
            <TableCell sx={{ whiteSpace: "nowrap" }}>{day(p.lastDisclosed)}</TableCell>
            <TableCell padding="checkbox">
              <FollowStar memberKey={p.memberKey} name={p.memberName} followed={!!p.followed} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function FollowStar({
  memberKey,
  name,
  followed,
}: {
  memberKey: string;
  name: string;
  followed: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const label = followed ? `Stop following ${name}` : `Follow ${name}`;
  return (
    <Tooltip title={label}>
      <span>
        <IconButton
          size="small"
          aria-label={label}
          aria-pressed={followed}
          disabled={pending}
          color={followed ? "warning" : "default"}
          onClick={() =>
            start(async () => {
              await (followed ? unfollowAction(memberKey) : followAction(memberKey));
              router.refresh();
            })
          }
        >
          {followed ? <StarIcon fontSize="small" /> : <StarBorderIcon fontSize="small" />}
        </IconButton>
      </span>
    </Tooltip>
  );
}

function EmptyResults({
  f,
  mode,
  followingCount,
  onClear,
  onAllTime,
}: {
  f: PoliticianFilters;
  mode: "all" | "person";
  followingCount: number;
  onClear: () => void;
  onAllTime: () => void;
}) {
  const noneFollowed = f.following && followingCount === 0;
  const title = noneFollowed
    ? "You don't follow anyone yet"
    : f.q
      ? `Nothing matches “${f.q}”`
      : "Nothing matches these filters";
  const hint = noneFollowed
    ? "Open anyone's page, or switch to People, and tap the star to follow them. Their trades will collect here."
    : f.q
      ? "Try a last name (Pelosi), a ticker (NVDA), a company (Microsoft) or a state (TX). Every word has to match, so fewer words find more."
      : "Loosen a filter or two to see more.";
  return (
    <Stack spacing={1.5} sx={{ alignItems: "center", textAlign: "center", py: 6, px: 2 }}>
      <SearchOffIcon sx={{ fontSize: 40, color: "text.disabled" }} />
      <Typography variant="h3">{title}</Typography>
      <Typography color="text.secondary" sx={{ maxWidth: 460 }}>
        {hint}
      </Typography>
      <Stack direction="row" spacing={1}>
        {mode === "all" && f.period !== "all" && !noneFollowed && (
          <Button variant="contained" onClick={onAllTime}>
            Search all time
          </Button>
        )}
        <Button
          variant={mode === "all" && f.period !== "all" ? "outlined" : "contained"}
          onClick={onClear}
        >
          Clear filters
        </Button>
      </Stack>
    </Stack>
  );
}

"use client";

import CloseIcon from "@mui/icons-material/Close";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Divider from "@mui/material/Divider";
import Drawer from "@mui/material/Drawer";
import IconButton from "@mui/material/IconButton";
import LinearProgress from "@mui/material/LinearProgress";
import Link from "@mui/material/Link";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import NextLink from "next/link";
import { usePathname } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { StockLogo } from "@/components/stocks/StockLogo";
import { Term } from "@/components/Term";
import { useLiveTicker } from "@/components/ticker/useLiveTicker";
import { day, money, pct, signedPct } from "@/lib/format";
import type { QuickLookData } from "@/lib/quick-look";
import { QuickLookChart } from "./QuickLookChart";
import { stockLinkSymbol, stockPath } from "./stock-links";

interface QuickLookApi {
  /** Show the quick-look panel for a ticker over the current page. */
  open: (symbol: string) => void;
}

const QuickLookContext = createContext<QuickLookApi>({ open: () => {} });

let opener: ((symbol: string) => void) | null = null;

/** Open the quick-look panel from anywhere, even outside React's tree. */
export function openQuickLook(symbol: string) {
  opener?.(symbol);
}

export function useQuickLook(): QuickLookApi {
  return useContext(QuickLookContext);
}

/** True for clicks the browser should handle itself: new tab, new window, download. */
function wantsBrowser(e: MouseEvent | React.MouseEvent) {
  return e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey;
}

/**
 * Click handler for things that aren't links (table rows, buttons) but stand
 * for a ticker: a plain click opens the quick look, Cmd/Ctrl-click opens the
 * full page in a new tab (a new window in the Mac app).
 */
export function quickLookClick(symbol: string) {
  return (e: React.MouseEvent) => {
    if (wantsBrowser(e)) {
      if (e.button === 0 || e.button === 1) window.open(stockPath(symbol), "_blank");
      return;
    }
    openQuickLook(symbol);
  };
}

/**
 * Every link to a stock's page (/stocks/NVDA) opens a quick look over the
 * current page instead of leaving it. The link is still a real link, so
 * Cmd-click, Ctrl-click and middle-click open the full page in a new tab the
 * way a browser always does, and "Open full page" goes there in this tab.
 * Links to a section (/stocks/NVDA#news) still go to the page. Add
 * `data-quicklook-skip` to a link (or a parent) to keep its old behavior.
 */
export function QuickLookProvider({ children }: { children: ReactNode }) {
  const [symbol, setSymbol] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  const show = useCallback((s: string) => {
    setSymbol(s.toUpperCase());
    setOpen(true);
  }, []);

  useEffect(() => {
    opener = show;
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || wantsBrowser(e)) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      if (a.closest("[data-quicklook-skip]")) return;
      // A link to a section of the page ("/stocks/NVDA#news") means that section: go there.
      if (a.hash) return;
      const s = stockLinkSymbol(a.href, window.location.origin);
      // Already on that stock's page: let the link do what it says (often a #section).
      if (!s || window.location.pathname === stockPath(s)) return;
      e.preventDefault();
      show(s);
    };
    // Capture phase: runs before Next's <Link> handler, which then sees defaultPrevented.
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      if (opener === show) opener = null;
    };
  }, [show]);

  // Moving to another page (for example "Open full page") closes the panel.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setOpen(false);
  }

  const api = useMemo(() => ({ open: show }), [show]);
  return (
    <QuickLookContext.Provider value={api}>
      {children}
      <Drawer
        anchor="right"
        open={open}
        onClose={() => setOpen(false)}
        container={() => document.fullscreenElement ?? document.body}
        data-assistant-exclude
        slotProps={{
          paper: {
            role: "dialog",
            "aria-modal": true,
            "aria-labelledby": "quick-look-title",
            sx: { width: { xs: "100%", sm: 500 }, maxWidth: "100%" },
          },
        }}
      >
        {symbol && <QuickLookPanel key={symbol} symbol={symbol} onClose={() => setOpen(false)} />}
      </Drawer>
    </QuickLookContext.Provider>
  );
}

type Load =
  | { state: "loading" }
  | { state: "error"; message: string }
  | { state: "done"; data: QuickLookData };

function useQuickLookData(symbol: string): Load {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const ctrl = new AbortController();
    fetch(`/api/quick-look/${encodeURIComponent(symbol)}`, { signal: ctrl.signal })
      .then(async (r) => {
        if (!r.ok)
          throw new Error(r.status === 401 ? "Please sign in again." : `Error ${r.status}`);
        setLoad({ state: "done", data: (await r.json()) as QuickLookData });
      })
      .catch((err: unknown) => {
        if (ctrl.signal.aborted) return;
        setLoad({ state: "error", message: err instanceof Error ? err.message : String(err) });
      });
    return () => ctrl.abort();
  }, [symbol, tick]);
  // While the worker downloads a new ticker's prices, check back every few seconds.
  const fetching = load.state === "done" && load.data.status === "fetching";
  useEffect(() => {
    if (!fetching) return;
    const t = setTimeout(() => setTick((n) => n + 1), 3000);
    return () => clearTimeout(t);
  }, [fetching, tick]);
  return load;
}

const NO_QUOTES: never[] = [];

function QuickLookPanel({ symbol, onClose }: { symbol: string; onClose: () => void }) {
  const load = useQuickLookData(symbol);
  const data = load.state === "done" ? load.data : null;
  const symbols = useMemo(() => [symbol], [symbol]);
  const live = useLiveTicker(symbols, NO_QUOTES, data?.status === "ready");
  const q = live.quotes[symbol];
  // A live price counts once it's from the same trading day as our last close or later.
  const liveNow =
    q?.price != null && data?.price && q.day >= data.price.asOf && q.changePct != null ? q : null;
  const full = stockPath(symbol);

  return (
    <Box sx={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", px: 2.5, pt: 2, pb: 1.5 }}>
        <StockLogo symbol={symbol} size={40} />
        <Box sx={{ flexGrow: 1, minWidth: 0 }}>
          <Typography id="quick-look-title" variant="h2" component="h2" sx={{ lineHeight: 1.2 }}>
            {symbol}
          </Typography>
          <Typography variant="body2" color="text.secondary" noWrap>
            {data?.name ?? (load.state === "loading" ? " " : "")}
            {data?.exchange ? ` · ${data.exchange}` : ""}
          </Typography>
        </Box>
        <Tooltip title="Open the full page in a new window">
          <IconButton
            component="a"
            href={full}
            target="_blank"
            rel="noopener"
            aria-label={`Open ${symbol} in a new window`}
          >
            <OpenInNewIcon fontSize="small" />
          </IconButton>
        </Tooltip>
        <Tooltip title="Close (Esc)">
          <IconButton onClick={onClose} aria-label="Close quick look">
            <CloseIcon />
          </IconButton>
        </Tooltip>
      </Stack>
      <Divider />

      <Box sx={{ flexGrow: 1, overflowY: "auto", px: 2.5, py: 2 }}>
        {load.state === "loading" && <LoadingBody />}
        {load.state === "error" && (
          <Alert severity="error">
            Couldn&apos;t load {symbol}: {load.message}
          </Alert>
        )}
        {data?.status === "notFound" && (
          <Alert severity="warning">
            Couldn&apos;t find prices for {symbol}. {data.message}
          </Alert>
        )}
        {data?.status === "fetching" && (
          <Stack spacing={1}>
            <Typography>
              This is the first look at {symbol}, so the app is downloading its daily prices back to
              2016. It usually takes under a minute and this panel fills in by itself.
            </Typography>
            <LinearProgress />
            {data.message && (
              <Typography variant="caption" color="text.secondary">
                {data.message}
              </Typography>
            )}
          </Stack>
        )}
        {data?.status === "ready" && data.price && (
          <Stack spacing={2.5}>
            <PriceBlock data={data} live={liveNow} />
            {data.chart && <QuickLookChart symbol={symbol} {...data.chart} />}
            {data.facts && <AtAGlance data={data} />}
            {data.owned && <Owned data={data} />}
            <AboutIt data={data} />
            <News data={data} />
          </Stack>
        )}
      </Box>

      <Divider />
      <Stack direction="row" spacing={1} sx={{ px: 2.5, py: 1.5, alignItems: "center" }}>
        <Button
          variant="contained"
          component={NextLink}
          href={full}
          data-quicklook-skip
          onClick={onClose}
        >
          Open full page
        </Button>
        <Button
          component={NextLink}
          href={`/research/check?symbol=${encodeURIComponent(symbol)}`}
          onClick={onClose}
        >
          Thinking of buying?
        </Button>
        <Box sx={{ flexGrow: 1 }} />
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ display: { xs: "none", sm: "block" } }}
        >
          Esc to close
        </Typography>
      </Stack>
    </Box>
  );
}

function LoadingBody() {
  return (
    <Stack spacing={2}>
      <Skeleton variant="text" width="40%" height={48} />
      <Skeleton variant="rounded" height={170} />
      <Skeleton variant="text" />
      <Skeleton variant="text" />
      <Skeleton variant="text" width="70%" />
    </Stack>
  );
}

function Colored({ value, children }: { value: number | null | undefined; children: ReactNode }) {
  const color =
    value == null || value === 0 ? "text.secondary" : value > 0 ? "success.main" : "error.main";
  return (
    <Box component="span" sx={{ color, fontWeight: 600 }}>
      {children}
    </Box>
  );
}

function PriceBlock({
  data,
  live,
}: {
  data: QuickLookData;
  live: { price: number | null; changePct: number | null; time: number | null } | null;
}) {
  const p = data.price!;
  const price = live?.price ?? p.lastClose;
  const change = live ? live.changePct : p.dayChangePct;
  return (
    <Box>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: "baseline", flexWrap: "wrap" }}>
        <Typography sx={{ fontSize: 34, fontWeight: 700, letterSpacing: "-0.02em" }}>
          {money(price)}
        </Typography>
        <Typography variant="h5" component="span">
          <Colored value={change}>{signedPct(change, 2)}</Colored>
        </Typography>
        {live?.time != null && (
          <Chip size="small" color="success" variant="outlined" label="Live" />
        )}
      </Stack>
      <Typography variant="body2" color="text.secondary">
        {live?.time
          ? `Latest trade ${new Date(live.time).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}. `
          : `Closing price on ${day(p.asOf)}. `}
        The percent is the <Term k="dayChange">day&apos;s change</Term> from the close before.
      </Typography>
    </Box>
  );
}

function trendText(t: NonNullable<QuickLookData["facts"]>["trend"]): ReactNode {
  switch (t) {
    case "up":
      return "The long-term trend is up: the price is above its 200-day average, and that average is rising.";
    case "down":
      return "The long-term trend is down: the price is below its 200-day average, and that average is falling.";
    case "mixed":
      return "The long-term trend is mixed: the price and its 200-day average point different ways.";
    default:
      return null;
  }
}

function AtAGlance({ data }: { data: QuickLookData }) {
  const f = data.facts!;
  const lines: ReactNode[] = [];
  if (f.y1 != null)
    lines.push(
      <>
        Over the past year it&apos;s{" "}
        <Colored value={f.y1}>
          {f.y1 >= 0 ? "up" : "down"} {pct(Math.abs(f.y1), 0)}
        </Colored>
        {f.spy1y != null && (
          <>
            {" "}
            (the whole <Term k="sp500">S&amp;P 500</Term> {f.spy1y >= 0 ? "rose" : "fell"}{" "}
            {pct(Math.abs(f.spy1y), 0)})
          </>
        )}
        .
      </>,
    );
  if (f.m1 != null)
    lines.push(
      <>
        In the last month it&apos;s{" "}
        <Colored value={f.m1}>
          {f.m1 >= 0 ? "up" : "down"} {pct(Math.abs(f.m1), 1)}
        </Colored>
        .
      </>,
    );
  lines.push(
    f.fromHigh52 > -0.0005 ? (
      <>It&apos;s at its highest close of the past year.</>
    ) : (
      <>
        It&apos;s {pct(-f.fromHigh52, 0)} below its{" "}
        <Term k="week52High">highest close of the past year</Term> ({day(f.high52Date)}).
      </>
    ),
  );
  if (f.maxDrawdown1y != null && f.maxDrawdown1y < -0.005)
    lines.push(
      <>
        Its <Term k="maxDrawdown">worst drop</Term> in the past year was {pct(-f.maxDrawdown1y, 0)}{" "}
        from a high.
      </>,
    );
  const t = trendText(f.trend);
  if (t)
    lines.push(
      <>
        <Term k="trend200">{t}</Term>
      </>,
    );
  return (
    <Box>
      <Typography variant="h3" gutterBottom>
        At a glance
      </Typography>
      <Box component="ul" sx={{ m: 0, pl: 2.5, "& li": { mb: 0.5 } }}>
        {lines.map((l, i) => (
          <Typography key={i} component="li" variant="body2">
            {l}
          </Typography>
        ))}
      </Box>
    </Box>
  );
}

function Owned({ data }: { data: QuickLookData }) {
  const o = data.owned!;
  return (
    <Box
      sx={{
        borderLeft: 4,
        borderColor: "primary.main",
        pl: 1.5,
        py: 0.5,
        bgcolor: "action.hover",
        borderRadius: 1,
      }}
    >
      <Typography variant="h3" gutterBottom>
        What you own
      </Typography>
      <Typography variant="body2">
        {o.shares.toLocaleString("en-US", { maximumFractionDigits: 4 })} shares
        {o.value != null && <>, worth {money(o.value, 0)}</>}
        {o.weight != null && (
          <>
            {" "}
            ({pct(o.weight, 0)} of <Term k="portfolioWeight">everything you own</Term>)
          </>
        )}
        .
        {o.gain != null && (
          <>
            {" "}
            <Term k="unrealizedGain">Since you bought</Term>:{" "}
            <Colored value={o.gain}>
              {o.gain >= 0 ? "+" : ""}
              {money(o.gain, 0)}
              {o.gainPct != null && ` (${signedPct(o.gainPct)})`}
            </Colored>
            .
          </>
        )}
      </Typography>
    </Box>
  );
}

function AboutIt({ data }: { data: QuickLookData }) {
  const chips = [
    data.sp500 && <Chip key="sp" size="small" color="primary" label="S&P 500" />,
    data.sector && <Chip key="sec" size="small" variant="outlined" label={data.sector} />,
    data.onMyStocks && <Chip key="my" size="small" variant="outlined" label="On My stocks" />,
  ].filter(Boolean);
  if (!data.description && !chips.length) return null;
  return (
    <Box>
      <Typography variant="h3" gutterBottom>
        About {data.name ?? data.symbol}
      </Typography>
      {chips.length > 0 && (
        <Stack direction="row" spacing={0.75} sx={{ mb: 1, flexWrap: "wrap" }}>
          {chips}
        </Stack>
      )}
      {data.description && (
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{
            display: "-webkit-box",
            WebkitLineClamp: 4,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
          }}
        >
          {data.description}
        </Typography>
      )}
    </Box>
  );
}

function News({ data }: { data: QuickLookData }) {
  return (
    <Box>
      <Typography variant="h3" gutterBottom>
        Recent news
      </Typography>
      {data.news.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          No news saved for {data.symbol} yet. The full page checks for news when you open it.
        </Typography>
      ) : (
        <Stack spacing={1.25}>
          {data.news.map((n) => (
            <Box key={n.id}>
              <Link
                href={n.url}
                target="_blank"
                rel="noopener noreferrer"
                variant="body2"
                sx={{ fontWeight: 600 }}
              >
                {n.headline}
              </Link>
              <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
                {n.outlet} · {day(n.publishedAt)}
              </Typography>
              {n.summary && (
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{
                    display: "-webkit-box",
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: "vertical",
                    overflow: "hidden",
                  }}
                >
                  {n.summary}
                </Typography>
              )}
            </Box>
          ))}
          <Link
            component={NextLink}
            href={`${stockPath(data.symbol)}#news`}
            data-quicklook-skip
            variant="body2"
          >
            All {data.symbol} news and what the AI made of it
          </Link>
        </Stack>
      )}
    </Box>
  );
}

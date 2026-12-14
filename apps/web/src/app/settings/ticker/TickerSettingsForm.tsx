"use client";

import ArrowDownIcon from "@mui/icons-material/ArrowDownward";
import ArrowUpIcon from "@mui/icons-material/ArrowUpward";
import CloseIcon from "@mui/icons-material/Close";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import FormControlLabel from "@mui/material/FormControlLabel";
import IconButton from "@mui/material/IconButton";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemText from "@mui/material/ListItemText";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import {
  MENU_BAR_STYLES,
  TICKER_MAX_SYMBOLS,
  TICKER_SPEEDS,
  cleanTicker,
  type MenuBarStyle,
  type TickerSettings,
  type TickerSpeed,
} from "@strategy-lab/shared";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { StockSearch } from "@/components/research/StockSearch";
import { saveTicker } from "../actions";

export interface SymbolStatus {
  name: string | null;
  lastDate: string | null;
  state: "ready" | "downloading" | "missing" | "not-found";
}

const shortDay = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

function statusText(s: SymbolStatus | undefined, saved: boolean): { text: string; color?: string } {
  if (!s || (!saved && s.state !== "ready"))
    return { text: "Prices download when you save", color: "text.secondary" };
  switch (s.state) {
    case "ready":
      return { text: `Prices up to ${shortDay(s.lastDate!)}`, color: "text.secondary" };
    case "downloading":
      return { text: "Downloading prices…", color: "info.main" };
    case "not-found":
      return { text: "Couldn't find this ticker. Check the spelling.", color: "warning.main" };
    default:
      return { text: "No prices yet. Start the worker (npm run dev).", color: "warning.main" };
  }
}

export function TickerSettingsForm({
  initial,
  status,
  own,
  starters,
  liveSources,
  desktop,
}: {
  initial: TickerSettings;
  status: Record<string, SymbolStatus>;
  own: string[];
  starters: string[];
  /** Which free live-price keys are in .env.local. */
  liveSources: { alpaca: boolean; finnhub: boolean };
  /** Whether this page is served by the desktop app, and on which kind of computer. */
  desktop: { inApp: boolean; os: "mac" | "windows" | "linux" };
}) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(initial.enabled);
  const [speed, setSpeed] = useState<TickerSpeed>(initial.speed);
  const [symbols, setSymbols] = useState<string[]>(initial.symbols);
  const [live, setLive] = useState(initial.live);
  const [flash, setFlash] = useState(initial.flash);
  const [chart, setChart] = useState(initial.chart);
  const [menuBar, setMenuBar] = useState(initial.menuBar);
  const [menuBarStyle, setMenuBarStyle] = useState<MenuBarStyle>(initial.menuBarStyle);
  const canLive = liveSources.alpaca || liveSources.finnhub;
  const [savedSymbols, setSavedSymbols] = useState(() => new Set(initial.symbols));
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [typed, setTyped] = useState("");
  const [searchKey, setSearchKey] = useState(0);

  const dirty = useMemo(
    () =>
      enabled !== initial.enabled ||
      speed !== initial.speed ||
      live !== initial.live ||
      flash !== initial.flash ||
      chart !== initial.chart ||
      menuBar !== initial.menuBar ||
      menuBarStyle !== initial.menuBarStyle ||
      symbols.join(",") !== initial.symbols.join(","),
    [enabled, speed, symbols, live, flash, chart, menuBar, menuBarStyle, initial],
  );
  const full = symbols.length >= TICKER_MAX_SYMBOLS;

  const add = (raw: string | string[]) => {
    const list = (Array.isArray(raw) ? raw : [raw]).map(cleanTicker).filter(Boolean) as string[];
    setMessage(null);
    if (!Array.isArray(raw) && !list.length) {
      setMessage({ ok: false, text: `"${raw}" doesn't look like a ticker (like AAPL or SPY).` });
      return;
    }
    if (!Array.isArray(raw)) {
      setTyped("");
      setSearchKey((k) => k + 1); // Clears the search box.
    }
    setSymbols((cur) => {
      const next = [...cur];
      for (const s of list) if (!next.includes(s) && next.length < TICKER_MAX_SYMBOLS) next.push(s);
      return next;
    });
  };
  const move = (i: number, by: -1 | 1) =>
    setSymbols((cur) => {
      const j = i + by;
      if (j < 0 || j >= cur.length) return cur;
      const next = [...cur];
      [next[i], next[j]] = [next[j]!, next[i]!];
      return next;
    });
  const remove = (s: string) => setSymbols((cur) => cur.filter((x) => x !== s));

  const save = () =>
    start(async () => {
      try {
        const { downloading } = await saveTicker({
          enabled,
          speed,
          symbols,
          live,
          flash,
          chart,
          menuBar,
          menuBarStyle,
        });
        setSavedSymbols(new Set(symbols));
        setMessage({
          ok: true,
          text: downloading.length
            ? `Saved. Downloading prices for ${downloading.join(", ")}; they appear in the ticker in a minute or so.`
            : menuBar && desktop.inApp
              ? `Saved. The ticker at the top of the page and in the ${desktop.os === "mac" ? "menu bar" : "system tray"} have been updated.`
              : "Saved. The ticker at the top of the page has been updated.",
        });
        router.refresh();
      } catch (e) {
        setMessage({ ok: false, text: e instanceof Error ? e.message : "Couldn't save." });
      }
    });

  const missingOwn = own.filter((s) => !symbols.includes(s));
  const missingStarters = starters.filter((s) => !symbols.includes(s));

  return (
    <Card>
      <CardContent>
        <Stack spacing={3}>
          <Box>
            <Typography variant="h2" gutterBottom>
              Price ticker
            </Typography>
            <Typography variant="body2" color="text.secondary">
              While the stock market is open (9:30 AM to 4 PM New York time, weekdays), prices
              change as trades happen. Outside those hours each stock shows its last closing price,
              with a small PRE or AH tag for trading before the open or after the close. Green with
              ▲ means higher than the day before; red with ▼ means lower.
            </Typography>
          </Box>

          <FormControlLabel
            control={<Switch checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />}
            label="Show the scrolling ticker at the top of every page"
          />

          <Box sx={{ opacity: enabled ? 1 : 0.5 }}>
            <Typography variant="subtitle2" gutterBottom>
              Live prices
            </Typography>
            <Stack spacing={0.5}>
              <FormControlLabel
                control={
                  <Switch
                    checked={live && canLive}
                    disabled={!enabled || !canLive}
                    onChange={(e) => setLive(e.target.checked)}
                  />
                }
                label="Update prices live while the market is open"
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={flash}
                    disabled={!enabled}
                    onChange={(e) => setFlash(e.target.checked)}
                  />
                }
                label="Flash a price green or red when it changes"
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={chart}
                    disabled={!enabled}
                    onChange={(e) => setChart(e.target.checked)}
                  />
                }
                label="Show a tiny chart of the day next to each price"
              />
            </Stack>
            {canLive ? (
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ display: "block", mt: 0.5 }}
              >
                Free, using{" "}
                {liveSources.alpaca
                  ? `your Alpaca keys${liveSources.finnhub ? " (with Finnhub as a backup)" : ""}`
                  : "your Finnhub key"}
                . Live prices come from IEX, one of the US stock exchanges, so a price can be a few
                cents off the official one; the official close replaces it each evening.
                {liveSources.alpaca &&
                  " Alpaca's free plan streams up to 30 tickers; any beyond that update every minute" +
                    (liveSources.finnhub ? " (or live through Finnhub)." : ".")}
              </Typography>
            ) : (
              <Alert severity="info" sx={{ mt: 1 }}>
                Live prices need a free key in <code>.env.local</code>: your Alpaca paper-trading
                keys (<code>ALPACA_API_KEY_ID</code> and <code>ALPACA_API_SECRET_KEY</code>), or a
                Finnhub key (<code>FINNHUB_API_KEY</code>). Until then the ticker shows last closing
                prices.
              </Alert>
            )}
          </Box>

          <Box sx={{ opacity: enabled || menuBar ? 1 : 0.5 }}>
            <Typography variant="subtitle2" gutterBottom>
              Speed
            </Typography>
            <ToggleButtonGroup
              exclusive
              size="small"
              value={speed}
              disabled={!enabled && !menuBar}
              onChange={(_, v: TickerSpeed | null) => v && setSpeed(v)}
              aria-label="Ticker speed"
            >
              {TICKER_SPEEDS.map((s) => (
                <ToggleButton key={s.value} value={s.value} title={s.hint}>
                  {s.label}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
            <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
              It glides to a stop while your mouse is over it, and has a pause button. The table
              button next to it lists every price at once. If your computer is set to reduce motion,
              the strip stays still (scroll it sideways) and prices don&apos;t flash.
            </Typography>
          </Box>

          <MenuBarOptions
            os={desktop.os}
            inApp={desktop.inApp}
            on={menuBar}
            style={menuBarStyle}
            onChange={setMenuBar}
            onStyle={setMenuBarStyle}
          />

          <Box sx={{ opacity: enabled || menuBar ? 1 : 0.5 }}>
            <Typography variant="subtitle2" gutterBottom>
              Tickers ({symbols.length} of up to {TICKER_MAX_SYMBOLS}), in the order they scroll by
            </Typography>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ mb: 1 }}>
              <Box sx={{ flex: 1 }}>
                <StockSearch
                  key={searchKey}
                  size="small"
                  placeholder="Add a ticker: type a symbol or company name"
                  onPick={(s) => add(s)}
                  onTextChange={setTyped}
                />
              </Box>
              <Button
                variant="outlined"
                disabled={full || !typed.trim()}
                onClick={() => add(typed)}
              >
                Add
              </Button>
            </Stack>
            {(missingStarters.length > 0 || missingOwn.length > 0) && (
              <Stack direction="row" spacing={1} sx={{ mb: 1, flexWrap: "wrap", rowGap: 1 }}>
                {missingStarters.length > 0 && (
                  <Chip
                    label={`+ Market funds (${missingStarters.join(", ")})`}
                    onClick={() => add(missingStarters)}
                    variant="outlined"
                    size="small"
                  />
                )}
                {missingOwn.length > 0 && (
                  <Chip
                    label={`+ My stocks (${missingOwn.length})`}
                    onClick={() => add(missingOwn)}
                    variant="outlined"
                    size="small"
                    title={missingOwn.join(", ")}
                  />
                )}
              </Stack>
            )}
            {symbols.length === 0 ? (
              <Alert severity="info">
                No tickers yet. Add one above, or the ticker stays hidden.
              </Alert>
            ) : (
              <List
                dense
                disablePadding
                sx={{ border: 1, borderColor: "divider", borderRadius: 1 }}
              >
                {symbols.map((s, i) => {
                  const st = status[s];
                  const { text, color } = statusText(st, savedSymbols.has(s));
                  return (
                    <ListItem
                      key={s}
                      divider={i < symbols.length - 1}
                      secondaryAction={
                        <Stack direction="row">
                          <IconButton
                            size="small"
                            aria-label={`Move ${s} earlier`}
                            disabled={i === 0}
                            onClick={() => move(i, -1)}
                          >
                            <ArrowUpIcon fontSize="small" />
                          </IconButton>
                          <IconButton
                            size="small"
                            aria-label={`Move ${s} later`}
                            disabled={i === symbols.length - 1}
                            onClick={() => move(i, 1)}
                          >
                            <ArrowDownIcon fontSize="small" />
                          </IconButton>
                          <IconButton
                            size="small"
                            aria-label={`Remove ${s}`}
                            onClick={() => remove(s)}
                          >
                            <CloseIcon fontSize="small" />
                          </IconButton>
                        </Stack>
                      }
                      sx={{ pr: 16 }}
                    >
                      <ListItemText
                        primary={
                          <>
                            <b>{s}</b>
                            {st?.name && (
                              <Typography component="span" variant="body2" color="text.secondary">
                                {" "}
                                · {st.name}
                              </Typography>
                            )}
                          </>
                        }
                        secondary={text}
                        slotProps={{ secondary: { sx: { color } } }}
                      />
                    </ListItem>
                  );
                })}
              </List>
            )}
          </Box>

          {message && (
            <Alert severity={message.ok ? "success" : "warning"} onClose={() => setMessage(null)}>
              {message.text}
            </Alert>
          )}

          <Stack direction="row" spacing={1}>
            <Button variant="contained" onClick={save} disabled={pending || !dirty}>
              {pending ? "Saving…" : "Save"}
            </Button>
            <Button
              disabled={pending || !dirty}
              onClick={() => {
                setEnabled(initial.enabled);
                setSpeed(initial.speed);
                setSymbols(initial.symbols);
                setLive(initial.live);
                setFlash(initial.flash);
                setChart(initial.chart);
                setMenuBar(initial.menuBar);
                setMenuBarStyle(initial.menuBarStyle);
                setMessage(null);
              }}
            >
              Undo changes
            </Button>
          </Stack>
        </Stack>
      </CardContent>
    </Card>
  );
}

/** The optional copy of the ticker in the Mac menu bar (the system tray elsewhere). */
function MenuBarOptions({
  os,
  inApp,
  on,
  style,
  onChange,
  onStyle,
}: {
  os: "mac" | "windows" | "linux";
  inApp: boolean;
  on: boolean;
  style: MenuBarStyle;
  onChange: (on: boolean) => void;
  onStyle: (style: MenuBarStyle) => void;
}) {
  const mac = os === "mac";
  return (
    <Box>
      <Typography variant="subtitle2" gutterBottom>
        {mac ? "In the menu bar" : "In the system tray"}
      </Typography>
      <Stack spacing={0.5}>
        <FormControlLabel
          control={<Switch checked={on} onChange={(e) => onChange(e.target.checked)} />}
          label={
            mac
              ? "Also show these prices in the Mac menu bar"
              : "Also show these prices in the system tray"
          }
        />
      </Stack>
      <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
        {mac
          ? "The tickers below slide across the menu bar at the top of your screen, next to the clock, even with the Strategy Lab window closed. Click them for every price at once, and pick one to open that stock. It moves at the speed you pick above, and it holds still while your Mac is locked or asleep, so it costs next to nothing."
          : "A Strategy Lab icon sits in the system tray, by the clock. Hover over it for a quick line of prices, or click it for every price at once. Windows and Linux can't show moving text there, so that's where the ticker lives. While this is on, closing the window keeps Strategy Lab running in the tray; choose Quit in the tray menu to stop it."}
      </Typography>
      {mac && (
        <Box sx={{ mt: 1.5, opacity: on ? 1 : 0.5 }}>
          <ToggleButtonGroup
            exclusive
            size="small"
            value={style}
            disabled={!on}
            onChange={(_, v: MenuBarStyle | null) => v && onStyle(v)}
            aria-label="How the menu bar shows prices"
          >
            {MENU_BAR_STYLES.map((s) => (
              <ToggleButton key={s.value} value={s.value} title={s.hint}>
                {s.label}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
          <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
            {MENU_BAR_STYLES.find((s) => s.value === style)?.hint}.
          </Typography>
        </Box>
      )}
      {!inApp && (
        <Alert severity="info" sx={{ mt: 1 }}>
          This shows up in the Strategy Lab desktop app, not in a browser tab. The switch is saved
          either way, so it starts working the next time you open the app (
          <code>npm run app:install</code> makes the app).
        </Alert>
      )}
    </Box>
  );
}

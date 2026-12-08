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
  TICKER_MAX_SYMBOLS,
  TICKER_SPEEDS,
  cleanTicker,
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
}: {
  initial: TickerSettings;
  status: Record<string, SymbolStatus>;
  own: string[];
  starters: string[];
}) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(initial.enabled);
  const [speed, setSpeed] = useState<TickerSpeed>(initial.speed);
  const [symbols, setSymbols] = useState<string[]>(initial.symbols);
  const [savedSymbols, setSavedSymbols] = useState(() => new Set(initial.symbols));
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [typed, setTyped] = useState("");
  const [searchKey, setSearchKey] = useState(0);

  const dirty = useMemo(
    () =>
      enabled !== initial.enabled ||
      speed !== initial.speed ||
      symbols.join(",") !== initial.symbols.join(","),
    [enabled, speed, symbols, initial],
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
        const { downloading } = await saveTicker({ enabled, speed, symbols });
        setSavedSymbols(new Set(symbols));
        setMessage({
          ok: true,
          text: downloading.length
            ? `Saved. Downloading prices for ${downloading.join(", ")}; they appear in the ticker in a minute or so.`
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
              Prices are each stock&apos;s closing price from the last trading day, not live prices.
              They update every evening after the market closes (4 PM New York time). Green with ▲
              means it ended the day higher than the day before; red with ▼ means lower.
            </Typography>
          </Box>

          <FormControlLabel
            control={<Switch checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />}
            label="Show the scrolling ticker at the top of every page"
          />

          <Box sx={{ opacity: enabled ? 1 : 0.5 }}>
            <Typography variant="subtitle2" gutterBottom>
              Speed
            </Typography>
            <ToggleButtonGroup
              exclusive
              size="small"
              value={speed}
              disabled={!enabled}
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
              It also pauses while your mouse is over it, and has a pause button. If your computer
              is set to reduce motion, it stays still and you can scroll it sideways instead.
            </Typography>
          </Box>

          <Box sx={{ opacity: enabled ? 1 : 0.5 }}>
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

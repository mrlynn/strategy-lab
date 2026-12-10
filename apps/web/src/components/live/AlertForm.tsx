"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import InputAdornment from "@mui/material/InputAdornment";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveAnyAlert } from "@/app/stocks/watch-actions";
import { Term } from "@/components/Term";
import { money, signedPct } from "@/lib/format";

type Kind = "price" | "move" | "vwap" | "volume";

const KINDS: { id: Kind; label: string; what: string }[] = [
  { id: "price", label: "Price", what: "When it trades at a price you pick." },
  {
    id: "move",
    label: "Big move",
    what: "When it's up or down more than a percent you pick since yesterday's close.",
  },
  {
    id: "vwap",
    label: "Crosses VWAP",
    what: "When the price crosses today's average price paid. Day traders read a move back above VWAP as strength.",
  },
  {
    id: "volume",
    label: "Unusual volume",
    what: "When it's trading several times more shares than normal for the time of day: something is happening.",
  },
];

/**
 * Add an alert of any kind. Live alerts are checked about every 30 seconds
 * while the market is open and pop up the moment they go off.
 */
export function AlertForm({
  symbol,
  lastDate,
  lastPrice,
  compact = false,
  onSaved,
}: {
  symbol: string;
  /** Day of the last known price (alerts only count prices after it). */
  lastDate: string;
  lastPrice: number | null;
  compact?: boolean;
  onSaved?: () => void;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [kind, setKind] = useState<Kind>("price");
  const [direction, setDirection] = useState<"above" | "below">("above");
  const [when, setWhen] = useState<"live" | "close">("live");
  const [price, setPrice] = useState(() =>
    lastPrice ? String(Math.round(lastPrice * 1.02 * 100) / 100) : "",
  );
  const [pct, setPct] = useState("3");
  const [ratio, setRatio] = useState("3");
  const [why, setWhy] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const p = Number(price);
  const distance = lastPrice && p > 0 ? p / lastPrice - 1 : null;
  const words =
    kind === "move"
      ? { above: "Up", below: "Down" }
      : kind === "vwap"
        ? { above: "Crosses above", below: "Crosses below" }
        : kind === "price"
          ? { above: "At or above", below: "At or below" }
          : null;

  const save = () =>
    start(async () => {
      const r = await saveAnyAlert({
        symbol,
        kind,
        direction: kind === "volume" ? "above" : direction,
        ...(kind === "price" ? { price: p, when } : {}),
        ...(kind === "move" ? { pct: Number(pct) } : {}),
        ...(kind === "volume" ? { ratio: Number(ratio) } : {}),
        afterDate: lastDate,
        note: why,
      });
      if (!r.ok) setError(r.error);
      else {
        setError(null);
        setWhy("");
        setSaved(true);
        setTimeout(() => setSaved(false), 2500);
        onSaved?.();
        router.refresh();
      }
    });

  return (
    <Stack spacing={1.5}>
      <ToggleButtonGroup
        size="small"
        exclusive
        value={kind}
        onChange={(_, v: Kind | null) => v && setKind(v)}
        aria-label="Alert type"
        sx={{ flexWrap: "wrap" }}
      >
        {KINDS.map((k) => (
          <Tooltip key={k.id} title={k.what}>
            <ToggleButton value={k.id}>{k.label}</ToggleButton>
          </Tooltip>
        ))}
      </ToggleButtonGroup>
      <Stack direction="row" sx={{ gap: 1.5, flexWrap: "wrap", alignItems: "flex-start" }}>
        {words && (
          <ToggleButtonGroup
            size="small"
            exclusive
            value={direction}
            onChange={(_, v: "above" | "below" | null) => v && setDirection(v)}
          >
            <ToggleButton value="above">{words.above}</ToggleButton>
            <ToggleButton value="below">{words.below}</ToggleButton>
          </ToggleButtonGroup>
        )}
        {kind === "price" && (
          <TextField
            size="small"
            type="number"
            label="Price"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            slotProps={{
              input: { startAdornment: <InputAdornment position="start">$</InputAdornment> },
              htmlInput: { min: 0, step: 0.01 },
            }}
            helperText={
              distance == null
                ? " "
                : `${signedPct(distance)} from the last price, ${money(lastPrice)}`
            }
            sx={{ width: compact ? 160 : 220 }}
          />
        )}
        {kind === "move" && (
          <TextField
            size="small"
            type="number"
            label="By at least"
            value={pct}
            onChange={(e) => setPct(e.target.value)}
            slotProps={{
              input: { endAdornment: <InputAdornment position="end">% on the day</InputAdornment> },
              htmlInput: { min: 0.1, step: 0.5 },
            }}
            sx={{ width: 200 }}
          />
        )}
        {kind === "volume" && (
          <TextField
            size="small"
            type="number"
            label="Volume at least"
            value={ratio}
            onChange={(e) => setRatio(e.target.value)}
            slotProps={{
              input: { endAdornment: <InputAdornment position="end">× normal</InputAdornment> },
              htmlInput: { min: 1.2, step: 0.5 },
            }}
            sx={{ width: 200 }}
          />
        )}
        {kind === "price" && (
          <ToggleButtonGroup
            size="small"
            exclusive
            value={when}
            onChange={(_, v: "live" | "close" | null) => v && setWhen(v)}
            aria-label="When to check"
          >
            <Tooltip title="Checked about every 30 seconds while the market is open; pops up the moment it happens.">
              <ToggleButton value="live">
                <Term k="liveAlert">Live</Term>
              </ToggleButton>
            </Tooltip>
            <Tooltip title="Checked once each evening against the closing price. Ignores swings during the day.">
              <ToggleButton value="close">At the close</ToggleButton>
            </Tooltip>
          </ToggleButtonGroup>
        )}
        {!compact && (
          <TextField
            size="small"
            label="Why (optional)"
            value={why}
            onChange={(e) => setWhy(e.target.value)}
            placeholder="e.g. buy more if it dips"
            sx={{ flexGrow: 1, minWidth: 160 }}
          />
        )}
        <Button variant="contained" disabled={pending} onClick={save}>
          {saved ? "Added" : "Add alert"}
        </Button>
      </Stack>
      {kind === "vwap" && (
        <Typography variant="caption" color="text.secondary">
          <Term k="vwap">VWAP</Term> is today&apos;s average price paid. The alert goes off when the
          price moves from one side of it to the other, not just because it&apos;s already there.
        </Typography>
      )}
      {error && (
        <Alert severity="error" onClose={() => setError(null)}>
          {error}
        </Alert>
      )}
    </Stack>
  );
}

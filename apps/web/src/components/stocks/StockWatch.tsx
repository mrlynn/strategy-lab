"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Grid from "@mui/material/Grid";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemText from "@mui/material/ListItemText";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlined";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { removeAlert, removeNote, saveAlert, saveNote } from "@/app/stocks/watch-actions";
import type { DateWindow } from "@/components/chart/TradingChart";
import { TextLink } from "@/components/links";
import type { AlertView, NoteView } from "@/lib/chart-types";
import { day, money, signedPct } from "@/lib/format";

function shiftDays(d: string, days: number) {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + days);
  return t.toISOString().slice(0, 10);
}

/** Notes pinned to days on the chart, and "tell me when it closes above/below" alerts. */
export function StockWatch({
  symbol,
  lastDate,
  lastClose,
  firstDate,
  notes,
  alerts,
  onShow,
}: {
  symbol: string;
  lastDate: string;
  lastClose: number;
  firstDate: string;
  notes: NoteView[];
  alerts: AlertView[];
  onShow: (w: DateWindow) => void;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [noteDate, setNoteDate] = useState(lastDate);
  const [noteText, setNoteText] = useState("");
  const [direction, setDirection] = useState<"above" | "below">("below");
  const [price, setPrice] = useState(() => String(Math.round(lastClose * 0.9)));
  const [why, setWhy] = useState("");
  const [error, setError] = useState<string | null>(null);

  const run = (fn: () => Promise<{ ok: boolean; error?: string } | void>, after?: () => void) =>
    start(async () => {
      const r = await fn();
      if (r && !r.ok) setError(r.error ?? "Something went wrong.");
      else {
        setError(null);
        after?.();
        router.refresh();
      }
    });

  const p = Number(price);
  const distance = p > 0 ? p / lastClose - 1 : null;
  const wrongSide =
    p > 0 &&
    ((direction === "above" && p <= lastClose) || (direction === "below" && p >= lastClose));

  return (
    <Grid container spacing={3}>
      <Grid size={{ xs: 12, md: 6 }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
          Price alerts
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          Get a heads-up on the Today page when {symbol} closes past a price you pick. The lab
          checks each evening after the close, so it uses closing prices, not moves during the day.
          Alerts show as dashed lines on the chart. All alerts are on the{" "}
          <TextLink href="/watchlist">Watchlist</TextLink>.
        </Typography>
        <Stack direction="row" sx={{ gap: 1.5, flexWrap: "wrap", alignItems: "flex-start" }}>
          <ToggleButtonGroup
            size="small"
            exclusive
            value={direction}
            onChange={(_, v: "above" | "below" | null) => v && setDirection(v)}
          >
            <ToggleButton value="above">Closes above</ToggleButton>
            <ToggleButton value="below">Closes below</ToggleButton>
          </ToggleButtonGroup>
          <TextField
            size="small"
            type="number"
            label="Price"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            slotProps={{
              input: { startAdornment: <InputAdornment position="start">$</InputAdornment> },
              htmlInput: { min: 0, step: 1 },
            }}
            helperText={
              distance == null
                ? " "
                : wrongSide
                  ? `It's already ${direction} that (last close ${money(lastClose)})`
                  : `${signedPct(distance)} from the last close, ${money(lastClose)}`
            }
            sx={{ width: 220 }}
          />
          <TextField
            size="small"
            label="Why (optional)"
            value={why}
            onChange={(e) => setWhy(e.target.value)}
            placeholder="e.g. buy more if it dips"
            sx={{ flexGrow: 1, minWidth: 180 }}
          />
          <Button
            variant="contained"
            disabled={pending || !(p > 0)}
            onClick={() =>
              run(
                () => saveAlert(symbol, direction, p, lastDate, why),
                () => setWhy(""),
              )
            }
          >
            Add alert
          </Button>
        </Stack>
        {alerts.length > 0 && (
          <List dense>
            {alerts.map((a) => (
              <ListItem
                key={a.id}
                disableGutters
                secondaryAction={
                  <IconButton
                    edge="end"
                    aria-label="Delete alert"
                    onClick={() => run(() => removeAlert(a.id))}
                  >
                    <DeleteOutlineIcon fontSize="small" />
                  </IconButton>
                }
              >
                <ListItemText
                  slotProps={{ primary: { component: "div" }, secondary: { component: "div" } }}
                  primary={
                    <Stack direction="row" sx={{ gap: 1, alignItems: "center" }}>
                      <span>
                        Closes {a.direction} {money(a.price)}
                      </span>
                      {a.status === "triggered" ? (
                        <Chip
                          size="small"
                          color="warning"
                          label={`Hit ${day(a.triggeredDate)} at ${money(a.triggeredClose)}`}
                        />
                      ) : (
                        <Chip size="small" variant="outlined" label="Waiting" />
                      )}
                    </Stack>
                  }
                  secondary={a.note || `Set ${day(a.createdAt)}`}
                />
              </ListItem>
            ))}
          </List>
        )}
      </Grid>

      <Grid size={{ xs: 12, md: 6 }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
          Notes
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          Pin a thought to a day: why you bought, what the news was, what you expect. Notes show as
          dots above the chart, so later you can check your thinking against what happened.
        </Typography>
        <Stack direction="row" sx={{ gap: 1.5, flexWrap: "wrap", alignItems: "flex-start" }}>
          <TextField
            size="small"
            type="date"
            label="Day"
            value={noteDate}
            onChange={(e) => e.target.value && setNoteDate(e.target.value)}
            slotProps={{
              inputLabel: { shrink: true },
              htmlInput: { min: firstDate, max: lastDate },
            }}
            sx={{ width: 170 }}
          />
          <TextField
            size="small"
            label="Note"
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            multiline
            maxRows={4}
            sx={{ flexGrow: 1, minWidth: 200 }}
          />
          <Button
            variant="contained"
            disabled={pending || !noteText.trim()}
            onClick={() =>
              run(
                () => saveNote(symbol, noteDate, noteText),
                () => setNoteText(""),
              )
            }
          >
            Add note
          </Button>
        </Stack>
        {notes.length > 0 && (
          <List dense>
            {[...notes].reverse().map((n) => (
              <ListItem
                key={n.id}
                disableGutters
                secondaryAction={
                  <IconButton
                    edge="end"
                    aria-label="Delete note"
                    onClick={() => run(() => removeNote(symbol, n.id))}
                  >
                    <DeleteOutlineIcon fontSize="small" />
                  </IconButton>
                }
              >
                <ListItemText
                  slotProps={{ primary: { component: "div" }, secondary: { component: "div" } }}
                  primary={<Box sx={{ whiteSpace: "pre-wrap", pr: 4 }}>{n.text}</Box>}
                  secondary={
                    <Button
                      size="small"
                      sx={{ p: 0, minWidth: 0 }}
                      onClick={() =>
                        onShow({ from: shiftDays(n.date, -60), to: shiftDays(n.date, 60) })
                      }
                    >
                      {day(n.date)} · show on chart
                    </Button>
                  }
                />
              </ListItem>
            ))}
          </List>
        )}
      </Grid>
      {error && (
        <Grid size={12}>
          <Alert severity="error" onClose={() => setError(null)}>
            {error}
          </Alert>
        </Grid>
      )}
    </Grid>
  );
}

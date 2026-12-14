"use client";

import Add from "@mui/icons-material/Add";
import Close from "@mui/icons-material/Close";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Divider from "@mui/material/Divider";
import Grid from "@mui/material/Grid";
import IconButton from "@mui/material/IconButton";
import Slider from "@mui/material/Slider";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { MAX_MIX_PICKS, MAX_MIX_SPLITS, type GoalMixSettings } from "@strategy-lab/shared";
import { saveMixAction } from "@/app/goal/actions";
import { Term } from "@/components/Term";
import { day, money, pct, signedPct } from "@/lib/format";
import { GoalChart } from "./GoalChart";
import { yearsText } from "./years";

export const SP_COLOR = "#1e88e5";
export const PICKS_COLOR = "#fb8c00";

/** One mix's replay, boiled down for a card. */
export interface MixCardData {
  split: number;
  label: string;
  /** Share of past starts that reached the goal by year 1..10 (null = too few to count). */
  shares: (number | null)[] | null;
  typicalYears: number | null;
  slowYears: number | null;
  worstDrop: number | null;
  worstYear: number | null;
  cagr: number | null;
}

export interface MixPickData {
  symbol: string;
  name: string | null;
  status: "used" | "short" | "missing";
  years: number | null;
}

/** Blue for all S&P 500, through purple and pink, to orange for all your picks. */
function mixColor(split: number): string {
  const t = 1 - split / 100;
  const hue = (210 + 185 * t) % 360;
  return `hsl(${Math.round(hue)}, 72%, ${Math.round(50 + 2 * t)}%)`;
}

const TICKER = /^[A-Z][A-Z0-9.-]{0,9}$/;

function SplitBar({ split }: { split: number }) {
  return (
    <Box
      sx={{ display: "flex", height: 10, borderRadius: 5, overflow: "hidden", bgcolor: "divider" }}
      aria-hidden
    >
      <Box sx={{ width: `${split}%`, bgcolor: SP_COLOR, transition: "width 120ms" }} />
      <Box sx={{ width: `${100 - split}%`, bgcolor: PICKS_COLOR, transition: "width 120ms" }} />
    </Box>
  );
}

function Line({ label, value, sub }: { label: React.ReactNode; value: string; sub?: string }) {
  return (
    <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "baseline" }}>
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
      <Box sx={{ textAlign: "right" }}>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          {value}
        </Typography>
        {sub && (
          <Typography variant="caption" color="text.secondary" component="div">
            {sub}
          </Typography>
        )}
      </Box>
    </Stack>
  );
}

/** The plain-language takeaway: which mix was quickest, which fell the least. */
function takeaway(cards: MixCardData[], start: number, target: number): string | null {
  const seen = cards.filter((c) => c.shares);
  if (seen.length < 2) return null;
  const speed = (c: MixCardData) => c.typicalYears ?? Infinity;
  const fastest = [...seen].sort((a, b) => speed(a) - speed(b) || b.split - a.split)[0]!;
  const gentlest = [...seen].sort((a, b) => (b.worstDrop ?? -1) - (a.worstDrop ?? -1))[0]!;
  const low = (c: MixCardData) => money(start * (1 + (c.worstDrop ?? 0)), 0);
  const name = (c: MixCardData) => `“${c.label}”`;
  if (fastest.typicalYears == null)
    return `None of these mixes got half of past starts to ${money(target, 0)} within the years of prices here. The gentlest was ${name(gentlest)}: at its worst, ${money(start, 0)} fell to ${low(gentlest)}.`;
  if (fastest === gentlest)
    return `Here ${name(fastest)} was both the quickest (half of past starts got to ${money(target, 0)} in ${yearsText(fastest.typicalYears)}) and the one that fell least (${money(start, 0)} to ${low(fastest)} at its worst). That won't always hold; check how many years of prices are behind it.`;
  return `Quickest: ${name(fastest)}. Half of past starts got to ${money(target, 0)} in ${yearsText(fastest.typicalYears)}, but at its worst ${money(start, 0)} fell to ${low(fastest)}. Gentlest: ${name(gentlest)}, which only fell to ${low(gentlest)} and got there in ${yearsText(gentlest.typicalYears)}. Pick the fall you could sit through without selling.`;
}

/**
 * The mix builder: your own picks plus an S&P 500 fund at a few splits, each
 * replayed toward the goal from every past week, side by side.
 */
export function GoalMixes({
  start,
  target,
  picks,
  suggestedPicks,
  splits,
  choices,
  cards,
  window,
}: {
  start: number;
  target: number;
  picks: MixPickData[];
  suggestedPicks: boolean;
  splits: number[];
  choices: string[];
  cards: MixCardData[];
  window: { from: string; to: string; years: number } | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [input, setInput] = useState("");
  // Sliders move locally; the replay reruns when you let go.
  const [local, setLocal] = useState(splits);
  useEffect(() => setLocal(splits), [splits]);

  const pickSymbols = picks.map((p) => p.symbol);
  const save = (next: Partial<GoalMixSettings>) =>
    startTransition(async () => {
      await saveMixAction({ picks: pickSymbols, splits, ...next });
      router.refresh();
    });
  const addPicks = (list: string[]) => {
    const next = [...new Set([...pickSymbols, ...list])].slice(0, MAX_MIX_PICKS);
    if (next.length !== pickSymbols.length) save({ picks: next });
  };
  const addTyped = () => {
    const list = input
      .toUpperCase()
      .split(/[\s,]+/)
      .filter((s) => TICKER.test(s) && s !== "SPY");
    setInput("");
    if (list.length) addPicks(list);
  };
  const offer = choices.filter((s) => !pickSymbols.includes(s)).slice(0, 8);
  const usedCount = picks.filter((p) => p.status === "used").length;
  const left = picks.filter((p) => p.status !== "used");
  const nextSplit = [100, 80, 70, 60, 50, 40, 30, 20, 0].find((s) => !splits.includes(s));
  const years = Array.from({ length: 10 }, (_, i) => i + 1);
  const lines = cards
    .filter((c) => c.shares)
    .map((c) => ({
      id: `mix-${c.split}`,
      label: c.label,
      color: mixColor(c.split),
      shares: c.shares!,
    }));
  const summary = takeaway(cards, start, target);

  return (
    <Stack spacing={2.5}>
      <Box>
        <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
          1. Your picks
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          The stocks or funds you&apos;d put next to the S&amp;P 500. They share their part of the
          mix equally
          {usedCount > 1 ? `: with ${usedCount} picks, each gets 1/${usedCount} of it` : ""}. Up to{" "}
          {MAX_MIX_PICKS}.
          {suggestedPicks && pickSymbols.length > 0
            ? " Started from what you own and research; change them and they're saved."
            : ""}
        </Typography>
        <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1, alignItems: "center" }}>
          {picks.map((p) => (
            <Tooltip
              key={p.symbol}
              title={
                p.status === "missing"
                  ? "No prices yet. They download in the background; refresh in a minute."
                  : p.status === "short"
                    ? `Only ${p.years!.toFixed(1)} years of prices. Mixes need at least 5, so it's left out for now.`
                    : (p.name ?? "")
              }
            >
              <Chip
                label={p.status === "used" ? p.symbol : `${p.symbol} · left out`}
                variant={p.status === "used" ? "filled" : "outlined"}
                sx={
                  p.status === "used"
                    ? { bgcolor: PICKS_COLOR, color: "#fff", fontWeight: 600 }
                    : undefined
                }
                onDelete={
                  pending
                    ? undefined
                    : () => save({ picks: pickSymbols.filter((s) => s !== p.symbol) })
                }
              />
            </Tooltip>
          ))}
          {pickSymbols.length < MAX_MIX_PICKS && (
            <>
              <TextField
                size="small"
                placeholder="Add a ticker"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addTyped()}
                sx={{ width: 150 }}
              />
              <Button size="small" onClick={addTyped} disabled={pending || !input.trim()}>
                Add
              </Button>
            </>
          )}
        </Stack>
        {offer.length > 0 && pickSymbols.length < MAX_MIX_PICKS && (
          <Stack
            direction="row"
            sx={{ flexWrap: "wrap", gap: 0.75, mt: 1.25, alignItems: "center" }}
          >
            <Typography variant="caption" color="text.secondary" sx={{ mr: 0.5 }}>
              Quick add:
            </Typography>
            {offer.map((s) => (
              <Chip
                key={s}
                size="small"
                variant="outlined"
                icon={<Add fontSize="small" />}
                label={s}
                disabled={pending}
                onClick={() => addPicks([s])}
              />
            ))}
          </Stack>
        )}
        {left.length > 0 && (
          <Alert severity="info" sx={{ mt: 1.5 }}>
            Left out for now: {left.map((p) => p.symbol).join(", ")}.{" "}
            {left.some((p) => p.status === "short")
              ? "A pick needs at least 5 years of prices, or every mix would be squeezed into a few lucky (or unlucky) years. "
              : ""}
            {left.some((p) => p.status === "missing")
              ? "Prices are downloading; refresh in a minute."
              : ""}
          </Alert>
        )}
      </Box>

      <Divider />

      <Box>
        <Stack direction="row" sx={{ alignItems: "baseline", justifyContent: "space-between" }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
            2. Compare mixes side by side
          </Typography>
          {splits.length < MAX_MIX_SPLITS && nextSplit != null && (
            <Button
              size="small"
              startIcon={<Add />}
              disabled={pending}
              onClick={() => save({ splits: [...splits, nextSplit] })}
            >
              Add a mix
            </Button>
          )}
        </Stack>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Drag a slider to change how much goes in the S&amp;P 500 fund (
          <Box component="span" sx={{ color: SP_COLOR, fontWeight: 600 }}>
            blue
          </Box>
          ) versus your picks (
          <Box component="span" sx={{ color: PICKS_COLOR, fontWeight: 600 }}>
            orange
          </Box>
          ). Each mix is replayed with your {money(start, 0)} from every past week, and{" "}
          <Term k="rebalance">set back to its split</Term> once a year.
        </Typography>

        <Grid container spacing={2}>
          {cards.map((c, i) => {
            const value = local[splits.indexOf(c.split)] ?? c.split;
            const moving = value !== c.split;
            return (
              <Grid key={c.split} size={{ xs: 12, sm: 6, lg: 12 / Math.max(cards.length, 1) }}>
                <Card
                  variant="outlined"
                  sx={{
                    height: "100%",
                    borderTop: 4,
                    borderTopColor: mixColor(value),
                    opacity: pending ? 0.7 : 1,
                  }}
                >
                  <CardContent>
                    <Stack direction="row" sx={{ alignItems: "flex-start" }}>
                      <Box sx={{ flexGrow: 1 }}>
                        <Typography variant="overline" color="text.secondary">
                          Mix {i + 1}
                        </Typography>
                        <Typography variant="subtitle1" sx={{ fontWeight: 600, lineHeight: 1.3 }}>
                          {value >= 100
                            ? "All S&P 500"
                            : value <= 0
                              ? "All your picks"
                              : `${value}% S&P 500 + ${100 - value}% picks`}
                        </Typography>
                      </Box>
                      {cards.length > 1 && (
                        <IconButton
                          size="small"
                          aria-label="Remove this mix"
                          disabled={pending}
                          onClick={() => save({ splits: splits.filter((s) => s !== c.split) })}
                        >
                          <Close fontSize="small" />
                        </IconButton>
                      )}
                    </Stack>
                    <Box sx={{ mt: 1 }}>
                      <SplitBar split={value} />
                    </Box>
                    <Slider
                      size="small"
                      value={value}
                      min={0}
                      max={100}
                      step={10}
                      marks
                      disabled={pending}
                      aria-label="Percent in the S&P 500 fund"
                      valueLabelDisplay="auto"
                      valueLabelFormat={(v) => `${v}% S&P 500`}
                      onChange={(_, v) =>
                        setLocal((l) =>
                          l.map((x, k) => (k === splits.indexOf(c.split) ? (v as number) : x)),
                        )
                      }
                      onChangeCommitted={(_, v) => {
                        const nv = v as number;
                        if (nv === c.split) return;
                        if (splits.includes(nv)) {
                          setLocal(splits);
                          return;
                        }
                        save({ splits: splits.map((s) => (s === c.split ? nv : s)) });
                      }}
                      sx={{ color: mixColor(value), mt: 0.5 }}
                    />

                    {moving || pending ? (
                      <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
                        Replaying history…
                      </Typography>
                    ) : !c.shares ? (
                      <Typography variant="body2" color="text.secondary" sx={{ py: 1 }}>
                        {c.split < 100 && usedCount === 0
                          ? "Add a pick with at least 5 years of prices to see this mix."
                          : "No S&P 500 prices yet. Download SPY from the paths above."}
                      </Typography>
                    ) : (
                      <Stack spacing={1.25} sx={{ mt: 0.5 }}>
                        <Box>
                          <Typography variant="caption" color="text.secondary">
                            Half of past starts reached {money(target, 0)} in
                          </Typography>
                          <Typography variant="h4" sx={{ fontWeight: 700 }}>
                            {yearsText(c.typicalYears, true)}
                          </Typography>
                        </Box>
                        <Line label="9 in 10 got there by" value={yearsText(c.slowYears, true)} />
                        <Line
                          label="Within 5 years"
                          value={c.shares[4] == null ? "—" : `${pct(c.shares[4], 0)} of starts`}
                        />
                        <Line
                          label={<Term k="maxDrawdown">Worst fall</Term>}
                          value={signedPct(c.worstDrop, 0)}
                          sub={
                            c.worstDrop == null
                              ? undefined
                              : `${money(start, 0)} → ${money(start * (1 + c.worstDrop), 0)}`
                          }
                        />
                        <Line label="Worst 12 months" value={signedPct(c.worstYear, 0)} />
                        <Line label={<Term k="cagr">Average a year</Term>} value={pct(c.cagr, 1)} />
                      </Stack>
                    )}
                  </CardContent>
                </Card>
              </Grid>
            );
          })}
        </Grid>
      </Box>

      {summary && (
        <Alert severity="info" icon={false} sx={{ borderLeft: 4, borderColor: "primary.main" }}>
          <Typography variant="body2">{summary}</Typography>
        </Alert>
      )}

      {lines.length > 0 && (
        <Box>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            Share of past starting weeks that had reached {money(target, 0)} by each year, for each
            mix. Higher and further left is faster.
          </Typography>
          <GoalChart lines={lines} years={years} />
        </Box>
      )}

      {window && (
        <Typography variant="body2" color="text.secondary">
          Every mix is replayed over the same years, {day(window.from)} to {day(window.to)} (about{" "}
          {Math.round(window.years)} years, as far back as all your picks have prices), so they
          compare fairly. Your picks are the stocks you see today, which may be there because they
          already did well (<Term k="survivorship">survivorship</Term>), so the picks side can look
          better than it would have felt choosing them back then. Dividends reinvested; no costs or
          taxes. Not advice: a way to see the trade between speed and the falls on the way.
        </Typography>
      )}
    </Stack>
  );
}

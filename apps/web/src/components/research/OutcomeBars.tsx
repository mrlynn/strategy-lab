import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { Outcome } from "@strategy-lab/engine";
import { money, signedPct } from "@/lib/format";

export interface OutcomeRow {
  label: string;
  sub?: string;
  outcome: Outcome;
  /** Theme palette key for the bar. */
  color: "primary" | "secondary" | "grey";
}

/**
 * Horizontal ranges on one shared scale: the bar runs from the result 1 in 10
 * did worse than to the one 1 in 10 did better than; the tick is the middle.
 * With an amount, labels show dollars as well as percentages.
 */
export function OutcomeBars({ rows, amount }: { rows: OutcomeRow[]; amount?: number }) {
  const shown = rows.filter((r) => r.outcome.count > 0 && r.outcome.p10 != null);
  if (!shown.length) return null;
  const lo = Math.min(0, ...shown.map((r) => r.outcome.p10!));
  const hi = Math.max(0, ...shown.map((r) => r.outcome.p90!));
  const span = hi - lo || 1;
  const x = (v: number) => `${((v - lo) / span) * 100}%`;
  const fmt = (v: number | null) =>
    v == null
      ? "—"
      : amount
        ? `${money(amount * (1 + v), 0)} (${signedPct(v, 0)})`
        : signedPct(v, 0);
  const fill = (c: OutcomeRow["color"]) => (c === "grey" ? "grey.500" : `${c}.main`);

  return (
    <Stack spacing={2}>
      {shown.map((r) => (
        <Box key={r.label}>
          <Stack direction="row" sx={{ alignItems: "baseline", gap: 1, flexWrap: "wrap" }}>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              {r.label}
            </Typography>
            {r.sub && (
              <Typography variant="caption" color="text.secondary">
                {r.sub}
              </Typography>
            )}
          </Stack>
          <Box
            sx={{ position: "relative", height: 22, my: 0.5 }}
            role="img"
            aria-label={`${r.label}: middle ${fmt(r.outcome.median)}, 1 in 10 worse than ${fmt(r.outcome.p10)}, 1 in 10 better than ${fmt(r.outcome.p90)}`}
          >
            {/* Zero line */}
            <Box
              sx={{
                position: "absolute",
                left: x(0),
                top: -2,
                bottom: -2,
                borderLeft: 1,
                borderColor: "text.disabled",
                borderLeftStyle: "dashed",
              }}
            />
            <Box
              sx={{
                position: "absolute",
                left: x(r.outcome.p10!),
                width: `calc(${x(r.outcome.p90!)} - ${x(r.outcome.p10!)})`,
                top: 5,
                height: 12,
                borderRadius: 1,
                bgcolor: fill(r.color),
                opacity: 0.35,
              }}
            />
            {r.outcome.median != null && (
              <Box
                sx={{
                  position: "absolute",
                  left: `calc(${x(r.outcome.median)} - 2px)`,
                  width: 4,
                  top: 1,
                  height: 20,
                  borderRadius: 0.5,
                  bgcolor: fill(r.color),
                }}
              />
            )}
          </Box>
          <Typography variant="caption" color="text.secondary">
            Middle result <b>{fmt(r.outcome.median)}</b> · 1 in 10 did worse than{" "}
            {fmt(r.outcome.p10)} · 1 in 10 did better than {fmt(r.outcome.p90)} · {r.outcome.count}{" "}
            {r.outcome.count === 1 ? "case" : "cases"}
          </Typography>
        </Box>
      ))}
      <Stack direction="row" sx={{ justifyContent: "space-between" }}>
        <Typography variant="caption" color="text.secondary">
          {signedPct(lo, 0)}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          dashed line = no change
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {signedPct(hi, 0)}
        </Typography>
      </Stack>
    </Stack>
  );
}

/** Today's close between the year's lowest and highest close. */
export function RangeMarker({
  low,
  high,
  pos,
  close,
}: {
  low: number;
  high: number;
  pos: number;
  close: number;
}) {
  return (
    <Box>
      <Box
        sx={{
          position: "relative",
          height: 10,
          borderRadius: 5,
          bgcolor: "action.selected",
          mt: 3,
          mb: 1,
        }}
        role="img"
        aria-label={`Today ${money(close)}, between the year's low ${money(low)} and high ${money(high)}`}
      >
        <Box
          sx={{
            position: "absolute",
            left: `calc(${pos * 100}% - 7px)`,
            top: -4,
            width: 14,
            height: 18,
            borderRadius: 1,
            bgcolor: "primary.main",
          }}
        />
        <Typography
          variant="caption"
          sx={{
            position: "absolute",
            bottom: 16,
            left: `${Math.min(Math.max(pos * 100, 8), 92)}%`,
            transform: "translateX(-50%)",
            fontWeight: 700,
            whiteSpace: "nowrap",
          }}
        >
          Today {money(close)}
        </Typography>
      </Box>
      <Stack direction="row" sx={{ justifyContent: "space-between" }}>
        <Typography variant="caption" color="text.secondary">
          1-year low {money(low)}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          1-year high {money(high)}
        </Typography>
      </Stack>
    </Box>
  );
}

import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { VIX_MOOD, tileDirection, type PulseTile } from "@strategy-lab/shared";
import { Sparkline } from "@/components/Sparkline";
import { Term } from "@/components/Term";
import { day, money } from "@/lib/format";

/** Colour for a tile's move. Rising fear (VIX) is red; a rising yield is neither good nor bad. */
function tone(t: PulseTile): "up" | "down" | "flat" | "neutral" {
  const d = tileDirection(t);
  if (d === "flat") return "flat";
  if (t.key === "tenYear" && t.changePts != null) return "neutral";
  if (t.key === "vix") return d === "up" ? "down" : "up";
  return d;
}

const TONE_VAR = {
  up: "var(--mui-palette-success-main)",
  down: "var(--mui-palette-error-main)",
  neutral: "var(--mui-palette-primary-main)",
  flat: "var(--mui-palette-text-secondary)",
} as const;

export function valueText(t: PulseTile): string {
  if (t.value == null) return "—";
  switch (t.unit) {
    case "yield":
      return `${t.value.toFixed(2)}%`;
    case "level":
      return t.value.toFixed(1);
    case "usd":
      return t.value >= 10_000 ? money(t.value, 0) : money(t.value);
    default:
      return t.value.toLocaleString("en-US", { maximumFractionDigits: t.value < 1000 ? 2 : 0 });
  }
}

export function changeText(t: PulseTile): string {
  if (t.changePts != null)
    return `${t.changePts > 0 ? "▲" : t.changePts < 0 ? "▼" : ""} ${Math.abs(t.changePts).toFixed(2)} pts`;
  if (t.change == null) return "—";
  const arrow = t.change > 0 ? "▲" : t.change < 0 ? "▼" : "";
  return `${arrow} ${Math.abs(t.change * 100).toFixed(2)}%`;
}

function monthText(t: PulseTile): string | null {
  if (t.monthChange == null) return null;
  if (t.changePts != null)
    return `${t.monthChange >= 0 ? "+" : "−"}${Math.abs(t.monthChange).toFixed(2)} pts in a month`;
  return `${t.monthChange >= 0 ? "+" : "−"}${Math.abs(t.monthChange * 100).toFixed(1)}% in a month`;
}

/** One tile: what it is, the number, today's move, a month's line, and where it came from. */
function PulseCard({ t }: { t: PulseTile }) {
  const tn = tone(t);
  const color = TONE_VAR[tn];
  const month = monthText(t);
  return (
    <Card sx={{ height: "100%" }}>
      <CardContent sx={{ p: 2, "&:last-child": { pb: 2 }, height: "100%" }}>
        <Stack sx={{ height: "100%" }} spacing={0.75}>
          <Typography
            variant="body2"
            component="h3"
            sx={{ color: "text.secondary", fontWeight: 600 }}
          >
            <Term k={t.glossary}>{t.label}</Term>
          </Typography>
          <Stack direction="row" spacing={1} sx={{ alignItems: "baseline", flexWrap: "wrap" }}>
            <Typography
              component="div"
              sx={{
                fontSize: "1.5rem",
                fontWeight: 600,
                letterSpacing: "-0.02em",
                fontVariantNumeric: "tabular-nums",
                lineHeight: 1.2,
              }}
            >
              {valueText(t)}
            </Typography>
            {t.mood && (
              <Typography
                component="span"
                variant="body2"
                sx={{
                  fontWeight: 600,
                  color:
                    t.mood === "calm" || t.mood === "normal"
                      ? "success.main"
                      : t.mood === "nervous"
                        ? "warning.main"
                        : "error.main",
                }}
              >
                {VIX_MOOD[t.mood].label}
              </Typography>
            )}
          </Stack>
          <Typography
            variant="body2"
            sx={{ color, fontWeight: 600, fontVariantNumeric: "tabular-nums" }}
          >
            {changeText(t)}
            {month && (
              <Typography
                component="span"
                variant="caption"
                sx={{ color: "text.secondary", fontWeight: 400, ml: 1 }}
              >
                {month}
              </Typography>
            )}
          </Typography>
          {t.spark.length > 1 ? (
            <Box sx={{ pt: 0.5, "& svg": { width: "100%", height: "auto" } }}>
              <Sparkline
                series={[{ values: t.spark, color }]}
                width={180}
                height={36}
                label={`${t.label} over the last month`}
              />
            </Box>
          ) : (
            <Typography variant="caption" color="text.secondary">
              Waiting for its first download.
            </Typography>
          )}
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{
              mt: "auto !important",
              lineHeight: 1.35,
              // On a phone the tiles are narrow: the name's tooltip still explains it.
              display: { xs: t.mood ? "block" : "none", sm: "block" },
            }}
          >
            {t.mood ? VIX_MOOD[t.mood].text : t.what}
          </Typography>
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ opacity: 0.8, lineHeight: 1.35 }}
          >
            {t.asOf ? `${day(t.asOf)} · ` : ""}
            {t.standIn ? (
              <Term k="standIn">{t.source.replace(/^Shown with /, "Via ")}</Term>
            ) : (
              t.source
            )}
          </Typography>
        </Stack>
      </CardContent>
    </Card>
  );
}

/** The market pulse: ten tiles, five across on a wide screen. */
export function PulseGrid({ tiles }: { tiles: PulseTile[] }) {
  return (
    <Box
      component="section"
      aria-label="Market pulse"
      data-jump-label="Market pulse"
      sx={{
        display: "grid",
        gap: 2,
        gridTemplateColumns: {
          xs: "repeat(2, minmax(0, 1fr))",
          md: "repeat(3, minmax(0, 1fr))",
          lg: "repeat(5, minmax(0, 1fr))",
        },
      }}
    >
      {tiles.map((t) => (
        <PulseCard key={t.key} t={t} />
      ))}
    </Box>
  );
}

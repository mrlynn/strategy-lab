import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Grid from "@mui/material/Grid";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import AutoAwesome from "@mui/icons-material/AutoAwesomeOutlined";
import { Term } from "@/components/Term";
import { citationParts, SCORE_COLOR, type RollupView } from "@/lib/news";
import { newsAnchor } from "./anchor";

const SCORES = [-2, -1, 0, 1, 2] as const;
const SEGMENT_COLOR = {
  [-2]: "error.main",
  [-1]: "error.light",
  0: "warning.main",
  1: "success.light",
  2: "success.main",
} as const;

/** Five steps from clearly negative to clearly positive, with the current one lit. */
export function LeaningMeter({ score }: { score: number }) {
  return (
    <Stack spacing={0.5} sx={{ width: "100%", maxWidth: 320 }}>
      <Stack
        direction="row"
        spacing={0.5}
        role="img"
        aria-label={`News leaning ${score} on a scale of -2 to +2`}
      >
        {SCORES.map((s) => (
          <Box
            key={s}
            sx={{
              flex: 1,
              height: 8,
              borderRadius: 4,
              bgcolor: s === score ? SEGMENT_COLOR[s] : "action.hover",
            }}
          />
        ))}
      </Stack>
      <Stack direction="row" sx={{ justifyContent: "space-between" }}>
        <Typography variant="caption" color="text.secondary">
          Negative
        </Typography>
        <Typography variant="caption" color="text.secondary">
          Positive
        </Typography>
      </Stack>
    </Stack>
  );
}

/** Text with [N2] citations turned into small links to the items below. */
export function Cited({ text, itemIds }: { text: string; itemIds: string[] }) {
  return (
    <>
      {citationParts(text, itemIds).map((p, i) =>
        "text" in p ? (
          <span key={i}>{p.text}</span>
        ) : p.id ? (
          <Link
            key={i}
            href={`#${newsAnchor(p.id)}`}
            underline="none"
            sx={{
              fontSize: "0.7em",
              verticalAlign: "super",
              ml: 0.25,
              px: 0.5,
              borderRadius: 1,
              bgcolor: "rgba(var(--mui-palette-primary-mainChannel) / 0.1)",
            }}
          >
            {p.n}
          </Link>
        ) : null,
      )}
    </>
  );
}

function Points({
  title,
  points,
  itemIds,
}: {
  title: string;
  points: string[];
  itemIds: string[];
}) {
  if (!points.length) return null;
  return (
    <Box>
      <Typography variant="subtitle2" gutterBottom>
        {title}
      </Typography>
      <Stack component="ul" spacing={0.75} sx={{ m: 0, pl: 2.5 }}>
        {points.map((p, i) => (
          <Typography key={i} component="li" variant="body2">
            <Cited text={p} itemIds={itemIds} />
          </Typography>
        ))}
      </Stack>
    </Box>
  );
}

/** The AI's read of a stock's recent news, as close to a call as it gets without being one. */
export function NewsRollupCard({ rollup }: { rollup: RollupView }) {
  const created = new Date(rollup.createdAt).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "America/New_York",
  });
  return (
    <Card>
      <CardContent>
        <Stack spacing={2.5}>
          <Stack
            direction={{ xs: "column", sm: "row" }}
            spacing={2}
            sx={{ alignItems: { sm: "center" }, justifyContent: "space-between" }}
          >
            <Box>
              <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 0.5 }}>
                <AutoAwesome fontSize="small" color="primary" />
                <Typography variant="overline" color="text.secondary" sx={{ lineHeight: 1.4 }}>
                  <Term k="newsLeaning">What the news says</Term> · last {rollup.days} days ·{" "}
                  {rollup.itemCount} items
                </Typography>
              </Stack>
              <Typography variant="h3" sx={{ color: `${SCORE_COLOR[rollup.score]}.main` }}>
                {rollup.scoreLabel}
              </Typography>
            </Box>
            <Stack spacing={1} sx={{ alignItems: { sm: "flex-end" }, minWidth: 220 }}>
              <LeaningMeter score={rollup.score} />
              <Chip
                size="small"
                variant="outlined"
                label={<Term k="aiConfidence">{`Confidence: ${rollup.confidence}`}</Term>}
              />
            </Stack>
          </Stack>

          <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
            {rollup.headline}
          </Typography>
          <Typography variant="body2">
            <Cited text={rollup.summary} itemIds={rollup.itemIds} />
          </Typography>

          <Grid container spacing={2}>
            <Grid size={{ xs: 12, md: 6 }}>
              <Box
                sx={{
                  p: 2,
                  borderRadius: "12px",
                  height: "100%",
                  bgcolor: "rgba(var(--mui-palette-success-mainChannel) / 0.07)",
                }}
              >
                <Points
                  title="If you were buying, you'd be betting that…"
                  points={rollup.bullCase}
                  itemIds={rollup.itemIds}
                />
                {!rollup.bullCase.length && (
                  <Typography variant="body2" color="text.secondary">
                    Nothing in the recent news makes a clear case for buying.
                  </Typography>
                )}
              </Box>
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <Box
                sx={{
                  p: 2,
                  borderRadius: "12px",
                  height: "100%",
                  bgcolor: "rgba(var(--mui-palette-error-mainChannel) / 0.07)",
                }}
              >
                <Points
                  title="If you were selling or staying away, you'd worry that…"
                  points={rollup.bearCase}
                  itemIds={rollup.itemIds}
                />
              </Box>
            </Grid>
          </Grid>

          <Points
            title="Coming up, worth watching"
            points={rollup.watchFor}
            itemIds={rollup.itemIds}
          />

          {rollup.unsupportedNumbers.length > 0 && (
            <Alert severity="warning" variant="outlined">
              The AI wrote {rollup.unsupportedNumbers.join(", ")}, which isn&apos;t in the news
              items it was given. Check before relying on it.
            </Alert>
          )}
          <Typography variant="caption" color="text.secondary">
            Not advice and not a forecast. This is {rollup.model} (on your computer) summing up{" "}
            {rollup.itemCount} recent headlines and filings on {created}. News is public, so the
            price has usually <Term k="pricedIn">priced it in</Term> already, and the AI can misread
            things: open the items it cites before acting on anything.
          </Typography>
        </Stack>
      </CardContent>
    </Card>
  );
}

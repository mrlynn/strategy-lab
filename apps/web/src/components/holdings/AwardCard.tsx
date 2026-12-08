import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Grid from "@mui/material/Grid";
import LinearProgress from "@mui/material/LinearProgress";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import { scheduleText, sharesText } from "@strategy-lab/shared";
import { TextLink } from "@/components/links";
import { Term } from "@/components/Term";
import { day, money, pct } from "@/lib/format";
import type { GrantView } from "@/lib/rsu";
import { GrantActions, ManualPriceForm } from "./AwardForms";
import { AwardTabs, AwardWhatIf } from "./AwardWhatIf";

function inDays(n: number): string {
  if (n <= 0) return "today";
  if (n === 1) return "tomorrow";
  if (n < 60) return `in ${n} days`;
  const months = Math.round(n / 30.4);
  return `in about ${months} months`;
}

/** One stock award: progress, what's next, value, and the full schedule. */
export function AwardCard({
  view,
  today,
  compact = false,
}: {
  view: GrantView;
  today: string;
  compact?: boolean;
}) {
  const { grant: g, summary: s } = view;
  const title = g.name ?? `${g.symbol} stock award`;
  const priceNote =
    s.priceFrom === "market"
      ? `at the ${day(s.priceDate)} close of ${money(s.price)}`
      : s.priceFrom === "manual"
        ? `at the ${money(s.price)} you typed${s.priceDate ? ` on ${day(s.priceDate)}` : ""}`
        : "no price yet";

  const tiles = [
    {
      label: <Term k="vesting">Vested so far</Term>,
      value: sharesText(s.vested),
      sub: `of ${sharesText(s.total)} (${pct(s.vestedShare, 0)})`,
    },
    {
      label: <Term k="unvested">Still to vest</Term>,
      value: sharesText(s.unvested),
      sub: s.last ? `last one ${day(s.last.date)}` : undefined,
    },
    {
      label: "Next vest",
      value: s.next ? sharesText(s.next.shares) : "—",
      sub: s.next ? `${day(s.next.date)}, ${inDays(s.daysToNext!)}` : "All vested",
    },
    {
      label: <Term k="unvested">Unvested worth today</Term>,
      value: money(s.unvestedValue, 0),
      sub: priceNote,
    },
  ];

  return (
    <Card sx={{ borderLeft: 4, borderColor: "secondary.main" }}>
      <CardContent>
        <Stack direction="row" sx={{ alignItems: "center", gap: 1, flexWrap: "wrap", mb: 1 }}>
          <Typography variant="h2" sx={{ flexGrow: 1 }}>
            {title}
          </Typography>
          <Chip size="small" label="Not owned yet" variant="outlined" />
          {!compact && (
            <GrantActions
              id={g.id}
              symbol={g.symbol}
              initial={{
                symbol: g.symbol,
                grantDate: g.grantDate ?? "",
                name: g.name ?? "",
                schedule: scheduleText(g.vests),
              }}
            />
          )}
        </Stack>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          <TextLink href={`/stocks/${encodeURIComponent(g.symbol)}`}>{g.symbol}</TextLink>
          {g.grantDate ? `, granted ${day(g.grantDate)}` : ""}. {sharesText(s.total)} shares
          promised over {g.vests.length} vest dates.
        </Typography>

        <Grid container spacing={2} sx={{ mb: 2 }}>
          {tiles.map((m, i) => (
            <Grid key={i} size={{ xs: 6, md: 3 }}>
              <Typography variant="body2" color="text.secondary">
                {m.label}
              </Typography>
              <Typography variant="h5" sx={{ fontWeight: 600 }}>
                {m.value}
              </Typography>
              {m.sub && (
                <Typography variant="caption" color="text.secondary">
                  {m.sub}
                </Typography>
              )}
            </Grid>
          ))}
        </Grid>

        <Box sx={{ mb: 2 }}>
          <LinearProgress
            variant="determinate"
            value={s.vestedShare * 100}
            color="secondary"
            sx={{
              height: 10,
              borderRadius: 5,
              bgcolor: "action.selected",
              "& .MuiLinearProgress-bar": { borderRadius: 5 },
            }}
          />
          <Typography variant="caption" color="text.secondary">
            {pct(s.vestedShare, 0)} vested. In the next 12 months: {sharesText(s.nextYearShares)}{" "}
            shares{s.nextYearValue != null ? `, about ${money(s.nextYearValue, 0)} today` : ""}.
          </Typography>
        </Box>

        {s.priceFrom !== "market" && !compact && (
          <Box sx={{ mb: 2 }}>
            <Typography variant="body2" sx={{ mb: 1 }}>
              The lab has no market prices for {g.symbol} yet. They download automatically if your
              data provider has it; until then you can type the price you see on E*TRADE:
            </Typography>
            <ManualPriceForm id={g.id} current={g.manualPrice} />
          </Box>
        )}

        {!compact && (
          <AwardTabs
            schedule={
              <Box sx={{ overflowX: "auto" }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Vest date</TableCell>
                      <TableCell align="right">Shares</TableCell>
                      <TableCell align="right">Running total</TableCell>
                      <TableCell align="right">Worth at today&apos;s price</TableCell>
                      <TableCell />
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {s.schedule.map((r) => (
                      <TableRow
                        key={r.date}
                        sx={
                          r.status === "vested"
                            ? { "& td": { color: "text.secondary" } }
                            : r.status === "next"
                              ? { "& td": { fontWeight: 700 } }
                              : {}
                        }
                      >
                        <TableCell>{day(r.date)}</TableCell>
                        <TableCell align="right">{sharesText(r.shares)}</TableCell>
                        <TableCell align="right">{sharesText(r.runningTotal)}</TableCell>
                        <TableCell align="right">{money(r.value, 0)}</TableCell>
                        <TableCell>
                          {r.status === "vested" && <Chip size="small" label="Vested" />}
                          {r.status === "next" && (
                            <Chip size="small" color="secondary" label="Next" />
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Box>
            }
            whatIf={
              <AwardWhatIf
                symbol={g.symbol}
                vests={g.vests}
                today={today}
                price={s.price}
                priceNote={
                  s.priceFrom === "market"
                    ? `${day(s.priceDate)} close`
                    : s.priceFrom === "manual"
                      ? "The price you typed"
                      : "Type the price you see on E*TRADE"
                }
              />
            }
          />
        )}
      </CardContent>
    </Card>
  );
}

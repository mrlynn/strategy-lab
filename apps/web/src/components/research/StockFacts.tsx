import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Grid from "@mui/material/Grid";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import {
  CALM_TEXT,
  TREND_TEXT,
  calmLabel,
  trendLabel,
  type Sp500Member,
  type StockStats,
} from "@strategy-lab/shared";
import { Term } from "@/components/Term";
import { day, fixed, money, pct, signedPct } from "@/lib/format";

function Fact({ label, value }: { label: React.ReactNode; value: React.ReactNode }) {
  return (
    <Box>
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
      <Typography variant="body1">{value}</Typography>
    </Box>
  );
}

/** Who the company is: sector, home, age, index membership and a description when we have one. */
export function KeyFacts({
  member,
  name,
  exchange,
  description,
  firstDate,
}: {
  member?: Sp500Member;
  name?: string;
  exchange?: string;
  description?: string;
  firstDate: string;
}) {
  return (
    <Card sx={{ height: "100%" }}>
      <CardContent>
        <Typography variant="h2" gutterBottom>
          Key facts
        </Typography>
        <Stack spacing={1.5}>
          {name && <Fact label="Name" value={name} />}
          {member && (
            <>
              <Fact
                label={<Term k="sector">Sector</Term>}
                value={`${member.sector} · ${member.industry}`}
              />
              <Fact label="Headquarters" value={member.headquarters} />
              {member.founded && <Fact label="Founded" value={member.founded} />}
              <Fact
                label={<Term k="sp500">In the S&P 500</Term>}
                value={member.added ? `Yes, since ${day(member.added)}` : "Yes"}
              />
            </>
          )}
          {!member && (
            <Fact
              label={<Term k="sp500">In the S&P 500</Term>}
              value="No. It may be a smaller company, a fund, or a foreign company listed in the US."
            />
          )}
          {exchange && <Fact label="Trades on" value={exchange} />}
          <Fact label="Prices stored since" value={day(firstDate)} />
          {description && (
            <Box>
              <Typography variant="body2" color="text.secondary">
                About
              </Typography>
              <Typography
                variant="body2"
                sx={{
                  display: "-webkit-box",
                  WebkitLineClamp: 8,
                  WebkitBoxOrient: "vertical",
                  overflow: "hidden",
                }}
              >
                {description}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Description from Tiingo.
              </Typography>
            </Box>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}

function Tile({
  label,
  value,
  explain,
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  explain: React.ReactNode;
}) {
  return (
    <Grid size={{ xs: 12, sm: 6 }}>
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
      <Typography variant="h5" sx={{ fontWeight: 600 }}>
        {value}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
        {explain}
      </Typography>
    </Grid>
  );
}

/** Where the last close sits between the year's low and high. */
function RangeBar({ low, high, now }: { low: number; high: number; now: number }) {
  const pos = high > low ? Math.min(1, Math.max(0, (now - low) / (high - low))) : 1;
  return (
    <Box sx={{ mt: 0.5, mb: 0.5 }}>
      <Box sx={{ position: "relative", height: 6, borderRadius: 3, bgcolor: "action.hover" }}>
        <Box
          sx={{
            position: "absolute",
            left: `calc(${pos * 100}% - 6px)`,
            top: -3,
            width: 12,
            height: 12,
            borderRadius: "50%",
            bgcolor: "primary.main",
          }}
        />
      </Box>
      <Stack direction="row" sx={{ justifyContent: "space-between", mt: 0.5 }}>
        <Typography variant="caption" color="text.secondary">
          Low {money(low)}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          High {money(high)}
        </Typography>
      </Stack>
    </Box>
  );
}

const compact = (x: number) =>
  x >= 1e9
    ? `$${(x / 1e9).toFixed(1)} billion`
    : x >= 1e6
      ? `$${Math.round(x / 1e6)} million`
      : `$${Math.round(x / 1e3)} thousand`;

/** The past year in plain numbers, each with a sentence saying what it means. */
export function PastYear({ s, symbol }: { s: StockStats; symbol: string }) {
  const trend = trendLabel(s);
  const calm = calmLabel(s.volatility1y);
  const typicalDay = s.volatility1y == null ? null : s.volatility1y / Math.sqrt(252);
  return (
    <Card sx={{ height: "100%" }}>
      <CardContent>
        <Typography variant="h2" data-jump-label="Past year" gutterBottom>
          The past year in plain numbers
        </Typography>
        <Grid container spacing={2.5}>
          <Tile
            label="1-year change"
            value={signedPct(s.change.y1)}
            explain={
              s.change.y1 == null ? (
                "Less than a year of prices stored."
              ) : s.spy1y == null ? (
                "Dividends counted as reinvested."
              ) : (
                <>
                  The <Term k="sp500">S&P 500</Term> (SPY) did {signedPct(s.spy1y)}, so {symbol}{" "}
                  {s.vsSpy1y! >= 0 ? "beat" : "trailed"} it by {pct(Math.abs(s.vsSpy1y!))} points.
                </>
              )
            }
          />
          <Tile
            label={<Term k="trend200">Trend</Term>}
            value={TREND_TEXT[trend].label}
            explain={TREND_TEXT[trend].explain}
          />
          <Grid size={{ xs: 12, sm: 6 }}>
            <Typography variant="body2" color="text.secondary">
              <Term k="week52High">1-year range</Term>
            </Typography>
            <Typography variant="h5" sx={{ fontWeight: 600 }}>
              {s.fromHigh52 > -0.0005 ? "At its high" : `${pct(-s.fromHigh52)} below high`}
            </Typography>
            <RangeBar low={s.low52} high={s.high52} now={s.high52 * (1 + s.fromHigh52)} />
            <Typography variant="body2" color="text.secondary">
              High on {day(s.high52Date)}. Closing prices, adjusted for dividends.
            </Typography>
          </Grid>
          <Tile
            label={<Term k="volatility">How bumpy</Term>}
            value={calm ? `${CALM_TEXT[calm]} (${pct(s.volatility1y, 0)})` : "—"}
            explain={
              typicalDay == null
                ? "Needs a year of prices."
                : `A typical day moves about ${pct(typicalDay)} up or down. The S&P 500 is usually 12 to 20%.`
            }
          />
          <Tile
            label={<Term k="beta">Moves with the market</Term>}
            value={s.beta1y == null ? "—" : `Beta ${fixed(s.beta1y)}`}
            explain={
              s.beta1y == null
                ? "Needs a year of prices for it and SPY."
                : `When the S&P 500 moved 1%, ${symbol} tended to move about ${fixed(Math.max(0, s.beta1y), 1)}% the same way.`
            }
          />
          <Tile
            label={<Term k="maxDrawdown">Worst drop this year</Term>}
            value={pct(s.maxDrawdown1y)}
            explain={`The biggest fall from a high to a later low in the past year. Over all stored history: ${pct(s.maxDrawdownAll)}.`}
          />
          <Tile
            label={<Term k="steadiness">Steadiness</Term>}
            value={s.steadiness1y == null ? "—" : fixed(s.steadiness1y)}
            explain={
              s.steadiness1y == null
                ? "Needs a year of prices."
                : s.steadiness1y >= 0.7
                  ? "The price mostly moved in one direction."
                  : s.steadiness1y >= 0.4
                    ? "A rough direction, with plenty of back and forth."
                    : "No clear direction: lots of back and forth."
            }
          />
          <Tile
            label={<Term k="dollarVolume">Traded a day</Term>}
            value={s.dollarVolume3m == null ? "—" : compact(s.dollarVolume3m)}
            explain={
              s.dollarVolume3m == null
                ? "—"
                : s.dollarVolume3m >= 50e6
                  ? "Heavily traded: easy to buy and sell at a fair price."
                  : s.dollarVolume3m >= 5e6
                    ? "Traded enough for small orders."
                    : "Thinly traded: real costs may be higher than a backtest assumes."
            }
          />
        </Grid>
      </CardContent>
    </Card>
  );
}

import Box from "@mui/material/Box";
import { RollingNumber } from "@/components/brand/RollingNumber";
import { toneOf } from "@/components/brand/rollFigures";
import Grid from "@mui/material/Grid";
import type { PortfolioTotals } from "@strategy-lab/shared";
import { Term } from "@/components/Term";
import { money, signedPct } from "@/lib/format";
import { Stat } from "@/components/Stat";

/** A dollar amount in green when up, red when down, with a sign. */
export function SignedMoney({
  value,
  digits = 0,
  pctValue,
  pctDigits = 1,
  roll = false,
}: {
  value: number | null | undefined;
  digits?: number;
  pctValue?: number | null;
  pctDigits?: number;
  /** Count up and pulse once in mint or apricot (for headline figures, not table cells). */
  roll?: boolean;
}) {
  if (value == null || !Number.isFinite(value)) return <>—</>;
  return (
    <Box
      component="span"
      sx={{ color: value > 0 ? "success.main" : value < 0 ? "error.main" : undefined }}
    >
      {roll ? (
        <RollingNumber
          text={`${value > 0 ? "+" : ""}${money(value, digits)}`}
          tone={toneOf(value)}
        />
      ) : (
        <>
          {value > 0 ? "+" : ""}
          {money(value, digits)}
        </>
      )}
      {pctValue != null ? ` (${signedPct(pctValue, pctDigits)})` : ""}
    </Box>
  );
}

/** Four numbers: what it's worth, today's move, gain since bought, and cash. */
export function PortfolioSummary({
  totals,
  asOf,
  compact = false,
  live = false,
}: {
  totals: PortfolioTotals;
  asOf: string | null;
  compact?: boolean;
  /** Prices are moving: figures just change, with no counting up on every trade. */
  live?: boolean;
}) {
  const cols = compact ? { xs: 6, md: 3 } : { xs: 6, md: 3 };
  return (
    <Grid container spacing={2}>
      <Grid size={cols}>
        <Stat
          roll={!live}
          label={<Term k="marketValue">Worth now</Term>}
          sub={totals.unpriced ? `${totals.unpriced} holding(s) have no price yet` : undefined}
        >
          {money(totals.value, 0)}
        </Stat>
      </Grid>
      <Grid size={cols}>
        <Stat
          roll={!live}
          label={<Term k="daysGain">Today&apos;s change</Term>}
          sub={live ? "So far today" : asOf ? "At the latest close" : undefined}
        >
          <SignedMoney
            value={totals.dayGain}
            pctValue={totals.dayGainPct}
            pctDigits={2}
            roll={!live}
          />
        </Stat>
      </Grid>
      <Grid size={cols}>
        <Stat
          roll={!live}
          label={<Term k="unrealizedGain">Gain since you bought</Term>}
          sub={
            totals.noCost
              ? `Leaves out ${totals.noCost} holding(s) with no price paid`
              : `On ${money(totals.cost, 0)} paid`
          }
        >
          <SignedMoney value={totals.gain} pctValue={totals.gainPct} roll={!live} />
        </Stat>
      </Grid>
      <Grid size={cols}>
        <Stat label="Cash in the account" sub="From your last import">
          {totals.cash ? money(totals.cash, 0) : "—"}
        </Stat>
      </Grid>
    </Grid>
  );
}

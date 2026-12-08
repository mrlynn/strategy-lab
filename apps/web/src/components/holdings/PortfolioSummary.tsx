import Box from "@mui/material/Box";
import Grid from "@mui/material/Grid";
import Typography from "@mui/material/Typography";
import type { PortfolioTotals } from "@strategy-lab/shared";
import { Term } from "@/components/Term";
import { money, signedPct } from "@/lib/format";

/** A dollar amount in green when up, red when down, with a sign. */
export function SignedMoney({
  value,
  digits = 0,
  pctValue,
  pctDigits = 1,
}: {
  value: number | null | undefined;
  digits?: number;
  pctValue?: number | null;
  pctDigits?: number;
}) {
  if (value == null || !Number.isFinite(value)) return <>—</>;
  return (
    <Box
      component="span"
      sx={{ color: value > 0 ? "success.main" : value < 0 ? "error.main" : undefined }}
    >
      {value > 0 ? "+" : ""}
      {money(value, digits)}
      {pctValue != null ? ` (${signedPct(pctValue, pctDigits)})` : ""}
    </Box>
  );
}

function Stat({
  label,
  children,
  sub,
}: {
  label: React.ReactNode;
  children: React.ReactNode;
  sub?: React.ReactNode;
}) {
  return (
    <Box>
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
      <Typography variant="h5" sx={{ fontWeight: 600 }}>
        {children}
      </Typography>
      {sub && (
        <Typography variant="caption" color="text.secondary">
          {sub}
        </Typography>
      )}
    </Box>
  );
}

/** Four numbers: what it's worth, today's move, gain since bought, and cash. */
export function PortfolioSummary({
  totals,
  asOf,
  compact = false,
}: {
  totals: PortfolioTotals;
  asOf: string | null;
  compact?: boolean;
}) {
  const cols = compact ? { xs: 6, md: 3 } : { xs: 6, md: 3 };
  return (
    <Grid container spacing={2}>
      <Grid size={cols}>
        <Stat
          label={<Term k="marketValue">Worth now</Term>}
          sub={totals.unpriced ? `${totals.unpriced} holding(s) have no price yet` : undefined}
        >
          {money(totals.value, 0)}
        </Stat>
      </Grid>
      <Grid size={cols}>
        <Stat
          label={<Term k="daysGain">Today&apos;s change</Term>}
          sub={asOf ? `At the latest close` : undefined}
        >
          <SignedMoney value={totals.dayGain} pctValue={totals.dayGainPct} pctDigits={2} />
        </Stat>
      </Grid>
      <Grid size={cols}>
        <Stat
          label={<Term k="unrealizedGain">Gain since you bought</Term>}
          sub={
            totals.noCost
              ? `Leaves out ${totals.noCost} holding(s) with no price paid`
              : `On ${money(totals.cost, 0)} paid`
          }
        >
          <SignedMoney value={totals.gain} pctValue={totals.gainPct} />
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

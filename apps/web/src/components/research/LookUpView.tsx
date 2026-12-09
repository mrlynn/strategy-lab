import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import LinearProgress from "@mui/material/LinearProgress";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { enqueueJob, getStockProfile, jobsCollection } from "@strategy-lab/db";
import { AppShell } from "@/components/AppShell";
import { AutoRefresh } from "@/components/run/AutoRefresh";
import { LookUpAgainButton } from "@/components/research/LookUpAgainButton";
import { StockSearch } from "@/components/research/StockSearch";
import { getDb } from "@/lib/db";
import { StockLogo } from "@/components/stocks/StockLogo";

const todayUtc = () => new Date().toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86_400_000;

/** Asks the worker to top up a ticker's prices when they're more than a few days old. */
export async function refreshIfStale(symbol: string, lastDate: string, onList: boolean) {
  if (onList || daysBetween(lastDate, todayUtc()) <= 4) return;
  await enqueueJob(
    getDb(),
    "look-up-stock",
    { symbol },
    { dedupeKey: `look-up:${symbol}:${todayUtc()}`, maxAttempts: 1 },
  );
}

/** Shown while the worker fetches a ticker nobody has looked at before. */
export async function LookUpView({ symbol }: { symbol: string }) {
  const db = getDb();
  const [profile, job] = await Promise.all([
    getStockProfile(db, symbol),
    jobsCollection(db).findOne(
      { type: "look-up-stock", "payload.symbol": symbol },
      { sort: { createdAt: -1 } },
    ),
  ]);
  if (!job && !profile?.notFound)
    await enqueueJob(
      db,
      "look-up-stock",
      { symbol },
      { dedupeKey: `look-up:${symbol}:${todayUtc()}`, maxAttempts: 1 },
    );
  const working =
    !profile?.notFound && (!job || job.status === "queued" || job.status === "running");
  return (
    <AppShell>
      <AutoRefresh active={working} />
      <Stack spacing={3} sx={{ maxWidth: 720 }}>
        <Typography variant="h1" sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
          <StockLogo symbol={symbol} size={44} />
          {symbol}
        </Typography>
        {profile?.notFound ? (
          <>
            <Alert severity="warning">
              Couldn&apos;t find {symbol}. {profile.error}
            </Alert>
            <StockSearch autoFocus />
          </>
        ) : working ? (
          <Card>
            <CardContent>
              <Typography variant="h2" gutterBottom>
                Getting {symbol}&apos;s prices
              </Typography>
              <Typography color="text.secondary" sx={{ mb: 2 }}>
                The first look at a stock downloads its daily prices back to 2016. It usually takes
                under a minute; this page fills in by itself.
                {job?.status === "queued" && " Waiting for the worker (is npm run dev running?)."}
              </Typography>
              <LinearProgress
                variant={job?.progress ? "determinate" : "indeterminate"}
                value={job?.progress?.percent ?? 0}
              />
              {job?.progress?.message && (
                <Typography variant="caption" color="text.secondary">
                  {job.progress.message}
                </Typography>
              )}
            </CardContent>
          </Card>
        ) : (
          <>
            <Alert severity="error">
              Couldn&apos;t get {symbol}&apos;s prices.{" "}
              {job?.error ?? profile?.error ?? "Alpaca returned no daily prices for it."}
            </Alert>
            <Box>
              <LookUpAgainButton symbol={symbol} />
            </Box>
          </>
        )}
      </Stack>
    </AppShell>
  );
}

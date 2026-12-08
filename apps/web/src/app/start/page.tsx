import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import LinearProgress from "@mui/material/LinearProgress";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { listPots, loadOnboarding } from "@strategy-lab/db";
import { decisionDate } from "@strategy-lab/shared";
import { ActionButton } from "@/components/ActionButton";
import { AppShell } from "@/components/AppShell";
import { LinkButton, TextLink } from "@/components/links";
import { StepCard } from "@/components/start/StepCard";
import { Term } from "@/components/Term";
import { getDb } from "@/lib/db";
import { day, money, signedPct } from "@/lib/format";
import {
  followStarterRule,
  markRoutineSeen,
  setNoStocks,
  setSkippedFollow,
  startStarterPot,
} from "./actions";

export const dynamic = "force-dynamic";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export default async function StartHerePage() {
  const db = getDb();
  const [{ facts, progress }, pots] = await Promise.all([loadOnboarding(db), listPots(db)]);
  const step = Object.fromEntries(progress.steps.map((s) => [s.id, s]));
  const active = pots.filter((p) => p.status === "active");
  // The oldest running pot is the one with the most history to judge.
  const pot = [...active].sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
  const snap = pot?.latest;
  const ahead = snap ? snap.value - snap.benchmarkValue : 0;

  return (
    <AppShell>
      <Stack spacing={3} sx={{ maxWidth: 820, mx: "auto" }}>
        <Box>
          <Typography variant="h1">Start here</Typography>
          <Typography color="text.secondary" sx={{ mt: 1 }}>
            You don&apos;t need to know anything about trading to use this. Four short steps, about
            20 minutes once. After that the lab needs a couple of minutes a day or a week, and it
            does the watching for you.
          </Typography>
        </Box>

        <Box>
          <Stack direction="row" sx={{ justifyContent: "space-between", mb: 0.5 }}>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              {progress.doneCount} of {progress.total} done
            </Typography>
            {!progress.finished && (
              <Typography variant="body2" color="text.secondary">
                Steps tick themselves off as you go
              </Typography>
            )}
          </Stack>
          <LinearProgress
            variant="determinate"
            value={(progress.doneCount / progress.total) * 100}
            sx={{ height: 8, borderRadius: 4 }}
          />
        </Box>

        {progress.finished ? (
          <Alert severity="success">
            You&apos;re all set. From now on the lab opens on{" "}
            <TextLink href="/today">Today</TextLink>. This page stays in the sidebar under{" "}
            <b>Help &amp; settings</b>
            if you want to look at it again.
          </Alert>
        ) : (
          <Alert severity="info" variant="outlined">
            This is a practice and learning tool. It doesn&apos;t know your finances, it
            doesn&apos;t give advice, and it never places real trades. Everything here uses pretend
            money or simply reports what a rule says.
          </Alert>
        )}

        {/* 1. My stocks */}
        <StepCard
          n={1}
          title="Add the stocks you own"
          why="so the lab watches what you actually hold, and knows which ones you plan to keep no matter what."
          done={step.stocks!.done}
          current={progress.next === "stocks"}
        >
          {step.stocks!.skipped ? (
            <Stack spacing={1} sx={{ alignItems: "flex-start" }}>
              <Typography>
                Skipped: you said you don&apos;t own individual stocks. That&apos;s fine, the rest
                works without them.
              </Typography>
              <ActionButton size="small" action={setNoStocks.bind(null, false)}>
                Undo
              </ActionButton>
            </Stack>
          ) : facts.stocks > 0 ? (
            <Stack spacing={1.5} sx={{ alignItems: "flex-start" }}>
              <Typography>
                {plural(facts.stocks, "stock")} added, {facts.longTermStocks} marked{" "}
                <Term k="longTermHolding">long-term</Term>.
              </Typography>
              {facts.longTermStocks === 0 && (
                <Alert severity="info" sx={{ width: "100%" }}>
                  One more thing: on My stocks, switch on <b>Long-term</b> for the ones you plan to
                  keep for years. Their daily signals then show as information only, so the lab
                  won&apos;t nag you about them.
                </Alert>
              )}
              <LinkButton size="small" variant="outlined" href="/stocks">
                Open My stocks
              </LinkButton>
            </Stack>
          ) : (
            <Stack spacing={1.5}>
              <Typography variant="body2">
                Type the tickers (the short codes, like AAPL for Apple) and switch on{" "}
                <b>Long-term</b> for anything you plan to keep for years.
              </Typography>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                <LinkButton variant="contained" href="/stocks">
                  Add my stocks
                </LinkButton>
                <ActionButton color="inherit" action={setNoStocks.bind(null, true)}>
                  I don&apos;t own individual stocks
                </ActionButton>
              </Stack>
            </Stack>
          )}
        </StepCard>

        {/* 2. Play-money pot */}
        <StepCard
          n={2}
          title="Start a $10,000 play-money pot"
          why="it shows you whether a more aggressive style would beat simply holding the whole market, with pretend money and nothing at risk."
          done={step.pot!.done}
          current={progress.next === "pot"}
        >
          {pot ? (
            <Stack spacing={1.5} sx={{ alignItems: "flex-start" }}>
              <Typography>
                <TextLink href={`/pots/${pot._id.toHexString()}`} sx={{ fontWeight: 600 }}>
                  {pot.name}
                </TextLink>{" "}
                started with the {day(pot.startDate)} close.{" "}
                {snap && snap.curve.length > 1
                  ? `It's now ${money(snap.value, 0)} (${signedPct(snap.totalReturn)}); the same money in SPY would be ${money(snap.benchmarkValue, 0)}.`
                  : "It trades forward from here, one day at a time, so there's nothing to see for the first few days."}
              </Typography>
            </Stack>
          ) : (
            <Stack spacing={1.5}>
              <Typography variant="body2">
                One click sets aside a pretend $10,000 using <b>Ride the strongest sectors</b>: it
                holds the 3 sector funds that have risen most over the last 3 months and swaps them
                as the leaders change. It&apos;s compared every day with the same $10,000 simply
                sitting in <Term k="benchmark">SPY</Term> (the 500 largest US companies). Fair
                warning: a style like this can drop 20 to 30% at some point. That&apos;s exactly
                what you want to find out with pretend money.
              </Typography>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                <ActionButton variant="contained" action={startStarterPot} pendingLabel="Starting…">
                  Start my practice pot
                </ActionButton>
                <LinkButton color="inherit" href="/pots/new">
                  Pick a different style
                </LinkButton>
              </Stack>
            </Stack>
          )}
        </StepCard>

        {/* 3. Follow one rule */}
        <StepCard
          n={3}
          title="Follow one simple rule on Today"
          why="it gives you one easy warning light each evening: is the overall market in a healthy uptrend or slipping?"
          done={step.follow!.done}
          current={progress.next === "follow"}
          optional
        >
          {step.follow!.skipped ? (
            <Stack spacing={1} sx={{ alignItems: "flex-start" }}>
              <Typography>Skipped. You can follow a rule on Today any time.</Typography>
              <ActionButton size="small" action={setSkippedFollow.bind(null, false)}>
                Undo
              </ActionButton>
            </Stack>
          ) : facts.follows > 0 ? (
            <Stack spacing={1} sx={{ alignItems: "flex-start" }}>
              <Typography>
                You&apos;re following {plural(facts.follows, "rule")}. Each evening its answer shows
                up on Today.
              </Typography>
              <LinkButton size="small" variant="outlined" href="/today">
                Open Today
              </LinkButton>
            </Stack>
          ) : (
            <Stack spacing={1.5}>
              <Typography variant="body2">
                The suggested rule is the <b>Trend filter on SPY</b>: when SPY&apos;s price is above
                its average over the last 200 trading days (about 10 months), the trend is up and
                the rule says stay invested. When it falls below, the rule would step aside. Big
                crashes have usually started after that line was crossed. Think of it as a warning
                light, not an instruction.
              </Typography>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                <ActionButton
                  variant={progress.next === "follow" ? "contained" : "outlined"}
                  action={followStarterRule}
                  pendingLabel="Following…"
                >
                  Follow the trend filter
                </ActionButton>
                <ActionButton color="inherit" action={setSkippedFollow.bind(null, true)}>
                  Skip this
                </ActionButton>
              </Stack>
            </Stack>
          )}
        </StepCard>

        {/* 4. Routine */}
        <StepCard
          n={4}
          title="Your routine: look, don't touch"
          why="nothing here needs a decision for months. The point is to watch how the pretend money does before risking any real money."
          done={step.routine!.done}
          current={progress.next === "routine"}
        >
          <Stack spacing={2}>
            <Box>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                Once a day or once a week (2 minutes)
              </Typography>
              <Typography variant="body2" component="div">
                <ul style={{ margin: "4px 0", paddingLeft: 20 }}>
                  <li>
                    Open <TextLink href="/pots">Play money</TextLink>: is your pot ahead of or
                    behind SPY?
                  </li>
                  <li>
                    Open <TextLink href="/today">Today</TextLink>: did anything say <b>Sell</b> on a
                    stock you care about? Read the reason. It&apos;s information, not an
                    instruction.
                  </li>
                  <li>That&apos;s it. There&apos;s nothing to click and nothing to buy.</li>
                </ul>
              </Typography>
            </Box>
            <Box>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                What &quot;good&quot; looks like
              </Typography>
              {snap && snap.curve.length > 1 ? (
                <Typography variant="body2" sx={{ mb: 0.5 }}>
                  Right now your pot is <b>{money(snap.value, 0)}</b> ({signedPct(snap.totalReturn)}
                  ) and the same money in SPY is <b>{money(snap.benchmarkValue, 0)}</b> (
                  {signedPct(snap.benchmarkReturn)}), so it&apos;s{" "}
                  {ahead >= 0 ? `ahead by ${money(ahead, 0)}` : `behind by ${money(-ahead, 0)}`}.
                </Typography>
              ) : null}
              <Typography variant="body2">
                Single days mean nothing: prices bounce around. Good means the pot stays ahead of
                SPY over months, and its worst drop along the way is one you could live with if the
                money were real.
              </Typography>
            </Box>
            <Box>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                When to decide
              </Typography>
              <Typography variant="body2">
                {pot ? (
                  <>
                    Around <b>{day(decisionDate(pot.startDate))}</b>, about 3 months after your pot
                    started.
                  </>
                ) : (
                  <>After 2 to 3 months of the pot running.</>
                )}{" "}
                If it clearly beat SPY without drops that scared you, trying that style with a small
                amount of real money might be worth thinking about. If it didn&apos;t, you learned
                that for free, and simply buying and holding is a perfectly good plan.
              </Typography>
            </Box>
            {step.routine!.done ? (
              <Stack direction="row" spacing={1}>
                <LinkButton variant="outlined" href="/today">
                  Open Today
                </LinkButton>
                <LinkButton variant="outlined" href="/pots">
                  Open Play money
                </LinkButton>
              </Stack>
            ) : (
              <Box>
                <ActionButton
                  variant={progress.next === "routine" ? "contained" : "outlined"}
                  action={markRoutineSeen.bind(null, true)}
                >
                  Got it
                </ActionButton>
              </Box>
            )}
          </Stack>
        </StepCard>

        <Typography variant="body2" color="text.secondary">
          Curious about more? The <b>Backtest lab</b> section of the sidebar is where you can write
          and test your own rules and see every past test, and <b>Glossary</b> explains every term.
        </Typography>
      </Stack>
    </AppShell>
  );
}

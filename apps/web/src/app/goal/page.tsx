import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Grid from "@mui/material/Grid";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import InfoOutlined from "@mui/icons-material/InfoOutlined";
import WarningAmberOutlined from "@mui/icons-material/WarningAmberOutlined";
import type { GoalHistory } from "@strategy-lab/engine";
import { AppShell } from "@/components/AppShell";
import { FetchPricesButton } from "@/components/goal/FetchPricesButton";
import { GoalAskAi } from "@/components/goal/GoalAskAi";
import {
  GoalCandidates,
  type CandidateRow,
  type GoalSummary,
} from "@/components/goal/GoalCandidates";
import { GoalChart, type GoalChartLine } from "@/components/goal/GoalChart";
import { GoalForm } from "@/components/goal/GoalForm";
import { GoalMixes, type MixCardData } from "@/components/goal/GoalMixes";
import { GoalProgress } from "@/components/goal/GoalProgress";
import { yearsText } from "@/components/goal/years";
import { JumpBar } from "@/components/JumpBar";
import { LinkButton, TextLink } from "@/components/links";
import { PageExplainer } from "@/components/PageExplainer";
import { PageHeader } from "@/components/PageHeader";
import { Stat } from "@/components/Stat";
import { EmptyState } from "@/components/EmptyState";
import { Term } from "@/components/Term";
import { day, money, pct, signedPct } from "@/lib/format";
import { loadGoalView, type GoalPathId, type GoalPathView } from "@/lib/goal";

export const dynamic = "force-dynamic";

/** Safest to riskiest, so the eye reads the chart left to right as more risk. */
const PATH_COLORS: Record<GoalPathId, string> = {
  cash: "#9e9e9e",
  bonds: "#26a69a",
  balanced: "#7e57c2",
  sp500: "#1e88e5",
  aggressive: "#fb8c00",
};

const summary = (h: GoalHistory | null): GoalSummary | null =>
  h && {
    shares: h.byYear.map((y) => (y.starts >= 5 ? y.share : null)),
    typicalYears: h.typicalYears,
    worstDrop: h.worstDrop,
    worstYear: h.worstYear,
    historyYears: h.historyYears,
    firstDate: h.firstDate,
  };

const shareBy = (h: GoalHistory, years: number) => {
  const y = h.byYear[years - 1];
  return y && y.starts >= 5 ? y.share : null;
};

type Tone = "info" | "heads-up";

function Notes({ notes }: { notes: { tone: Tone; text: React.ReactNode }[] }) {
  return (
    <Stack spacing={1.25}>
      {notes.map((n, i) => (
        <Stack key={i} direction="row" spacing={1.25} sx={{ alignItems: "flex-start" }}>
          {n.tone === "heads-up" ? (
            <WarningAmberOutlined fontSize="small" color="warning" sx={{ mt: 0.25 }} />
          ) : (
            <InfoOutlined fontSize="small" color="action" sx={{ mt: 0.25 }} />
          )}
          <Typography variant="body2">{n.text}</Typography>
        </Stack>
      ))}
    </Stack>
  );
}

function PathRow({ p, start }: { p: GoalPathView; start: number }) {
  const h = p.history;
  return (
    <TableRow>
      <TableCell>
        <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
          <Box sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: PATH_COLORS[p.id] }} />
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {p.label}
          </Typography>
        </Stack>
        <Typography variant="caption" color="text.secondary" component="div" sx={{ maxWidth: 360 }}>
          {p.what}
        </Typography>
      </TableCell>
      {h ? (
        <>
          <TableCell align="right" sx={{ fontWeight: 600 }}>
            {yearsText(h.typicalYears, true)}
          </TableCell>
          <TableCell align="right">{yearsText(h.slowYears, true)}</TableCell>
          <TableCell align="right">{shareBy(h, 5) == null ? "—" : pct(shareBy(h, 5), 0)}</TableCell>
          <TableCell align="right">
            {pct(-h.worstDrop, 0)}
            <Typography variant="caption" color="text.secondary" component="div">
              {money(start, 0)} → {money(start * (1 + h.worstDrop), 0)}
            </Typography>
          </TableCell>
          <TableCell align="right">{signedPct(h.worstYear, 0)}</TableCell>
          <TableCell align="right">{pct(h.cagr, 1)}</TableCell>
        </>
      ) : (
        <TableCell colSpan={6}>
          <Typography variant="body2">
            No prices for {p.missing.join(" and ")} yet. At a rough long-run {pct(p.assumed, 0)} a
            year it would take {yearsText(p.assumedYears)}.
          </Typography>
          <FetchPricesButton symbols={p.missing} />
        </TableCell>
      )}
    </TableRow>
  );
}

const STEPS = (start: number) => [
  {
    title: "Find candidates",
    body: (
      <>
        Look up anything you&apos;re curious about, or use the screener on{" "}
        <TextLink href="/research">Look up &amp; screen</TextLink>, then add the ticker to the list
        above. Funds that own hundreds of companies are a fair first comparison for any single
        stock.
      </>
    ),
  },
  {
    title: "Check one before you put money in",
    body: (
      <>
        <TextLink href={`/research/check?amount=${start}`}>Thinking of buying?</TextLink> shows
        where today&apos;s price sits against its past, how similar moments went, and how much of
        everything you own it would become.
      </>
    ),
  },
  {
    title: "Test a rule, honestly",
    body: (
      <>
        If you have an idea about <em>when</em> to buy or sell, describe it on{" "}
        <TextLink href="/ideas">Idea to test</TextLink> or pick an example on the{" "}
        <TextLink href="/lab">Lab</TextLink>. Only keep it if it beat just holding in the{" "}
        <Term k="outOfSample">unseen-data period</Term> too.
      </>
    ),
  },
  {
    title: "Practise with play money",
    body: (
      <>
        A{" "}
        <TextLink href={`/pots/new?amount=${start}`}>play-money pot of {money(start, 0)}</TextLink>{" "}
        follows the rules you pick from today on, so you see real ups and downs before using real
        money.
      </>
    ),
  },
  {
    title: "Come back every week or so",
    body: (
      <>
        This page updates with each day&apos;s prices. Watching how the odds and the worst falls
        move over months teaches more than any single number here.
      </>
    ),
  },
];

export default async function GoalPage() {
  const v = await loadGoalView();
  const g = v.goal;
  const sp = v.paths.find((p) => p.id === "sp500")!;
  const spy = sp.history;
  const multiple = g.target / g.start;
  const years = Array.from({ length: 10 }, (_, i) => i + 1);
  const lines: GoalChartLine[] = v.paths
    .filter((p) => p.history)
    .map((p) => ({
      id: p.id,
      label: p.label,
      color: PATH_COLORS[p.id],
      shares: years.map((y) => shareBy(p.history!, y)),
    }));
  const rows: CandidateRow[] = v.candidates.map((c) => ({
    symbol: c.symbol,
    name: c.name,
    isFund: c.isFund,
    why: c.why,
    mine: summary(c.history),
    spy: summary(c.spySame),
  }));

  const mixCards: MixCardData[] = v.mix.rows.map((r) => ({
    split: r.split,
    label: r.label,
    shares: r.history ? years.map((y) => shareBy(r.history!, y)) : null,
    typicalYears: r.history?.typicalYears ?? null,
    slowYears: r.history?.slowYears ?? null,
    worstDrop: r.history?.worstDrop ?? null,
    worstYear: r.history?.worstYear ?? null,
    cagr: r.history?.cagr ?? null,
  }));

  const neededText = v.needed
    .map((n) => `${n.years} years, ${n.rate == null ? "out of reach" : pct(n.rate, 0)}`)
    .join("; ");
  const notes: { tone: Tone; text: React.ReactNode }[] = [
    {
      tone: "info",
      text: (
        <>
          Turning {money(g.start, 0)} into {money(g.target, 0)} means{" "}
          {Math.abs(multiple - 2) < 0.01
            ? "doubling it"
            : `growing it ${multiple.toFixed(1)} times`}
          {g.monthly ? `, with ${money(g.monthly, 0)} added each month` : ""}. The growth it needs
          each year, every year: {neededText}. (The <Term k="ruleOf72">rule of 72</Term> is a quick
          check: 72 divided by the yearly return is roughly the years it takes to double.)
        </>
      ),
    },
  ];
  if (spy) {
    const s5 = shareBy(spy, 5);
    notes.push({
      tone: "info",
      text: (
        <>
          In an S&amp;P 500 fund, starting on any week since {day(spy.firstDate)}, half the starts
          reached {money(g.target, 0)} within {yearsText(spy.typicalYears)}
          {s5 != null ? `, and ${pct(s5, 0)} got there within 5 years` : ""}. On the way, its worst
          fall would have taken {money(g.start, 0)} down to{" "}
          {money(g.start * (1 + spy.worstDrop), 0)} for a while.
        </>
      ),
    });
    notes.push({
      tone: "heads-up",
      text: (
        <>
          These prices only go back to {spy.firstDate.slice(0, 4)}, about{" "}
          {Math.round(spy.historyYears)} years, a short slice of history. Here the S&amp;P 500 fund
          grew about {pct(spy.cagr, 0)} a year
          {spy.cagr != null && spy.cagr > 0.11
            ? ", better than its long-run average of nearer 10%"
            : "; over a century it has averaged nearer 10%"}
          , and there have been whole decades of little or nothing. Treat every answer here as one
          range of luck, not a forecast.
        </>
      ),
    });
  } else {
    notes.push({
      tone: "info",
      text: (
        <>
          At about 10% a year, a rough long-run average for the S&amp;P 500, it would take{" "}
          {yearsText(sp.assumedYears)}. Download SPY prices below to see the real range.
        </>
      ),
    });
  }
  if (v.savingOnlyYears != null)
    notes.push({
      tone: "info",
      text: (
        <>
          Just the monthly additions, with no growth at all, would get you there in{" "}
          {yearsText(v.savingOnlyYears)}. Adding money is the one part you control.
        </>
      ),
    });

  return (
    <AppShell>
      <Stack spacing={3}>
        <PageHeader
          eyebrow="Every day"
          title="My goal"
          subtitle={`How long could ${money(g.start, 0)} take to become ${money(g.target, 0)}? Not one guess: what actually happened from every past starting week, for the usual choices and for anything you're researching.`}
          actions={<LinkButton href="#ask-ai-about-my-goal">Ask AI</LinkButton>}
        />
        <PageExplainer>
          the app replays your amounts from every past week it has prices for, and counts how many
          of those starts reached your goal by each year. That shows the range of luck you could
          get, good and bad, not a promise. More return almost always comes with deeper falls along
          the way, so each path shows both. Nothing here says what to buy; it shows what history and
          your tests say so you can decide. For real-money decisions an hour with a fee-only adviser
          is worth it.
        </PageExplainer>
        <JumpBar />

        <Card>
          <CardContent>
            <Typography variant="h2" gutterBottom data-jump-label="Goal">
              Your goal
            </Typography>
            <GoalForm goal={g} />
          </CardContent>
        </Card>

        {v.owned && (
          <GoalProgress
            worth={v.owned.worth}
            asOf={v.owned.asOf}
            start={g.start}
            target={g.target}
          />
        )}

        <Card sx={{ borderLeft: 4, borderColor: "primary.main" }}>
          <CardContent>
            <Typography variant="h2" gutterBottom data-jump-label="Short version">
              The short version
            </Typography>
            <Notes notes={notes} />
            <Grid container spacing={2.5} sx={{ mt: 1 }}>
              {[3, 5, 7, 10].map((y) => {
                const n = v.needed.find((x) => x.years === y)!;
                return (
                  <Grid key={y} size={{ xs: 6, md: 3 }}>
                    <Stat
                      label={`To get there in ${y} years`}
                      value={n.rate == null ? "—" : `${pct(n.rate, 0)} a year`}
                      sub={
                        spy && shareBy(spy, y) != null
                          ? `An S&P 500 fund did it from ${pct(shareBy(spy, y), 0)} of past starts`
                          : "Not enough years of S&P 500 prices to count"
                      }
                    />
                  </Grid>
                );
              })}
            </Grid>
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <Typography variant="h2" gutterBottom data-jump-label="Paths">
              What each path did, from every past starting week
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Each line shows the share of <Term k="pastStarts">past starting weeks</Term> that had
              reached {money(g.target, 0)} by each year. Higher and further left is faster. Gaps
              mean there aren&apos;t enough years of prices yet to count.
            </Typography>
            {lines.length ? (
              <GoalChart lines={lines} years={years} />
            ) : (
              <EmptyState compact scene="brewing" title="No fund prices yet">
                Use the download buttons below; the lines draw themselves once prices arrive.
              </EmptyState>
            )}
            <TableContainer sx={{ mt: 2 }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Path</TableCell>
                    <TableCell align="right">Half got there by</TableCell>
                    <TableCell align="right">9 in 10 by</TableCell>
                    <TableCell align="right">Within 5 years</TableCell>
                    <TableCell align="right">
                      <Term k="maxDrawdown">Worst fall</Term>
                    </TableCell>
                    <TableCell align="right">Worst 12 months</TableCell>
                    <TableCell align="right">
                      <Term k="cagr">Average a year</Term>
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {v.paths.map((p) => (
                    <PathRow key={p.id} p={p} start={g.start} />
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
              Dividends are reinvested; trading costs and taxes are left out. &quot;Not seen&quot;
              means not enough of the past starts got there within the years of prices here.
            </Typography>
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <Typography variant="h2" gutterBottom data-jump-label="Mix builder">
              Try a mix: S&amp;P 500 plus your picks
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
              You don&apos;t have to choose between one fund and a few stocks you like. Put part in
              an S&amp;P 500 fund and part in your own picks, and see how fast each split reached{" "}
              {money(g.target, 0)} in the past and how far it fell on the way. More in your picks
              usually means bigger swings both ways (<Term k="diversification">why</Term>).
            </Typography>
            <GoalMixes
              start={g.start}
              target={g.target}
              picks={v.mix.picks}
              suggestedPicks={v.mix.suggestedPicks}
              splits={v.mix.splits}
              choices={v.mix.choices}
              cards={mixCards}
              window={v.mix.window}
            />
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <Typography variant="h2" gutterBottom data-jump-label="Researching">
              What you&apos;re researching
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              The same replay for any ticker, next to an S&amp;P 500 fund over exactly the same
              years. A single stock that did better here may have been lucky, and the stocks people
              look at today are often the ones that already went up (
              <Term k="survivorship">survivorship</Term>). Its worst fall is the price of that
              chance.
            </Typography>
            <GoalCandidates goal={g} rows={rows} suggested={v.suggested} />
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <Typography variant="h2" gutterBottom data-jump-label="Routine">
              A research routine
            </Typography>
            <Grid container spacing={2.5}>
              {STEPS(g.start).map((s, i) => (
                <Grid key={s.title} size={{ xs: 12, sm: 6, lg: 12 / 5 }}>
                  <Typography variant="overline" color="text.secondary">
                    Step {i + 1}
                  </Typography>
                  <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                    {s.title}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {s.body}
                  </Typography>
                </Grid>
              ))}
            </Grid>
          </CardContent>
        </Card>

        <Box id="ask-ai-about-my-goal">
          <GoalAskAi />
        </Box>
      </Stack>
    </AppShell>
  );
}

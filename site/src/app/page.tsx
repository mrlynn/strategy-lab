import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Container from "@mui/material/Container";
import Link from "@mui/material/Link";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import { REPO_URL, SUPPORT_URL } from "@/lib/site";
import { lessons } from "@/lib/learn";

const LESSON_COUNT = lessons.all().length;
import { GitHubIcon } from "@/components/icons";

function Shot({
  name,
  dark,
  alt,
  priority,
}: {
  name: string;
  dark?: string;
  alt: string;
  priority?: boolean;
}) {
  return (
    <>
      <img
        className={`shot shot-light${dark ? " has-dark" : ""}`}
        src={`/shots/${name}.webp`}
        alt={alt}
        loading={priority ? "eager" : "lazy"}
        decoding="async"
      />
      {dark && (
        <img
          className="shot shot-dark"
          src={`/shots/${dark}.webp`}
          alt={alt}
          loading="lazy"
          decoding="async"
        />
      )}
    </>
  );
}

function SectionHead({
  kicker,
  title,
  children,
}: {
  kicker: string;
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <Box sx={{ textAlign: "center", maxWidth: 760, mx: "auto", mb: { xs: 4, md: 6 } }}>
      <Typography variant="overline" color="primary" component="p">
        {kicker}
      </Typography>
      <Typography variant="h2" sx={{ mb: 1.5 }}>
        {title}
      </Typography>
      {children && (
        <Typography variant="subtitle1" color="text.secondary">
          {children}
        </Typography>
      )}
    </Box>
  );
}

const FEATURES: {
  kicker: string;
  title: string;
  body: string;
  points: string[];
  shot: string;
  dark?: string;
  alt: string;
}[] = [
  {
    kicker: "Backtest lab",
    title: "Try an idea on ten years of prices, honestly.",
    body: 'Write a rule like "buy when the price is above its 200-day average, sell when it drops below". Start from five ready-made examples or the rule builder. The lab replays it day by day, with trading costs, and tells you in plain words whether it beat simply holding the S&P 500.',
    points: [
      "A verdict first, then every number with what it means and what a good value looks like",
      "Every simulated trade listed, with the reason it bought and sold",
      "Results split into the part you tuned and a part you didn't, so luck shows up as luck",
    ],
    shot: "backtest-result",
    dark: "backtest-result-dark",
    alt: "A backtest result page: a verdict box, returns for the strategy and for holding SPY, and the rules it ran",
  },
  {
    kicker: "Play money",
    title: "Run it forward with pretend money.",
    body: "Start a $10,000 play-money pot with a strategy and it trades every evening on new prices, so you can see whether an idea holds up on days it has never seen. Today shows what each rule you follow would do tomorrow.",
    points: [
      "Orders fill at the next day's open, with costs, like the backtest",
      "Compare each pot with the same money in the S&P 500",
      "Nothing is ever sent to a broker",
    ],
    shot: "play-money",
    alt: "A $10,000 practice pot page with its value, the S&P 500 comparison and the strategy it follows",
  },
  {
    kicker: "Market hub",
    title: "What the market did, and what it means for you.",
    body: "One page every morning: the S&P 500, Nasdaq, yields, oil, gold and Bitcoin, a heatmap of sectors, the dates that move markets, and your own stocks next to it all. A local AI writes a short story of the day from the headlines, and teaches one idea that matters today.",
    points: [
      "Overnight page for pre-market and after-hours moves and earnings",
      "Upcoming Fed, inflation and jobs report dates",
      "Your holdings and play-money pots against the market",
    ],
    shot: "overnight",
    alt: "The Overnight page: what happened since yesterday's close, pre-market moves and earnings",
  },
  {
    kicker: "Ask AI, on your computer",
    title: "Plain-English answers that show their work.",
    body: "Ask about any stock, your own money, a backtest or the news. The app works out every number first and the model may only cite those facts, so answers come with sources you can hover. It runs on a free local model through Ollama, so nothing leaves your computer.",
    points: [
      '"Test a hunch" turns a sentence into real rules and runs a backtest',
      "Morning briefing on your stocks and rules",
      "Never predicts prices or says buy or sell",
    ],
    shot: "ask-ai-hunch",
    alt: "Ask AI testing the hunch 'buy SPY after it drops 10% in a month': a chart against just holding SPY with cited facts",
  },
  {
    kicker: "Research",
    title: "Look anything up, and check before you buy.",
    body: 'Search any US stock or fund for its past year in plain numbers, a pro-style chart with indicators you can switch on, news and SEC filings read by the local AI, and a screener over the S&P 500. "Thinking of buying?" checks a ticker and an amount against its own history and what you already own.',
    points: [
      "Candles, averages, RSI, MACD and Bollinger Bands, each explained in a line",
      "Company filings and insider trades, summarised with the case against",
      "What-ifs: what a past drop would do to your money today",
    ],
    shot: "thinking-of-buying",
    alt: "The Thinking of buying? check for $1,000 of NVDA: a short version with what the price history says",
  },
  {
    kicker: "Day-trading desk",
    title: "Minute charts and live alerts, when you want them.",
    body: "A trading desk with linked minute charts, VWAP, a watchlist, position sizing from your stop and a daily loss limit. A scanner finds stocks gapping, hitting new highs or trading unusually heavily, and live alerts pop up on any page.",
    points: [
      "Free live prices from Alpaca's IEX feed",
      "Sizing that tells you the most you could lose before you buy",
      "Still never places an order",
    ],
    shot: "trading-desk",
    alt: "The trading desk in dark mode: four minute charts with VWAP, a watchlist, position sizing and a daily loss limit",
  },
  {
    kicker: "Politicians' trades",
    title: "See what Congress trades, and test copying it.",
    body: "Stock trades that members of the House and Senate report under the STOCK Act, read straight from the official filings. Each person's page asks a fair question: if you had copied each purchase the day it became public, would you have beaten the S&P 500?",
    points: [
      "Official House Clerk and Senate reports, updated each evening",
      "Copy tests use the day the report went public, never the trade date",
      "Start a play-money pot that copies someone from today on",
    ],
    shot: "politicians-copy-test",
    alt: "A Congress member's copy test: copying their reports compared with the same money in SPY",
  },
];

const PERSONAS = [
  {
    tag: "New to both",
    title: "Never used a terminal, never bought a stock",
    body: "Start with a five-minute terminal guide and lesson 1. The setup wizard does the rest.",
    href: "/start/?tech=t0&market=m0",
  },
  {
    tag: "Engineer",
    title: "I write code; markets are a mystery",
    body: "The install will take you minutes. The lessons are written for exactly you.",
    href: "/start/?who=builder&tech=t2&market=m1",
  },
  {
    tag: "Investor",
    title: "I pick stocks, but I've never tested a strategy",
    body: "A guided install, then straight to backtests, overfitting and reading results.",
    href: "/start/?tech=t1&market=m2",
  },
  {
    tag: "Quant-curious",
    title: "I know Sharpe ratios and run my own servers",
    body: "Wire it up by hand, read the engine's rules, and start testing honestly.",
    href: "/start/?who=builder&tech=t3&market=m3",
  },
];

const TRACK_TEASERS: [string, string][] = [
  ["Market basics:", "stocks, index funds, a trading day, returns and risk."],
  ["Charts and signals:", "candles, moving averages, RSI, MACD, Bollinger Bands."],
  ["Testing ideas honestly:", "backtests, costs, overfitting, sizing, stops, play money."],
  ["Research and the real world:", "filings, insider trades, Congress trades, day trading."],
];

const HONEST = [
  {
    title: "No peeking at tomorrow",
    body: "Rules are checked after each day's close and orders fill at the next day's open. The engine refuses any rule that reads the future, and tests prove it.",
  },
  {
    title: "Costs included",
    body: "Every fill pays slippage and a commission, so a strategy that only works for free shows up as one that doesn't work.",
  },
  {
    title: "Training period vs test period",
    body: "Every run is split in two: the stretch you were allowed to tune on, and a later stretch you weren't. If the results collapse in the test period, you'll see it.",
  },
  {
    title: "Every trade visible",
    body: "Each simulated buy and sell is listed with its reason, and the command line writes a spreadsheet you can check by hand.",
  },
  {
    title: "Same answer every time",
    body: "Raw prices are never overwritten, and each run records its data snapshot, so rerunning an old test gives the same trades.",
  },
  {
    title: "Teaches as it goes",
    body: "Every page opens with what it means. Dotted words have a one-line explanation, and the glossary has every term.",
  },
];

const STACK = [
  { name: "Next.js + Material UI", what: "The app you see, in your browser or its own window" },
  { name: "Node.js worker", what: "Downloads prices and news each evening and runs backtests" },
  { name: "MongoDB", what: "Stores prices, strategies and results, on your computer or in Atlas" },
  { name: "Ollama", what: "Runs a free AI model on your computer (optional)" },
  { name: "Electron", what: "The double-click app for Mac, Windows and Linux" },
  { name: "Free data", what: "Alpaca, SEC EDGAR, FRED, House and Senate reports and more" },
];

export default function Home() {
  return (
    <>
      {/* Hero */}
      <Box
        sx={{
          pt: { xs: 7, md: 11 },
          pb: { xs: 5, md: 7 },
          textAlign: "center",
          overflow: "hidden",
        }}
      >
        <Container maxWidth="md">
          <Box
            component="img"
            src="/icon.svg"
            alt="Strategy Lab logo: a flask holding a market chart"
            sx={{
              display: "block",
              width: { xs: 88, md: 112 },
              height: { xs: 88, md: 112 },
              mx: "auto",
              mb: 3,
              borderRadius: "22.5%",
              boxShadow: "0 12px 32px rgba(52, 51, 105, 0.28)",
            }}
          />
          <Chip
            label="Free · for tech-minded people new to the markets"
            variant="outlined"
            sx={{ mb: 3, fontWeight: 500 }}
          />
          <Typography variant="h1" sx={{ fontSize: "clamp(2.5rem, 7vw, 4.6rem)", mb: 2.5 }}>
            Increase your stock
            <br />
            and trading IQ.
          </Typography>
          <Typography
            variant="subtitle1"
            color="text.secondary"
            sx={{ fontSize: "clamp(1.05rem, 2.4vw, 1.3rem)", maxWidth: 700, mx: "auto", mb: 4 }}
          >
            You&apos;re comfortable with technology. Markets are the new part. Strategy Lab teaches
            you what the numbers mean, lets you test trading ideas on ten years of real prices with
            honest costs, and gives you play money to practise with. Free, and it runs on your own
            computer.
          </Typography>
          <Box sx={{ display: "flex", gap: 1.5, justifyContent: "center", flexWrap: "wrap" }}>
            <Button
              href="/start/"
              variant="contained"
              size="large"
              disableElevation
              sx={{ borderRadius: 99, px: 3.5 }}
            >
              Find your path
            </Button>
            <Button
              href="/learn/"
              variant="outlined"
              size="large"
              sx={{ borderRadius: 99, px: 3.5 }}
            >
              Start learning
            </Button>
          </Box>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
            Or <Link href="#tour">watch the 87-second tour</Link> ·{" "}
            <Link href="/docs/quick-start/">install it</Link>
          </Typography>
        </Container>
        <Container maxWidth="lg" sx={{ mt: { xs: 6, md: 8 } }}>
          <Shot
            name="market-hub-light"
            dark="market-hub-dark"
            alt="Strategy Lab's Market hub page"
            priority
          />
        </Container>
      </Box>

      {/* Choose your path */}
      <Box
        sx={{
          py: { xs: 6, md: 9 },
          bgcolor: "background.paper",
          borderBlock: 1,
          borderColor: "divider",
        }}
      >
        <Container maxWidth="lg">
          <SectionHead kicker="Choose your own adventure" title="Start where you are.">
            Never opened a terminal? Never bought a stock? Both are fine. Tell us who you are and
            get a plan made for you: how to install it, which lessons to read, and what to try
            first.
          </SectionHead>
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr", md: "repeat(4, 1fr)" },
              gap: 2,
              mb: 3,
            }}
          >
            {PERSONAS.map((p) => (
              <Paper
                key={p.title}
                component="a"
                href={p.href}
                sx={{
                  p: 2.5,
                  textDecoration: "none",
                  color: "inherit",
                  bgcolor: "background.default",
                  "&:hover": { borderColor: "primary.main" },
                }}
              >
                <Typography variant="caption" color="primary" sx={{ fontWeight: 600 }}>
                  {p.tag}
                </Typography>
                <Typography sx={{ fontWeight: 650, my: 0.5 }}>{p.title}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {p.body}
                </Typography>
              </Paper>
            ))}
          </Box>
          <Box sx={{ textAlign: "center" }}>
            <Button
              href="/start/"
              variant="contained"
              disableElevation
              sx={{ borderRadius: 99, px: 3 }}
            >
              Answer five quick questions
            </Button>
          </Box>
        </Container>
      </Box>

      {/* Learn */}
      <Container maxWidth="lg" sx={{ py: { xs: 6, md: 10 } }}>
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", md: "5fr 7fr" },
            gap: { xs: 4, md: 6 },
            alignItems: "center",
          }}
        >
          <Box>
            <Typography variant="overline" color="primary" component="p">
              Learn by doing
            </Typography>
            <Typography variant="h2" sx={{ mb: 2 }}>
              A short course, and a lab to practise in.
            </Typography>
            <Typography color="text.secondary" sx={{ mb: 2.5 }}>
              {LESSON_COUNT} plain-language lessons take you from &quot;what is a stock?&quot; to
              reading a backtest like a professional. Every lesson ends with something to try in the
              app and two questions to check yourself.
            </Typography>
            <Box component="ol" sx={{ m: 0, pl: 2.5, mb: 2.5, "& li": { mb: 1 } }}>
              {TRACK_TEASERS.map(([t, b]) => (
                <li key={t}>
                  <Typography>
                    <strong>{t}</strong> <span style={{ color: "var(--sl-muted)" }}>{b}</span>
                  </Typography>
                </li>
              ))}
            </Box>
            <Typography color="text.secondary" sx={{ mb: 2.5 }}>
              And the app keeps teaching: every page opens with <em>What this page means</em>, every
              dotted word explains itself, and Ask AI walks you through your own results.
            </Typography>
            <Box sx={{ display: "flex", gap: 1.5, flexWrap: "wrap" }}>
              <Button
                href="/learn/"
                variant="contained"
                disableElevation
                sx={{ borderRadius: 99, px: 3 }}
              >
                See the lessons
              </Button>
              <Button href="/learn/glossary/" sx={{ borderRadius: 99, px: 2 }}>
                Browse the glossary
              </Button>
            </Box>
          </Box>
          <Shot
            name="today"
            alt="The Today page, with a 'What this page means' box explaining it in plain words"
          />
        </Box>
      </Container>

      {/* Problem */}
      <Box
        sx={{
          py: { xs: 6, md: 9 },
          bgcolor: "background.paper",
          borderBlock: 1,
          borderColor: "divider",
        }}
      >
        <Container maxWidth="lg">
          <SectionHead kicker="Why a lab" title="Most trading advice can't be checked. Yours can.">
            Tips, charts and hot takes are everywhere, and almost none of them come with evidence.
            In Strategy Lab every idea becomes plain rules you can test on years of prices, with the
            costs and the honest comparison most tools leave out. You learn what works by watching
            ideas fail safely.
          </SectionHead>
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", md: "repeat(4, 1fr)" },
              gap: 2,
            }}
          >
            {[
              [
                "1",
                "Learn the idea",
                "A lesson explains it in plain words: moving averages, RSI, drawdowns, whatever caught your eye.",
              ],
              [
                "2",
                "Write it as rules",
                "When to buy, when to sell, how much. Start from an example or describe it to Ask AI.",
              ],
              [
                "3",
                "Test it honestly",
                "On daily prices since 2016, with costs, against simply holding the S&P 500.",
              ],
              [
                "4",
                "Practise with play money",
                "A pretend $10,000 pot follows it each evening, on prices it has never seen.",
              ],
            ].map(([n, t, b]) => (
              <Paper key={n} sx={{ p: 2.5, bgcolor: "background.default" }}>
                <Typography
                  color="primary"
                  sx={{ fontWeight: 700, fontSize: "1.6rem", lineHeight: 1, mb: 1 }}
                >
                  {n}
                </Typography>
                <Typography sx={{ fontWeight: 650, mb: 0.5 }}>{t}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {b}
                </Typography>
              </Paper>
            ))}
          </Box>
        </Container>
      </Box>

      {/* Video */}
      <Box
        id="tour"
        sx={{
          py: { xs: 6, md: 9 },
          borderBlock: 1,
          borderColor: "divider",
          scrollMarginTop: "56px",
        }}
      >
        <Container maxWidth="lg">
          <SectionHead kicker="The tour" title="See it in 87 seconds.">
            Market hub, a backtest, play money, Ask AI, research and Congress trades. No sound
            needed. Everything runs on made-up prices and holdings; the Congress trades are real
            public filings.
          </SectionHead>
          <Box
            component="video"
            controls
            preload="none"
            playsInline
            poster="/media/strategy-lab-demo-poster.jpg"
            sx={{
              width: "100%",
              borderRadius: "16px",
              border: 1,
              borderColor: "divider",
              display: "block",
              bgcolor: "#000",
              aspectRatio: "16 / 9",
            }}
          >
            <source src="/media/strategy-lab-demo.mp4" type="video/mp4" />
          </Box>
        </Container>
      </Box>

      {/* Features */}
      <Container
        id="features"
        maxWidth="lg"
        sx={{ py: { xs: 6, md: 10 }, scrollMarginTop: "56px" }}
      >
        <SectionHead kicker="What's inside" title="A whole lab, not just a backtester.">
          Built for someone who wants to learn how trading signals work, with sensible defaults and
          an explanation on every page.
        </SectionHead>
        {FEATURES.map((f, i) => (
          <Box
            key={f.kicker}
            component="section"
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", md: i % 2 ? "7fr 5fr" : "5fr 7fr" },
              gap: { xs: 3, md: 6 },
              alignItems: "center",
              mb: { xs: 8, md: 12 },
            }}
          >
            <Box sx={{ order: { xs: 0, md: i % 2 ? 1 : 0 } }}>
              <Typography variant="overline" color="primary" component="p">
                {f.kicker}
              </Typography>
              <Typography
                variant="h3"
                component="h3"
                sx={{ fontSize: "clamp(1.4rem, 2.6vw, 1.9rem)", mb: 1.5, lineHeight: 1.15 }}
              >
                {f.title}
              </Typography>
              <Typography color="text.secondary" sx={{ mb: 2 }}>
                {f.body}
              </Typography>
              <Box
                component="ul"
                sx={{ m: 0, pl: 2.5, color: "text.secondary", "& li": { mb: 0.75 } }}
              >
                {f.points.map((p) => (
                  <li key={p}>
                    <Typography variant="body2">{p}</Typography>
                  </li>
                ))}
              </Box>
            </Box>
            <Box>
              <Shot name={f.shot} dark={f.dark} alt={f.alt} />
            </Box>
          </Box>
        ))}
      </Container>

      {/* Honest */}
      <Box
        id="honest"
        sx={{
          py: { xs: 6, md: 9 },
          bgcolor: "background.paper",
          borderBlock: 1,
          borderColor: "divider",
          scrollMarginTop: "56px",
        }}
      >
        <Container maxWidth="lg">
          <SectionHead kicker="Why you can trust the numbers" title="Honest by design.">
            A backtest is only useful if it can&apos;t cheat. These rules are built into the engine,
            not left to you.
          </SectionHead>
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr", md: "repeat(3, 1fr)" },
              gap: 2,
            }}
          >
            {HONEST.map((h) => (
              <Paper key={h.title} sx={{ p: 2.5, bgcolor: "background.default" }}>
                <Typography sx={{ fontWeight: 650, mb: 0.5 }}>{h.title}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {h.body}
                </Typography>
              </Paper>
            ))}
          </Box>
          <Typography variant="body2" color="text.secondary" sx={{ textAlign: "center", mt: 3 }}>
            More in <Link href="/docs/honest-backtests/">how a backtest stays honest</Link>.
          </Typography>
        </Container>
      </Box>

      {/* Private */}
      <Container maxWidth="lg" sx={{ py: { xs: 6, md: 10 } }}>
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
            gap: { xs: 4, md: 8 },
            alignItems: "center",
          }}
        >
          <Box>
            <Typography variant="overline" color="primary" component="p">
              Private and free
            </Typography>
            <Typography variant="h2" sx={{ mb: 2 }}>
              Your money stays your business.
            </Typography>
            <Box component="ul" sx={{ m: 0, pl: 2.5, "& li": { mb: 1.25 } }}>
              {[
                [
                  "Runs on your computer.",
                  "The app, the database and the AI model live on your own machine. There's no Strategy Lab account and no server of ours.",
                ],
                ["Only you can sign in.", "GitHub sign-in that lets in one account: yours."],
                [
                  "Keys stay local.",
                  "Every key sits in one settings file that never goes to GitHub, and each key is only ever sent to the service it belongs to.",
                ],
                [
                  "Free data.",
                  "Prices, news, filings and Congress reports all come from free accounts or public sources. The only paid option is Claude for Ask AI, off by default with a monthly limit.",
                ],
                [
                  "Never trades.",
                  "It reads prices and reports what rules would have done. It can't place an order, real or pretend.",
                ],
              ].map(([t, b]) => (
                <li key={t}>
                  <Typography>
                    <strong>{t}</strong> <span style={{ color: "var(--sl-muted)" }}>{b}</span>
                  </Typography>
                </li>
              ))}
            </Box>
          </Box>
          <Shot
            name="morning-briefing"
            alt="Morning briefing written by the local model, with a chart of where your money sits"
          />
        </Box>
      </Container>

      {/* Stack */}
      <Box
        sx={{
          py: { xs: 6, md: 9 },
          bgcolor: "background.paper",
          borderBlock: 1,
          borderColor: "divider",
        }}
      >
        <Container maxWidth="lg">
          <SectionHead kicker="Under the hood" title="Ordinary, well-known parts.">
            Everything is documented step by step, for every piece. The setup wizard installs and
            tests most of it for you.
          </SectionHead>
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr", md: "repeat(3, 1fr)" },
              gap: 2,
              mb: 4,
            }}
          >
            {STACK.map((s) => (
              <Paper key={s.name} sx={{ p: 2.5, bgcolor: "background.default" }}>
                <Typography sx={{ fontWeight: 650 }}>{s.name}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {s.what}
                </Typography>
              </Paper>
            ))}
          </Box>
          <Box sx={{ textAlign: "center" }}>
            <Button href="/docs/introduction/" variant="outlined" sx={{ borderRadius: 99, px: 3 }}>
              See what you need
            </Button>
          </Box>
        </Container>
      </Box>

      {/* Install CTA */}
      <Container maxWidth="md" sx={{ py: { xs: 7, md: 11 }, textAlign: "center" }}>
        <Typography variant="h2" sx={{ mb: 1.5 }}>
          Up and running in about 20 minutes.
        </Typography>
        <Typography variant="subtitle1" color="text.secondary" sx={{ mb: 3 }}>
          Clone it, run the wizard, start it. The wizard asks before installing anything, gives you
          a link for each free key, and tests it on the spot.
        </Typography>
        <Box
          component="pre"
          sx={{
            textAlign: "left",
            m: "0 auto 3",
            p: 2.5,
            borderRadius: "12px",
            bgcolor: "var(--sl-code-bg)",
            border: 1,
            borderColor: "divider",
            fontFamily: "var(--sl-mono)",
            fontSize: "0.9rem",
            overflowX: "auto",
            maxWidth: 620,
          }}
        >
          {`git clone https://github.com/mrlynn/strategy-lab.git
cd strategy-lab
npm run setup      # the setup wizard
npm run dev        # http://localhost:3000`}
        </Box>
        <Box sx={{ display: "flex", gap: 1.5, justifyContent: "center", flexWrap: "wrap" }}>
          <Button
            href="/docs/quick-start/"
            variant="contained"
            size="large"
            disableElevation
            sx={{ borderRadius: 99, px: 3.5 }}
          >
            Read the quick start
          </Button>
          <Button
            href={REPO_URL}
            target="_blank"
            rel="noopener"
            variant="outlined"
            size="large"
            startIcon={<GitHubIcon size={18} />}
            sx={{ borderRadius: 99, px: 3 }}
          >
            View on GitHub
          </Button>
        </Box>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 4 }}>
          Strategy Lab is free, with nothing locked away. If it helps you,{" "}
          <Link href={SUPPORT_URL} target="_blank" rel="noopener">
            you can chip in
          </Link>{" "}
          toward its upkeep.
        </Typography>
      </Container>
    </>
  );
}

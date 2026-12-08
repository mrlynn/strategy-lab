import AppBar from "@mui/material/AppBar";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Container from "@mui/material/Container";
import Toolbar from "@mui/material/Toolbar";
import Typography from "@mui/material/Typography";
import { loadOnboarding } from "@strategy-lab/db";
import { auth, signOut } from "@/auth";
import { getDb } from "@/lib/db";
import { TextLink } from "./links";
import { ExploreMenu, type ExploreItem } from "./ExploreMenu";
import { NavButton } from "./NavButton";
import { StockSearch } from "./research/StockSearch";
import { TickerStrip } from "./ticker/TickerStrip";

const EXPLORE: ExploreItem[] = [
  { href: "/watchlist", label: "Watchlist", hint: "Your price alerts and chart notes" },
  {
    href: "/compare",
    label: "Compare stocks",
    hint: "Any tickers side by side: growth, risk, how they move together",
  },
  {
    href: "/politicians",
    label: "Politicians' trades",
    hint: "What members of Congress report buying, and what copying them would have done",
  },
  { href: "/lab", label: "Backtest lab", hint: "Test rules against years of past prices" },
  { href: "/strategies", label: "Strategies", hint: "Ready-made examples and the rule editor" },
  { href: "/runs", label: "Past tests", hint: "Every backtest you've run" },
  { href: "/glossary", label: "Glossary", hint: "Every term, in plain English" },
  { href: "/settings", label: "Settings", hint: "Choose what the price ticker shows" },
  { href: "/system", label: "System", hint: "Data downloads and background jobs" },
];

async function onboardingFinished(): Promise<boolean> {
  try {
    return (await loadOnboarding(getDb())).progress.finished;
  } catch {
    return false;
  }
}

export async function AppShell({ children }: { children: React.ReactNode }) {
  const [session, finished] = await Promise.all([auth(), onboardingFinished()]);
  const explore = finished
    ? [
        { href: "/start", label: "Start here", hint: "The getting-started guide and routine" },
        ...EXPLORE,
      ]
    : EXPLORE;
  return (
    <>
      <TickerStrip />
      <AppBar position="static" color="default" elevation={0}>
        <Toolbar sx={{ gap: 1 }}>
          <TextLink
            href="/"
            variant="h6"
            color="inherit"
            underline="none"
            sx={{ fontWeight: 700, mr: 2, whiteSpace: "nowrap" }}
          >
            Strategy Lab
          </TextLink>
          {!finished && <NavButton href="/start">Start here</NavButton>}
          <NavButton href="/today">Today</NavButton>
          <NavButton href="/pots">Play money</NavButton>
          <NavButton href="/holdings">What I own</NavButton>
          <NavButton href="/stocks">My stocks</NavButton>
          <NavButton href="/research">Research</NavButton>
          <NavButton href="/assistant">Ask AI</NavButton>
          <ExploreMenu items={explore} />
          <Box sx={{ flexGrow: 1 }} />
          <Box sx={{ display: { xs: "none", xl: "block" }, mr: 1 }}>
            <StockSearch size="small" width={240} placeholder="Look up a stock" />
          </Box>
          {session?.user && (
            <form
              action={async () => {
                "use server";
                await signOut({ redirectTo: "/sign-in" });
              }}
            >
              <Typography component="span" variant="body2" sx={{ mr: 2, color: "text.secondary" }}>
                {session.user.name ?? session.user.email}
              </Typography>
              <Button type="submit" size="small" variant="outlined">
                Sign out
              </Button>
            </form>
          )}
        </Toolbar>
      </AppBar>
      <Container maxWidth="lg" sx={{ py: 4 }}>
        {children}
      </Container>
    </>
  );
}

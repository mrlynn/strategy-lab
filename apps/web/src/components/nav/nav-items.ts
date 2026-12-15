/**
 * Every page in the sidebar, grouped the way you'd use them: the daily
 * routine first, then your own money, research, and the backtest lab.
 * `match` lists extra paths that should light up the same item.
 */
export type NavIcon =
  | "start"
  | "market"
  | "goal"
  | "overnight"
  | "today"
  | "news"
  | "pots"
  | "watchlist"
  | "desk"
  | "scanner"
  | "holdings"
  | "taxes"
  | "awards"
  | "stocks"
  | "research"
  | "check"
  | "compare"
  | "politicians"
  | "assistant"
  | "lab"
  | "ideas"
  | "grids"
  | "strategies"
  | "runs"
  | "glossary"
  | "settings"
  | "system";

export interface NavItem {
  href: string;
  label: string;
  icon: NavIcon;
  /** One line, shown as a tooltip: what the page is for. */
  hint: string;
  match?: string[];
}

export interface NavGroup {
  title: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    title: "Every day",
    items: [
      {
        href: "/market",
        label: "Market hub",
        icon: "market",
        hint: "What the market did, what it means for you, and what's coming up",
      },
      {
        href: "/goal",
        label: "My goal",
        icon: "goal",
        hint: "How long your money might take to reach a goal, and how the things you're researching would have done",
      },
      {
        href: "/overnight",
        label: "Overnight",
        icon: "overnight",
        hint: "What happened since the close: after-hours and pre-market moves, earnings, world markets",
      },
      {
        href: "/today",
        label: "Today",
        icon: "today",
        hint: "What the rules you follow say after the latest close",
      },
      {
        href: "/news",
        label: "News",
        icon: "news",
        hint: "News and filings for your stocks, read by your local AI",
      },
      {
        href: "/pots",
        label: "Play money",
        icon: "pots",
        hint: "Pretend-money pots that follow rules for you",
      },
      {
        href: "/watchlist",
        label: "Watchlist",
        icon: "watchlist",
        hint: "Your price alerts and chart notes",
        match: ["/alerts"],
      },
    ],
  },
  {
    title: "Day trading",
    items: [
      {
        href: "/market-watch",
        label: "Market Watch",
        icon: "market",
        hint: "Live market pulse, breadth, sectors, linked charts and local AI explanations",
      },
      {
        href: "/desk",
        label: "Trading desk",
        icon: "desk",
        hint: "Linked minute charts, position sizing and a daily loss limit",
      },
      {
        href: "/scanner",
        label: "Scanner",
        icon: "scanner",
        hint: "Stocks gapping, moving, making new highs or trading unusual volume right now",
      },
    ],
  },
  {
    title: "My money",
    items: [
      {
        href: "/holdings",
        label: "What I own",
        icon: "holdings",
        hint: "Your real holdings and what they're worth",
        match: ["/holdings/import"],
      },
      {
        href: "/holdings/awards",
        label: "Stock awards",
        icon: "awards",
        hint: "Shares your employer grants you over time (RSUs)",
      },
      {
        href: "/taxes",
        label: "Taxes",
        icon: "taxes",
        hint: "Tax on shares you sold and stock awards, wash-sale warnings, export for tax time",
        match: ["/taxes/import"],
      },
      {
        href: "/stocks",
        label: "My stocks",
        icon: "stocks",
        hint: "The tickers you care about, each with its own page",
      },
    ],
  },
  {
    title: "Research",
    items: [
      {
        href: "/research",
        label: "Look up & screen",
        icon: "research",
        hint: "Look up any stock, or filter the S&P 500",
      },
      {
        href: "/research/check",
        label: "Thinking of buying?",
        icon: "check",
        hint: "A plain check of a stock and an amount against history",
      },
      {
        href: "/compare",
        label: "Compare",
        icon: "compare",
        hint: "Any tickers side by side: growth, risk, how they move together",
      },
      {
        href: "/politicians",
        label: "Politicians' trades",
        icon: "politicians",
        hint: "What members of Congress report buying, and what copying them would have done",
      },
      {
        href: "/assistant",
        label: "Ask AI",
        icon: "assistant",
        hint: "A private assistant that explains stocks and tests hunches",
      },
    ],
  },
  {
    title: "Backtest lab",
    items: [
      { href: "/lab", label: "Lab", icon: "lab", hint: "Test rules against years of past prices" },
      {
        href: "/ideas",
        label: "Idea to test",
        icon: "ideas",
        hint: "Describe an idea in plain words: the AI writes the rules, tests them and checks for overfitting",
      },
      {
        href: "/grids",
        label: "Settings grid",
        icon: "grids",
        hint: "Try many versions of a strategy's numbers at once, plus a year-by-year walk-forward test",
      },
      {
        href: "/strategies",
        label: "Strategies",
        icon: "strategies",
        hint: "Ready-made examples and the rule editor",
      },
      { href: "/runs", label: "Past tests", icon: "runs", hint: "Every backtest you've run" },
    ],
  },
];

export const FOOTER_ITEMS: NavItem[] = [
  { href: "/glossary", label: "Glossary", icon: "glossary", hint: "Every term, in plain English" },
  {
    href: "/settings",
    label: "Settings",
    icon: "settings",
    hint: "Appearance, news, AI, defaults and more",
  },
  { href: "/system", label: "System", icon: "system", hint: "Data downloads and background jobs" },
];

export const START_ITEM: NavItem = {
  href: "/start",
  label: "Start here",
  icon: "start",
  hint: "The getting-started guide and daily routine",
};

/** Every item, so the active one can be the longest matching path. */
export function activeHref(pathname: string, items: NavItem[]): string | null {
  let best: string | null = null;
  let bestLen = -1;
  for (const item of items) {
    for (const p of [item.href, ...(item.match ?? [])]) {
      const hit = pathname === p || pathname.startsWith(p + "/");
      if (hit && p.length > bestLen) {
        best = item.href;
        bestLen = p.length;
      }
    }
  }
  return best;
}

/** The phone's tab bar, in order. */
export const PHONE_TABS = [
  { href: "/market", label: "Market" },
  { href: "/today", label: "Today" },
  { href: "/pots", label: "Pots" },
  { href: "/alerts", label: "Alerts" },
  { href: "/watchlist", label: "Watchlist" },
] as const;

/** Which phone tab lights up for a page, if any. */
export function phoneTab(pathname: string): (typeof PHONE_TABS)[number]["href"] | null {
  for (const t of PHONE_TABS)
    if (pathname === t.href || pathname.startsWith(`${t.href}/`)) return t.href;
  return null;
}

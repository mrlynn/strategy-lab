/**
 * "Find your path": the questions, and how the answers turn into a personal plan.
 * Pure data and functions, shared by the server page (titles) and the client quiz.
 */

export type Choice = { id: string; label: string; hint: string };
export type Question = {
  id: "who" | "tech" | "os" | "market" | "goal";
  title: string;
  help: string;
  choices: Choice[];
};

export const QUESTIONS: Question[] = [
  {
    id: "who",
    title: "Which sounds most like you?",
    help: "So the plan talks to you, not at you.",
    choices: [
      { id: "builder", label: "I build software", hint: "Developer, engineer, data person" },
      {
        id: "techie",
        label: "I'm good with tech, but I don't code",
        hint: "Comfortable with apps, settings and gadgets",
      },
      {
        id: "student",
        label: "I'm a student or early in my career",
        hint: "Curious, starting from scratch",
      },
      {
        id: "saver",
        label: "I save or invest for the long term",
        hint: "A 401(k), an IRA, some funds",
      },
    ],
  },
  {
    id: "tech",
    title: "How do you feel about installing software from a terminal?",
    help: "Strategy Lab runs on your own computer, so there's a one-time setup. We'll pick the right route for you.",
    choices: [
      { id: "t0", label: "I've never opened a terminal", hint: "That's fine: we'll start there" },
      {
        id: "t1",
        label: "I can copy and paste commands",
        hint: "If someone tells me what to type",
      },
      {
        id: "t2",
        label: "I install dev tools all the time",
        hint: "Homebrew, npm, Docker don't scare me",
      },
      { id: "t3", label: "I run databases and servers", hint: "Show me the internals" },
    ],
  },
  {
    id: "os",
    title: "Which computer will you use?",
    help: "Every step works on all three; a few details differ.",
    choices: [
      { id: "mac", label: "Mac", hint: "macOS" },
      { id: "windows", label: "Windows", hint: "Windows 10 or 11" },
      { id: "linux", label: "Linux", hint: "Ubuntu, Debian, Fedora…" },
    ],
  },
  {
    id: "market",
    title: "How much do you know about stocks and trading?",
    help: "Be honest: the lessons start wherever you are.",
    choices: [
      { id: "m0", label: "What's a stock, really?", hint: "Starting from zero" },
      {
        id: "m1",
        label: "I have retirement funds, but I don't pick stocks",
        hint: "I know the market goes up and down",
      },
      {
        id: "m2",
        label: "I buy individual stocks and follow the news",
        hint: "But I've never tested a strategy",
      },
      {
        id: "m3",
        label: "I know RSI, drawdowns and Sharpe ratios",
        hint: "I want honest testing tools",
      },
    ],
  },
  {
    id: "goal",
    title: "What would you like to do first?",
    help: "You can do all of it later. This picks where to start.",
    choices: [
      {
        id: "learn",
        label: "Understand how the market works",
        hint: "Learn the ideas and the words",
      },
      {
        id: "test",
        label: "Test a trading idea before risking money",
        hint: "Backtests and play money",
      },
      {
        id: "mine",
        label: "Keep an eye on stocks I own",
        hint: "Research, news, what my money is doing",
      },
      {
        id: "day",
        label: "Try day-trading tools, safely",
        hint: "Minute charts, scanner, loss limits",
      },
      {
        id: "congress",
        label: "See what politicians trade",
        hint: "STOCK Act reports and copy tests",
      },
    ],
  },
];

export type Answers = Partial<Record<Question["id"], string>>;

/** A link in the plan: "docs:slug" or "learn:slug". */
export type Ref = `${"docs" | "learn"}:${string}`;

export type Plan = {
  persona: string;
  intro: string;
  install: { refs: Ref[]; minutes: number; note: string; osNote: string };
  learn: Ref[];
  firstSteps: string[];
};

const LESSON_ORDER = [
  "what-is-a-stock",
  "index-funds",
  "trading-day",
  "returns",
  "risk",
  "reading-charts",
  "moving-averages",
  "momentum",
  "volatility-bands",
  "what-is-a-backtest",
  "costs",
  "overfitting",
  "reading-results",
  "sizing-and-stops",
  "paper-trading",
  "news-and-filings",
  "congress-trades",
  "day-trading",
];

const BY_MARKET: Record<string, string[]> = {
  m0: [
    "what-is-a-stock",
    "index-funds",
    "trading-day",
    "returns",
    "risk",
    "reading-charts",
    "moving-averages",
    "what-is-a-backtest",
    "paper-trading",
  ],
  m1: [
    "index-funds",
    "returns",
    "risk",
    "reading-charts",
    "moving-averages",
    "what-is-a-backtest",
    "costs",
    "overfitting",
    "paper-trading",
  ],
  m2: [
    "risk",
    "moving-averages",
    "momentum",
    "what-is-a-backtest",
    "costs",
    "overfitting",
    "reading-results",
    "sizing-and-stops",
  ],
  m3: [
    "what-is-a-backtest",
    "overfitting",
    "reading-results",
    "sizing-and-stops",
    "volatility-bands",
  ],
};

const BY_GOAL: Record<string, string[]> = {
  learn: ["trading-day", "reading-charts"],
  test: ["overfitting", "reading-results"],
  mine: ["risk", "news-and-filings"],
  day: ["volatility-bands", "sizing-and-stops", "day-trading"],
  congress: ["congress-trades"],
};

const INSTALL: Record<string, { refs: Ref[]; minutes: number; note: string }> = {
  t0: {
    refs: [
      "docs:terminal-basics",
      "docs:introduction",
      "docs:quick-start",
      "docs:setup-wizard",
      "docs:desktop-app",
    ],
    minutes: 45,
    note: "Start with the five-minute terminal guide. After that, the setup wizard does the work: it explains each step, opens every sign-up page for you, and asks before installing anything. At the end, build the desktop app and you'll never need the terminal for daily use.",
  },
  t1: {
    refs: [
      "docs:introduction",
      "docs:quick-start",
      "docs:setup-wizard",
      "docs:desktop-app",
      "docs:doctor",
    ],
    minutes: 30,
    note: "Three commands start the setup wizard, which installs what's missing and tests every key as you paste it. Most of the time goes on making a few free accounts.",
  },
  t2: {
    refs: ["docs:quick-start", "docs:doctor", "docs:data-feeds", "docs:ollama", "docs:desktop-app"],
    minutes: 20,
    note: "Clone, run `npm run setup`, start it. Then add the optional feeds and a local AI model, and check everything with `npm run doctor`.",
  },
  t3: {
    refs: [
      "docs:introduction",
      "docs:git-and-node",
      "docs:mongodb",
      "docs:sign-in",
      "docs:worker",
      "docs:configuration",
      "docs:worker-and-jobs",
      "docs:commands",
    ],
    minutes: 20,
    note: "Prefer to wire it yourself? The manual guides cover every piece: Node 22, MongoDB 8 (local, Docker or Atlas), Auth.js sign-in (password, Google or GitHub), the job-queue worker and every `.env.local` setting. `npm run doctor` checks your work.",
  },
};

const OS_NOTE: Record<string, string> = {
  mac: "On a Mac, the bootstrap script installs Apple's command line tools, Homebrew and Node.js for you, asking first. MongoDB installs with Homebrew.",
  windows:
    "On Windows, use the PowerShell bootstrap; it installs Node.js with winget. The first time you open the desktop app, SmartScreen may warn you: choose More info, then Run anyway.",
  linux:
    "On Linux, the bootstrap offers nvm for Node.js, and MongoDB in Docker is the quickest route. On Ubuntu 24.04 and later, the desktop app asks for your password once to set up its window sandbox.",
};

const WHO_INTRO: Record<string, string> = {
  builder:
    "You'll recognise the stack (Next.js, MongoDB, a Node worker), and every line of the code is yours to read.",
  techie:
    "No coding needed: you'll copy a few commands once, then use Strategy Lab like any other app.",
  student: "Everything here is free, and the lessons assume no background at all.",
  saver:
    "Strategy Lab never trades and never touches your accounts, so it's a safe place to understand what your money is doing.",
};

const FIRST_STEPS: Record<string, string[]> = {
  learn: [
    "Finish **Start here**: it adds the stocks you own and starts a $10,000 play-money pot.",
    "Read the **Market hub** each morning. *Learn one thing* explains the idea that matters most today.",
    "Hover any dotted word for its meaning, and keep **Glossary** in the sidebar handy.",
    'Ask AI something like "What does a drawdown mean for my stocks?"',
  ],
  test: [
    "Open **Strategies** and run one of the five ready-made examples.",
    "Read the verdict first, then compare the training period with the test period.",
    "Change one number, run it again, and see whether the test period still agrees.",
    "If something survives, start a play-money pot with it and check it weekly.",
  ],
  mine: [
    "Add your tickers on **My stocks**, or import your broker's portfolio file on **What I own**.",
    "Open each stock's page: the past year in plain numbers, then its **News** and filings.",
    "Before adding more of anything, try **Thinking of buying?**",
    "Follow the SPY trend filter on **Today** for one plain answer each evening.",
  ],
  day: [
    "Open the **Trading desk** and set a daily loss limit before anything else.",
    "Run the **Scanner** for gaps, new highs and unusual volume.",
    "Size a pretend trade from your stop with the sizing panel.",
    "Turn on live alerts, and log pretend trades under *Trades I made today*.",
  ],
  congress: [
    "Open **Politicians' trades**. The first download reads two years of reports and takes 20 to 40 minutes.",
    'Search a name or a ticker ("pelosi nvda" works).',
    "On a person's page, compare copying their reports with their own trade dates and with SPY.",
    "Start a play-money pot that copies someone from today, and check it monthly.",
  ],
};

function personaName(tech: string, market: string): string {
  const techy = tech === "t2" || tech === "t3";
  const marketWise = market === "m2" || market === "m3";
  if (techy && marketWise)
    return market === "m3" ? "The quant-curious builder" : "The hands-on investor who codes";
  if (techy) return "The engineer new to markets";
  if (marketWise) return "The investor new to the command line";
  return "The curious newcomer";
}

function personaLine(tech: string, market: string): string {
  const techy = tech === "t2" || tech === "t3";
  const marketWise = market === "m2" || market === "m3";
  if (techy && marketWise)
    return "You can move fast: skim the basics and go straight to testing ideas honestly.";
  if (techy)
    return "The install will be easy for you. The markets are the new part, so lean into the lessons; they're written for exactly you.";
  if (marketWise)
    return "You know the markets; the setup is the new part. Take the guided route and the wizard will hold your hand.";
  return "New to the terminal and new to markets is a perfectly good place to start. Go one step at a time.";
}

export function makePlan(a: Required<Answers>): Plan {
  const lessons = new Set([...(BY_MARKET[a.market] ?? BY_MARKET.m0), ...(BY_GOAL[a.goal] ?? [])]);
  const learn = LESSON_ORDER.filter((s) => lessons.has(s)).map((s) => `learn:${s}` as Ref);
  if (a.market === "m3") learn.push("docs:honest-backtests");
  const inst = INSTALL[a.tech] ?? INSTALL.t1;
  return {
    persona: personaName(a.tech, a.market),
    intro: `${personaLine(a.tech, a.market)} ${WHO_INTRO[a.who] ?? ""}`.trim(),
    install: { ...inst, osNote: OS_NOTE[a.os] ?? "" },
    learn,
    firstSteps: FIRST_STEPS[a.goal] ?? FIRST_STEPS.learn,
  };
}

export function isComplete(a: Answers): a is Required<Answers> {
  return QUESTIONS.every((q) => a[q.id] && q.choices.some((c) => c.id === a[q.id]));
}

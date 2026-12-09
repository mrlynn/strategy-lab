/**
 * The market hub: what the market did, what it means for you, and what's worth
 * a look. Everything here is pure (no database, no network) so it can be tested
 * and used by the web app, the worker and the AI lookups alike.
 *
 * Data is free: index levels, Treasury yields, the fear gauge, oil and the
 * dollar come from FRED (the St. Louis Fed's free data site, no key needed);
 * funds come from the daily bars the lab already downloads from Alpaca;
 * Bitcoin from Alpaca's free crypto bars. Where FRED is a day behind, or has
 * no series at all (gold, small caps), a fund that tracks the same thing
 * stands in, and the hub says so.
 */

export interface SeriesPoint {
  /** Trading day, YYYY-MM-DD. */
  date: string;
  value: number;
}

/** FRED series the hub downloads (https://fred.stlouisfed.org/series/<id>). */
export const FRED_SERIES = {
  SP500: "S&P 500 index",
  NASDAQCOM: "Nasdaq Composite index",
  DJIA: "Dow Jones Industrial Average",
  DGS10: "10-year Treasury yield",
  DGS2: "2-year Treasury yield",
  VIXCLS: "VIX (Cboe volatility index)",
  DCOILWTICO: "WTI crude oil price",
  DTWEXBGS: "Broad US dollar index",
} as const;
export type FredId = keyof typeof FRED_SERIES;

/** Crypto pairs from Alpaca's free crypto data. */
export const CRYPTO_PAIRS = ["BTC/USD"] as const;

export type PulseKey =
  | "sp500"
  | "nasdaq"
  | "dow"
  | "smallCaps"
  | "tenYear"
  | "vix"
  | "oil"
  | "gold"
  | "dollar"
  | "bitcoin";

export type PulseUnit = "index" | "yield" | "usd" | "level";

export interface PulseDef {
  key: PulseKey;
  label: string;
  /** One plain sentence: what this is and why anyone watches it. */
  what: string;
  /** Glossary entry with the longer story. */
  glossary: string;
  fred?: FredId;
  /** A fund that tracks the same thing, used when FRED is behind or missing. */
  fund?: string;
  /** What the fund is, for the "stand-in" note. */
  fundNote?: string;
  crypto?: (typeof CRYPTO_PAIRS)[number];
  unit: PulseUnit;
}

export const PULSE: PulseDef[] = [
  {
    key: "sp500",
    label: "S&P 500",
    what: "The 500 biggest US companies. When people say “the market”, they mean this.",
    glossary: "sp500",
    fred: "SP500",
    fund: "SPY",
    fundNote: "SPY, a fund that holds the S&P 500",
    unit: "index",
  },
  {
    key: "nasdaq",
    label: "Nasdaq",
    what: "Tech-heavy: Apple, Microsoft, Nvidia and friends weigh a lot here.",
    glossary: "nasdaq",
    fred: "NASDAQCOM",
    fund: "QQQ",
    fundNote: "QQQ, a fund holding the 100 biggest Nasdaq companies",
    unit: "index",
  },
  {
    key: "dow",
    label: "Dow",
    what: "30 famous big companies. The oldest market yardstick.",
    glossary: "dow",
    fred: "DJIA",
    fund: "DIA",
    fundNote: "DIA, a fund that holds the Dow's 30 companies",
    unit: "index",
  },
  {
    key: "smallCaps",
    label: "Small companies",
    what: "2,000 smaller US companies. They feel the economy and interest rates first.",
    glossary: "smallCaps",
    fund: "IWM",
    fundNote:
      "IWM, a fund that holds the Russell 2000 small companies (the index itself isn't free)",
    unit: "usd",
  },
  {
    key: "tenYear",
    label: "10-year yield",
    what: "The interest the US government pays to borrow for 10 years. It steers mortgage rates and stock prices.",
    glossary: "tenYearYield",
    fred: "DGS10",
    fund: "IEF",
    fundNote: "IEF, a fund of 7–10 year Treasury bonds (its price falls when yields rise)",
    unit: "yield",
  },
  {
    key: "vix",
    label: "Fear gauge (VIX)",
    what: "How big a swing traders expect in the S&P 500 over the next month. Higher means more nervous.",
    glossary: "vix",
    fred: "VIXCLS",
    unit: "level",
  },
  {
    key: "oil",
    label: "Oil",
    what: "US crude oil, dollars a barrel. Feeds into gas prices, airlines and inflation.",
    glossary: "oil",
    fred: "DCOILWTICO",
    fund: "USO",
    fundNote: "USO, a fund that follows oil prices",
    unit: "usd",
  },
  {
    key: "gold",
    label: "Gold",
    what: "The classic “safe place” people run to when they're worried.",
    glossary: "gold",
    fund: "GLD",
    fundNote: "GLD, a fund that holds gold bars (gold's own price isn't on a free source)",
    unit: "usd",
  },
  {
    key: "dollar",
    label: "US dollar",
    what: "The dollar against other currencies. A strong dollar hurts big US exporters.",
    glossary: "dollarIndex",
    fred: "DTWEXBGS",
    fund: "UUP",
    fundNote: "UUP, a fund that rises when the dollar strengthens",
    unit: "index",
  },
  {
    key: "bitcoin",
    label: "Bitcoin",
    what: "The biggest cryptocurrency. Trades every day, so it often moves first on big news.",
    glossary: "bitcoin",
    crypto: "BTC/USD",
    unit: "usd",
  },
];

/** The 11 sector funds (SPDR), with names a beginner recognises. */
export const SECTORS: { symbol: string; name: string; examples: string }[] = [
  { symbol: "XLK", name: "Technology", examples: "Apple, Microsoft, Nvidia" },
  { symbol: "XLC", name: "Communication", examples: "Google, Meta, Netflix" },
  { symbol: "XLY", name: "Consumer discretionary", examples: "Amazon, Tesla, Home Depot" },
  { symbol: "XLF", name: "Financials", examples: "JPMorgan, Berkshire, Visa" },
  { symbol: "XLV", name: "Health care", examples: "Eli Lilly, UnitedHealth, J&J" },
  { symbol: "XLI", name: "Industrials", examples: "GE, Caterpillar, Boeing" },
  { symbol: "XLE", name: "Energy", examples: "Exxon, Chevron" },
  { symbol: "XLP", name: "Consumer staples", examples: "Walmart, Costco, P&G" },
  { symbol: "XLU", name: "Utilities", examples: "power and water companies" },
  { symbol: "XLB", name: "Materials", examples: "chemicals, mining, paper" },
  { symbol: "XLRE", name: "Real estate", examples: "landlords, cell towers, warehouses" },
];

/** Every fund the hub needs daily bars for (on top of the usual list). */
export const MARKET_HUB_FUNDS: string[] = [
  ...new Set([
    ...PULSE.map((p) => p.fund).filter((s): s is string => Boolean(s)),
    ...SECTORS.map((s) => s.symbol),
  ]),
];

// ---------- Tiles ----------

export interface PulseTile {
  key: PulseKey;
  label: string;
  what: string;
  glossary: string;
  unit: PulseUnit;
  /** The latest value (index points, %, $), null while there's no data yet. */
  value: number | null;
  /** Latest day's change as a fraction (0.012 = +1.2%). For yields: null (see changePts). */
  change: number | null;
  /** Yields only: change in percentage points (4.12% → 4.18% = +0.06). */
  changePts: number | null;
  /** About one month's change, same units as `change`/`changePts`. */
  monthChange: number | null;
  asOf: string | null;
  /** The last ~month of values, oldest first, for a tiny chart. */
  spark: number[];
  /** Where the number came from, in words. */
  source: string;
  /** True when a stand-in fund is shown instead of the real thing. */
  standIn: boolean;
  /** VIX only: calm / normal / nervous / fearful. */
  mood?: VixMood;
}

export type VixMood = "calm" | "normal" | "nervous" | "fearful";

export const VIX_MOOD: Record<VixMood, { label: string; text: string }> = {
  calm: { label: "Calm", text: "Traders expect a quiet month." },
  normal: { label: "Normal", text: "About the usual amount of worry." },
  nervous: { label: "Nervous", text: "Traders are paying up for protection against a drop." },
  fearful: { label: "Fearful", text: "Real fear: expect big daily swings." },
};

export function vixMood(v: number): VixMood {
  if (v < 15) return "calm";
  if (v < 20) return "normal";
  if (v < 30) return "nervous";
  return "fearful";
}

/** About one trading month. */
const MONTH = 21;

function cleanPoints(points: readonly SeriesPoint[] | null | undefined): SeriesPoint[] {
  return (points ?? [])
    .filter((p) => Number.isFinite(p.value))
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * One pulse tile. `fred` and `fund` are whatever's stored for the tile's
 * series; FRED wins unless the fund has a newer day (FRED publishes the
 * morning after), in which case the fund stands in so the hub is never a day
 * stale.
 */
export function buildTile(
  def: PulseDef,
  data: { fred?: readonly SeriesPoint[] | null; fund?: readonly SeriesPoint[] | null },
): PulseTile {
  const fred = cleanPoints(data.fred);
  const fund = cleanPoints(data.fund);
  const fredLast = fred.at(-1)?.date ?? "";
  const fundLast = fund.at(-1)?.date ?? "";
  const useFund = fund.length >= 2 && (fred.length < 2 || fundLast > fredLast);
  const pts = useFund ? fund : fred;
  const base: PulseTile = {
    key: def.key,
    label: def.label,
    what: def.what,
    glossary: def.glossary,
    unit: useFund ? "usd" : def.unit,
    value: null,
    change: null,
    changePts: null,
    monthChange: null,
    asOf: null,
    spark: [],
    source: "",
    standIn: useFund,
  };
  if (def.crypto) base.source = `${def.crypto} from Alpaca's free crypto prices`;
  else if (useFund) base.source = `Shown with ${def.fundNote ?? def.fund}`;
  else if (def.fred) base.source = `${FRED_SERIES[def.fred]} from FRED (St. Louis Fed)`;
  if (useFund && def.fred)
    base.source += fred.length
      ? `, because the official number for ${fundLast} isn't out yet`
      : ", because the official number isn't downloaded yet";
  if (pts.length < 2) return base;

  const last = pts.at(-1)!;
  const prev = pts.at(-2)!;
  const monthAgo = pts[Math.max(0, pts.length - 1 - MONTH)]!;
  const yieldPts = !useFund && def.unit === "yield";
  return {
    ...base,
    value: last.value,
    change: yieldPts ? null : prev.value ? last.value / prev.value - 1 : null,
    changePts: yieldPts ? round(last.value - prev.value, 3) : null,
    monthChange: yieldPts
      ? round(last.value - monthAgo.value, 3)
      : monthAgo.value
        ? last.value / monthAgo.value - 1
        : null,
    asOf: last.date,
    spark: pts.slice(-MONTH - 1).map((p) => p.value),
    ...(def.key === "vix" ? { mood: vixMood(last.value) } : {}),
  };
}

const round = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;

/** "up" / "down" / "flat" for colouring; a yield rising is shown neutral-blue elsewhere. */
export function tileDirection(t: PulseTile): "up" | "down" | "flat" {
  const c = t.changePts ?? t.change;
  if (c == null) return "flat";
  const eps = t.changePts != null ? 0.005 : 0.0005;
  return c > eps ? "up" : c < -eps ? "down" : "flat";
}

// ---------- Sectors ----------

export interface SectorTile {
  symbol: string;
  name: string;
  examples: string;
  day: number | null;
  month: number | null;
  asOf: string | null;
}

/** Best and worst sectors for a period, for the "where money went" line. */
export function sectorSpread(
  sectors: readonly SectorTile[],
  period: "day" | "month",
): { best: SectorTile; worst: SectorTile; spread: number } | null {
  const have = sectors.filter((s) => s[period] != null);
  if (have.length < 2) return null;
  const sorted = [...have].sort((a, b) => b[period]! - a[period]!);
  const best = sorted[0]!;
  const worst = sorted.at(-1)!;
  return { best, worst, spread: best[period]! - worst[period]! };
}

/**
 * How strongly to colour a heatmap cell, 0..1. Day moves saturate at 2%,
 * month moves at 8%, so an ordinary day isn't a wall of bright colour.
 */
export function heatStrength(change: number | null, period: "day" | "month"): number {
  if (change == null) return 0;
  const cap = period === "day" ? 0.02 : 0.08;
  return Math.min(1, Math.abs(change) / cap);
}

/** "Defensive" sectors lead when investors are cautious; "growth" ones when they're keen. */
const DEFENSIVE = new Set(["XLP", "XLU", "XLV", "XLRE"]);
const GROWTH = new Set(["XLK", "XLC", "XLY"]);

/** One plain sentence about where money went today, or null on a flat day. */
export function sectorStory(sectors: readonly SectorTile[]): string | null {
  const s = sectorSpread(sectors, "day");
  if (!s) return null;
  const up = sectors.filter((x) => (x.day ?? 0) > 0).length;
  const total = sectors.filter((x) => x.day != null).length;
  const breadth =
    up === total
      ? "Every sector rose"
      : up === 0
        ? "Every sector fell"
        : `${up} of ${total} sectors rose`;
  let mood = "";
  if (DEFENSIVE.has(s.best.symbol) && GROWTH.has(s.worst.symbol))
    mood =
      " Safer, slower-growing businesses led and growth names lagged, which usually means investors were cautious.";
  else if (GROWTH.has(s.best.symbol) && DEFENSIVE.has(s.worst.symbol))
    mood =
      " Growth names led and the safer, steadier ones lagged, which usually means investors were feeling confident.";
  return `${breadth}. ${s.best.name} did best (${pctText(s.best.day!)}) and ${s.worst.name} did worst (${pctText(s.worst.day!)}).${mood}`;
}

const pctText = (x: number) => `${x > 0 ? "+" : ""}${(x * 100).toFixed(1)}%`;

// ---------- Calendar ----------

export type EconKind = "fed" | "cpi" | "jobs";

export interface EconEvent {
  date: string;
  /** New York time. */
  time: string;
  kind: EconKind;
  title: string;
}

export const ECON_KIND: Record<EconKind, { label: string; why: string; glossary: string }> = {
  fed: {
    label: "Fed decision",
    why: "The Federal Reserve decides whether to raise, cut or hold interest rates. Markets often swing in the hour after 2:00 PM.",
    glossary: "fomc",
  },
  cpi: {
    label: "Inflation report (CPI)",
    why: "How fast prices are rising. Hotter than expected usually means rates stay higher for longer, which stocks dislike.",
    glossary: "cpi",
  },
  jobs: {
    label: "Jobs report",
    why: "How many jobs the US added last month and the unemployment rate. A big surprise either way moves stocks and bonds.",
    glossary: "jobsReport",
  },
};

/**
 * Official dates, copied from federalreserve.gov/monetarypolicy/fomccalendars.htm
 * and bls.gov/schedule (CPI and Employment Situation), checked 2026-12-09.
 * They run to the end of 2027; the hub says so once they run out.
 */
export const ECON_CALENDAR_CHECKED = "2026-12-09";
export const ECON_CALENDAR: EconEvent[] = [
  ...[
    "2026-12-09",
    "2027-01-27",
    "2027-03-17",
    "2027-04-28",
    "2027-06-09",
    "2027-07-28",
    "2027-09-15",
    "2027-10-27",
    "2027-11-17",
  ].map((date) => ({
    date,
    time: "2:00 PM",
    kind: "fed" as const,
    title: "Fed interest-rate decision",
  })),
  ...[
    ["2026-12-10", "November"],
    ["2027-01-13", "December"],
    ["2027-02-11", "January"],
    ["2027-03-10", "February"],
    ["2027-04-13", "March"],
    ["2027-05-12", "April"],
    ["2027-06-10", "May"],
    ["2027-07-14", "June"],
    ["2027-08-11", "July"],
    ["2027-09-14", "August"],
    ["2027-10-14", "September"],
    ["2027-11-10", "October"],
    ["2027-12-10", "November"],
  ].map(([date, month]) => ({
    date: date!,
    time: "8:30 AM",
    kind: "cpi" as const,
    title: `Inflation (CPI) for ${month}`,
  })),
  ...[
    ["2026-12-04", "November"],
    ["2027-01-08", "December"],
    ["2027-02-05", "January"],
    ["2027-03-05", "February"],
    ["2027-04-02", "March"],
    ["2027-05-07", "April"],
    ["2027-06-04", "May"],
    ["2027-07-02", "June"],
    ["2027-08-06", "July"],
    ["2027-09-03", "August"],
    ["2027-10-08", "September"],
    ["2027-11-05", "October"],
    ["2027-12-03", "November"],
  ].map(([date, month]) => ({
    date: date!,
    time: "8:30 AM",
    kind: "jobs" as const,
    title: `Jobs report for ${month}`,
  })),
].sort((a, b) => a.date.localeCompare(b.date));

export interface EarningsEvent {
  symbol: string;
  date: string;
  /** "bmo" before the open, "amc" after the close, "dmh" during the day, "" unknown. */
  hour: string;
  epsEstimate?: number | null;
  quarter?: number;
  year?: number;
}

export const EARNINGS_HOUR: Record<string, string> = {
  bmo: "before the open",
  amc: "after the close",
  dmh: "during the day",
};

export type CalendarItem =
  | ({ type: "econ" } & EconEvent)
  | ({ type: "earnings"; time: string; why: string } & EarningsEvent);

/** Upcoming economic dates and earnings from `today` for `days` calendar days, soonest first. */
export function upcomingCalendar(
  today: string,
  earnings: readonly EarningsEvent[],
  days = 14,
  econ: readonly EconEvent[] = ECON_CALENDAR,
): { items: CalendarItem[]; econRunsOut: boolean } {
  const end = addDays(today, days);
  const items: CalendarItem[] = [
    ...econ
      .filter((e) => e.date >= today && e.date <= end)
      .map((e) => ({ type: "econ" as const, ...e })),
    ...earnings
      .filter((e) => e.date >= today && e.date <= end)
      .map((e) => ({
        type: "earnings" as const,
        ...e,
        time: EARNINGS_HOUR[e.hour] ?? "",
        why: `${e.symbol} reports its quarterly results. Stocks often jump or drop 5% or more the next day.`,
      })),
  ];
  items.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      timeOrder(a.time) - timeOrder(b.time) ||
      (a.type === "econ" ? a.title : a.symbol).localeCompare(
        b.type === "econ" ? b.title : b.symbol,
      ),
  );
  const lastEcon = econ.at(-1)?.date ?? "";
  return { items, econRunsOut: lastEcon < end };
}

function timeOrder(t: string): number {
  if (t === "before the open" || t.endsWith("AM")) return 0;
  if (t === "during the day" || t.startsWith("2:")) return 1;
  if (t === "after the close") return 2;
  return 3;
}

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// ---------- Movers ----------

export interface Mover {
  symbol: string;
  dayChange: number;
  close: number;
  date: string;
  /** Why it's on your list: own it, award, My stocks, watchlist. */
  tags: string[];
  /** Dollar change on what you own, when you own it. */
  dayGain?: number | null;
}

/** Biggest gainers and losers, largest moves first, at most `n` each. */
export function splitMovers(movers: readonly Mover[], n = 4): { up: Mover[]; down: Mover[] } {
  const up = movers
    .filter((m) => m.dayChange > 0)
    .sort((a, b) => b.dayChange - a.dayChange)
    .slice(0, n);
  const down = movers
    .filter((m) => m.dayChange < 0)
    .sort((a, b) => a.dayChange - b.dayChange)
    .slice(0, n);
  return { up, down };
}

// ---------- Learn one thing ----------

export interface Lesson {
  /** Glossary key for "read more". */
  glossary: string;
  question: string;
  answer: string;
  /** Tied to today's numbers, when there's something to tie it to. */
  today?: string;
}

const LESSONS: Record<string, Omit<Lesson, "today">> = {
  tenYearYield: {
    glossary: "tenYearYield",
    question: "What's the 10-year yield, and why does it matter to stocks?",
    answer:
      "It's the interest rate the US government pays to borrow for 10 years, set by buyers and sellers of Treasury bonds every day. Mortgages and company loans are priced off it. When it rises, borrowing gets dearer and safe bonds start to look attractive next to stocks, so stock prices, especially fast-growing tech, often slip.",
  },
  vix: {
    glossary: "vix",
    question: "What is the “fear gauge” (VIX)?",
    answer:
      "The VIX is worked out from the prices of insurance-like contracts on the S&P 500. It's the swing traders expect over the next month, as a yearly percentage. Around 12–15 is calm; above 30 is real fear. It usually jumps when stocks fall, which is why it's called the fear gauge.",
  },
  oil: {
    glossary: "oil",
    question: "Why do stocks care about the price of oil?",
    answer:
      "Oil is a cost for almost everything that moves: trucks, planes, factories. A big rise helps energy companies but squeezes airlines and shoppers, and pushes inflation up. A big fall often means traders expect the economy to slow.",
  },
  gold: {
    glossary: "gold",
    question: "Why do people buy gold when they're worried?",
    answer:
      "Gold doesn't depend on any company or government paying its bills, so people treat it as a safe store of value. It tends to rise when fear is high, when the dollar weakens, or when interest rates fall (because holding gold pays no interest, it looks better when bonds pay less).",
  },
  dollarIndex: {
    glossary: "dollarIndex",
    question: "What does a stronger dollar do to US stocks?",
    answer:
      "Big US companies sell a lot abroad. When the dollar strengthens, the euros and yen they earn are worth fewer dollars, so their profits look smaller. A weaker dollar does the opposite, and usually helps gold and oil prices too.",
  },
  bitcoin: {
    glossary: "bitcoin",
    question: "Why watch Bitcoin if you don't own any?",
    answer:
      "Bitcoin trades all weekend and late at night, so it's often the first thing to react to big news. It also tends to move with the most speculative corners of the stock market: when it's soaring, investors are feeling bold; when it's sinking, they're pulling back from risk.",
  },
  sector: {
    glossary: "sector",
    question: "What does it mean when one sector leads and another lags?",
    answer:
      "Money moves between kinds of businesses. When investors feel confident they buy growth (tech, shopping, communication). When they're nervous they move to steady businesses people need anyway: utilities, groceries, health care. Watching which sectors lead tells you the market's mood better than the headline number.",
  },
  fomc: {
    glossary: "fomc",
    question: "What happens at a Fed meeting?",
    answer:
      "Eight times a year the Federal Reserve's committee decides the interest rate banks charge each other overnight, which ripples into every loan in the country. The decision comes out at 2:00 PM New York time and the Fed chair explains it at 2:30. Markets usually care less about the decision itself (it's often expected) than about hints of what comes next.",
  },
  cpi: {
    glossary: "cpi",
    question: "What is the CPI inflation report?",
    answer:
      "Each month the government prices a basket of everyday things (rent, food, gas, haircuts) and reports how much more they cost than a year ago. The Fed wants about 2%. A hotter number than expected usually means rates stay high, which tends to push stocks down and yields up.",
  },
  jobsReport: {
    glossary: "jobsReport",
    question: "Why does the monthly jobs report move markets?",
    answer:
      "On the first Friday of most months the government says how many jobs were added and what the unemployment rate is. Too weak and people worry about a recession; too strong and they worry the Fed will keep rates high. Markets want “just right”.",
  },
  smallCaps: {
    glossary: "smallCaps",
    question: "Why do small companies move differently from big ones?",
    answer:
      "Smaller companies borrow more, sell mostly inside the US and have less cash to ride out a slump. So they tend to do better when rates are falling and the economy is picking up, and worse when money is tight.",
  },
  sp500: {
    glossary: "sp500",
    question: "What does “the market was up 1%” actually mean?",
    answer:
      "It almost always means the S&P 500, a list of about 500 of the biggest US companies weighted by size, so Apple or Nvidia count far more than a small company in the list. A 1% day is fairly normal; the index moves less than 1% on most days and more than 2% only a handful of times a year.",
  },
  earnings: {
    glossary: "earnings",
    question: "What is an earnings report?",
    answer:
      "Four times a year each company reports how much it sold and earned, and often what it expects next. The stock moves on the surprise, not the number: a company can earn a record profit and still drop if investors hoped for more.",
  },
};

/** Fixed order for quiet days, so a new idea comes up each day. */
const ROTATION = [
  "sp500",
  "tenYearYield",
  "vix",
  "sector",
  "dollarIndex",
  "oil",
  "gold",
  "smallCaps",
  "bitcoin",
  "fomc",
  "cpi",
  "jobsReport",
  "earnings",
];

export function lessonKeys(): string[] {
  return Object.keys(LESSONS);
}

/**
 * Today's "learn one thing": whatever on the page moved the most for its kind,
 * explained with today's numbers. On a quiet day, the next idea in a rotation.
 */
export function pickLesson(input: {
  today: string;
  tiles: readonly PulseTile[];
  sectors: readonly SectorTile[];
  calendar: readonly CalendarItem[];
}): Lesson {
  const tile = (k: PulseKey) => input.tiles.find((t) => t.key === k);
  const pctOf = (k: PulseKey) => tile(k)?.change ?? null;
  const ten = tile("tenYear");
  const vix = tile("vix");
  const sectors = sectorSpread(input.sectors, "day");
  const soon = input.calendar.find(
    (c) => c.type === "econ" && c.date <= addDays(input.today, 1),
  ) as ({ type: "econ" } & EconEvent) | undefined;

  const candidates: { key: string; score: number; today: string }[] = [];
  if (soon)
    candidates.push({
      key: ECON_KIND[soon.kind].glossary,
      score: 3,
      today: `${soon.title}: ${soon.date === input.today ? "today" : "tomorrow"} at ${soon.time} New York time.`,
    });
  if (ten?.changePts != null && ten.value != null)
    candidates.push({
      key: "tenYearYield",
      score: Math.abs(ten.changePts) / 0.06,
      today: `It ${ten.changePts >= 0 ? "rose" : "fell"} ${Math.abs(ten.changePts).toFixed(2)} percentage points to ${ten.value.toFixed(2)}% on ${ten.asOf}.`,
    });
  if (vix?.value != null)
    candidates.push({
      key: "vix",
      score: Math.max((vix.value - 17) / 6, vix.change != null ? Math.abs(vix.change) / 0.1 : 0),
      today: `It closed at ${vix.value.toFixed(1)} (${VIX_MOOD[vix.mood ?? vixMood(vix.value)].label.toLowerCase()})${vix.change != null ? `, ${vix.change >= 0 ? "up" : "down"} ${Math.abs(vix.change * 100).toFixed(0)}% on the day` : ""}.`,
    });
  const moveLesson = (k: PulseKey, key: string, scale: number, name: string) => {
    const c = pctOf(k);
    if (c != null)
      candidates.push({
        key,
        score: Math.abs(c) / scale,
        today: `${name} ${c >= 0 ? "rose" : "fell"} ${Math.abs(c * 100).toFixed(1)}% on the latest day.`,
      });
  };
  moveLesson("oil", "oil", 0.03, "Oil");
  moveLesson("gold", "gold", 0.015, "Gold");
  moveLesson("dollar", "dollarIndex", 0.006, "The dollar");
  moveLesson("bitcoin", "bitcoin", 0.05, "Bitcoin");
  moveLesson("sp500", "sp500", 0.015, "The S&P 500");
  if (sectors)
    candidates.push({
      key: "sector",
      score: sectors.spread / 0.025,
      today: `${sectors.best.name} ${pctText(sectors.best.day!)} vs ${sectors.worst.name} ${pctText(sectors.worst.day!)} on the latest day.`,
    });

  const best = candidates.sort((a, b) => b.score - a.score)[0];
  if (best && best.score >= 1 && LESSONS[best.key])
    return { ...LESSONS[best.key]!, today: best.today };
  const n = Math.floor(Date.parse(`${input.today}T00:00:00Z`) / 86_400_000);
  const key = ROTATION[n % ROTATION.length]!;
  const tie = candidates.find((c) => c.key === key);
  return { ...LESSONS[key]!, ...(tie ? { today: tie.today } : {}) };
}

// ---------- FRED CSV ----------

/**
 * Parses FRED's CSV download (fredgraph.csv). The header is
 * "observation_date,<ID>" (older files say "DATE"); missing days are "." or empty.
 */
export function parseFredCsv(csv: string): SeriesPoint[] {
  const lines = csv.trim().split(/\r?\n/);
  const out: SeriesPoint[] = [];
  if (!lines[0] || !/date/i.test(lines[0])) return out;
  for (const line of lines.slice(1)) {
    const [date, raw] = line.split(",");
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const v = Number(raw);
    if (raw == null || raw.trim() === "" || raw.trim() === "." || !Number.isFinite(v)) continue;
    out.push({ date, value: v });
  }
  return out;
}

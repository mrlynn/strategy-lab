/**
 * Everything on the Settings page that lives in the database (app_state,
 * _id "settings"). Light/dark mode is the exception: it belongs to the browser,
 * so each device keeps its own. Secrets (API keys) never come here: they stay
 * in .env.local, and the app only ever says whether each one is set.
 *
 * Every value has a default, so a missing or half-saved document still works,
 * and cleanSettings() turns anything that came from a form into a valid one.
 */
import {
  DEFAULT_NOTIFY,
  DEFAULT_PHONE,
  cleanNotify,
  cleanPhone,
  type NotifySettings,
  type PhoneSettings,
} from "./notify";
import type { StrategySpec } from "./strategy-spec";

// ---------- Appearance ----------

export type AccentColor = "blue" | "purple" | "pink" | "red" | "orange" | "green" | "graphite";
export type TextSize = "standard" | "large" | "larger";

/** Apple's system accent colors, for light and dark mode. */
export const ACCENT_COLORS: Record<
  AccentColor,
  {
    label: string;
    light: string;
    dark: string;
    lightHover: string;
    darkHover: string;
    /** Text on a filled button in dark mode, when white wouldn't be readable. */
    darkText?: string;
  }
> = {
  blue: {
    label: "Blue",
    light: "#0071E3",
    dark: "#0A84FF",
    lightHover: "#0058B0",
    darkHover: "#0071E3",
  },
  purple: {
    label: "Purple",
    light: "#8944AB",
    dark: "#BF5AF2",
    lightHover: "#6E3689",
    darkHover: "#A54FD1",
  },
  pink: {
    label: "Pink",
    light: "#D30F45",
    dark: "#FF375F",
    lightHover: "#A80C37",
    darkHover: "#E02F53",
  },
  red: {
    label: "Red",
    light: "#D70015",
    dark: "#FF453A",
    lightHover: "#A50011",
    darkHover: "#E03C32",
  },
  orange: {
    label: "Orange",
    light: "#C93400",
    dark: "#FF9F0A",
    lightHover: "#A02A00",
    darkHover: "#E08C09",
    darkText: "#1C1C1E",
  },
  green: {
    label: "Green",
    light: "#248A3D",
    dark: "#30D158",
    lightHover: "#1B6B2F",
    darkHover: "#28B34B",
    darkText: "#1C1C1E",
  },
  graphite: {
    label: "Graphite",
    light: "#5E5E63",
    dark: "#98989D",
    lightHover: "#48484C",
    darkHover: "#AEAEB2",
    darkText: "#1C1C1E",
  },
};

/** Root font size: every size in the app is relative to it. */
export const TEXT_SIZES: Record<TextSize, { label: string; percent: number }> = {
  standard: { label: "Standard", percent: 100 },
  large: { label: "Large", percent: 109.375 },
  larger: { label: "Larger", percent: 118.75 },
};

// ---------- The whole document ----------

export interface AppearanceSettings {
  accent: AccentColor;
  textSize: TextSize;
  /** Show the "What this page means" notes at the top of pages. */
  pageNotes: boolean;
  /** Opt in to a daily learning popup on this device's first app visit. */
  dailyTips: boolean;
}

export interface NewsSettings {
  /** Check news after each nightly price download. */
  nightly: boolean;
  sources: { alpaca: boolean; sec: boolean; finnhub: boolean };
  /** Have the local AI read each item and write a roll-up. */
  aiReading: boolean;
  /** Which stocks get news every night. */
  include: {
    myStocks: boolean;
    holdings: boolean;
    awards: boolean;
    alerts: boolean;
    ticker: boolean;
    politicians: boolean;
  };
}

export type AnswerLength = "short" | "normal" | "detailed";

export interface AiSettings {
  /** An installed Ollama model, or null for "pick the best one". */
  model: string | null;
  /** Let a thinking model reason before answering (better, slower). */
  think: boolean;
  answerLength: AnswerLength;
  /**
   * While the main model works, let a small fast model look things up and
   * write a quick first take (only when a smaller model is installed).
   */
  quickTake: boolean;
  /** The small model for the quick take, or null for "pick one". */
  quickModel: string | null;
  /** Write a short morning briefing on the Today page (once per trading day). */
  briefing: boolean;
  /** Optional paid cloud model for Ask AI and the briefing. Off unless turned on. */
  cloud: CloudSettings;
}

export type CloudProvider = "off" | "haiku" | "sonnet";

export interface CloudSettings {
  provider: CloudProvider;
  /** Most it may spend in a calendar month, in US dollars; then it goes back to the Mac. */
  monthlyCap: number;
  /** Replace dollar amounts and share counts of what you own with "(hidden)" before sending. */
  hideAmounts: boolean;
}

/** The paid models Ask AI can use, with list prices per million tokens. */
export const CLOUD_MODELS: Record<
  Exclude<CloudProvider, "off">,
  {
    id: string;
    label: string;
    inputPerM: number;
    outputPerM: number;
    perQuestion: string;
    hint: string;
  }
> = {
  haiku: {
    id: "claude-haiku-5-5",
    label: "Claude Haiku 5.5",
    inputPerM: 0.1,
    outputPerM: 0.5,
    perQuestion: "less than 1¢ a question",
    hint: "Fast and cheap; a clear step up from most models that fit on a Mac",
  },
  sonnet: {
    id: "claude-sonnet-5-5",
    label: "Claude Sonnet 5.5",
    inputPerM: 2,
    outputPerM: 10,
    perQuestion: "about 5¢ a question",
    hint: "Best answers; costs about 20 times as much as Haiku",
  },
};

export interface DataSettings {
  /** Download new prices after each market close. */
  nightly: boolean;
  /** Minutes after midnight, New York time, when the nightly download starts. */
  refreshAt: number;
  /** Earliest year to download for a newly added stock; null = .env.local's DATA_START (2016). */
  startYear: number | null;
}

export interface TestingDefaults {
  benchmark: string;
  /** Pretend money a new strategy's backtest starts with. */
  startingMoney: number;
  /** Dollars per buy or sell. */
  commission: number;
  /** Basis points (hundredths of a percent) of price lost to the spread on each fill. */
  slippageBps: number;
  /** Share of the history kept back as the test period, in percent. */
  testPercent: number;
  /** Starting amount for a new play-money pot. */
  potAmount: number;
}

export interface PoliticianSettings {
  /** Check for new congressional trade reports each night. */
  nightly: boolean;
  house: boolean;
  senate: boolean;
  /** How many past years to look through for reports not seen yet. */
  yearsBack: number;
}

export interface AppSettings {
  appearance: AppearanceSettings;
  news: NewsSettings;
  ai: AiSettings;
  data: DataSettings;
  testing: TestingDefaults;
  politicians: PoliticianSettings;
  notify: NotifySettings;
  phone: PhoneSettings;
}

export type SettingsSection = keyof AppSettings;

export const DEFAULT_SETTINGS: AppSettings = {
  appearance: { accent: "blue", textSize: "standard", pageNotes: true, dailyTips: false },
  news: {
    nightly: true,
    sources: { alpaca: true, sec: true, finnhub: true },
    aiReading: true,
    include: {
      myStocks: true,
      holdings: true,
      awards: true,
      alerts: true,
      ticker: true,
      politicians: true,
    },
  },
  ai: {
    model: null,
    think: false,
    answerLength: "normal",
    quickTake: true,
    quickModel: null,
    briefing: true,
    cloud: { provider: "off", monthlyCap: 5, hideAmounts: true },
  },
  data: { nightly: true, refreshAt: 16 * 60 + 30, startYear: null },
  testing: {
    benchmark: "SPY",
    startingMoney: 100_000,
    commission: 1,
    slippageBps: 5,
    testPercent: 30,
    potAmount: 10_000,
  },
  politicians: { nightly: true, house: true, senate: true, yearsBack: 1 },
  notify: DEFAULT_NOTIFY,
  phone: DEFAULT_PHONE,
};

/** Nightly download times offered, New York time. Prices settle by 4:30 PM. */
export const REFRESH_TIMES: { value: number; label: string }[] = [
  { value: 16 * 60 + 30, label: "4:30 PM" },
  { value: 17 * 60, label: "5:00 PM" },
  { value: 18 * 60, label: "6:00 PM" },
  { value: 19 * 60, label: "7:00 PM" },
  { value: 20 * 60, label: "8:00 PM" },
  { value: 21 * 60, label: "9:00 PM" },
  { value: 22 * 60, label: "10:00 PM" },
];

export const ANSWER_LENGTHS: Record<
  AnswerLength,
  { label: string; words: number; maxTokens: number; hint: string }
> = {
  short: { label: "Short", words: 100, maxTokens: 700, hint: "A quick paragraph" },
  normal: { label: "Normal", words: 200, maxTokens: 1200, hint: "A few short paragraphs" },
  detailed: { label: "Detailed", words: 400, maxTokens: 2200, hint: "More explanation, slower" },
};

export const TEST_PERCENTS = [20, 25, 30, 40, 50] as const;
export const FIRST_DATA_YEAR = 2016;

// ---------- Cleaning ----------

const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
function cleanCloud(v: unknown, d: CloudSettings): CloudSettings {
  const r = v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  return {
    provider: oneOf(r.provider, ["off", "haiku", "sonnet"] as CloudProvider[], d.provider),
    monthlyCap: Math.round(num(r.monthlyCap, d.monthlyCap, 0, 100) * 100) / 100,
    hideAmounts: bool(r.hideAmounts, d.hideAmounts),
  };
}

const num = (v: unknown, d: number, min: number, max: number) => {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) && n >= min && n <= max ? n : d;
};
const oneOf = <T extends string>(v: unknown, options: readonly T[], d: T): T =>
  options.includes(v as T) ? (v as T) : d;

function cleanSection<K extends SettingsSection>(
  key: K,
  raw: unknown,
  thisYear: number,
): AppSettings[K] {
  const r = obj(raw);
  const d = DEFAULT_SETTINGS;
  switch (key) {
    case "appearance": {
      const v: AppearanceSettings = {
        accent: oneOf(r.accent, Object.keys(ACCENT_COLORS) as AccentColor[], d.appearance.accent),
        textSize: oneOf(r.textSize, Object.keys(TEXT_SIZES) as TextSize[], d.appearance.textSize),
        pageNotes: bool(r.pageNotes, d.appearance.pageNotes),
        dailyTips: bool(r.dailyTips, d.appearance.dailyTips),
      };
      return v as AppSettings[K];
    }
    case "news": {
      const s = obj(r.sources);
      const i = obj(r.include);
      const di = d.news.include;
      const v: NewsSettings = {
        nightly: bool(r.nightly, d.news.nightly),
        sources: {
          alpaca: bool(s.alpaca, true),
          sec: bool(s.sec, true),
          finnhub: bool(s.finnhub, true),
        },
        aiReading: bool(r.aiReading, d.news.aiReading),
        include: {
          myStocks: bool(i.myStocks, di.myStocks),
          holdings: bool(i.holdings, di.holdings),
          awards: bool(i.awards, di.awards),
          alerts: bool(i.alerts, di.alerts),
          ticker: bool(i.ticker, di.ticker),
          politicians: bool(i.politicians, di.politicians),
        },
      };
      return v as AppSettings[K];
    }
    case "ai": {
      const model =
        typeof r.model === "string" && /^[\w.:/@-]{1,100}$/.test(r.model.trim())
          ? r.model.trim()
          : null;
      const quickModel =
        typeof r.quickModel === "string" && /^[\w.:/@-]{1,100}$/.test(r.quickModel.trim())
          ? r.quickModel.trim()
          : null;
      const v: AiSettings = {
        model,
        quickTake: bool(r.quickTake, d.ai.quickTake),
        quickModel,
        think: bool(r.think, d.ai.think),
        answerLength: oneOf(
          r.answerLength,
          Object.keys(ANSWER_LENGTHS) as AnswerLength[],
          d.ai.answerLength,
        ),
        briefing: bool(r.briefing, d.ai.briefing),
        cloud: cleanCloud(r.cloud, d.ai.cloud),
      };
      return v as AppSettings[K];
    }
    case "data": {
      const refreshAt = num(r.refreshAt, d.data.refreshAt, 0, 24 * 60);
      const year = r.startYear == null || r.startYear === "" ? null : Number(r.startYear);
      const v: DataSettings = {
        nightly: bool(r.nightly, d.data.nightly),
        refreshAt: REFRESH_TIMES.some((t) => t.value === refreshAt) ? refreshAt : d.data.refreshAt,
        startYear:
          year != null && Number.isInteger(year) && year >= FIRST_DATA_YEAR && year <= thisYear
            ? year
            : null,
      };
      return v as AppSettings[K];
    }
    case "testing": {
      const t = d.testing;
      const bench =
        typeof r.benchmark === "string" ? r.benchmark.trim().replace(/^\$/, "").toUpperCase() : "";
      const v: TestingDefaults = {
        benchmark: /^[A-Z]{1,5}([./][A-Z]{1,2})?$/.test(bench) ? bench : t.benchmark,
        startingMoney: Math.round(num(r.startingMoney, t.startingMoney, 100, 100_000_000)),
        commission: num(r.commission, t.commission, 0, 100),
        slippageBps: num(r.slippageBps, t.slippageBps, 0, 200),
        testPercent: num(r.testPercent, t.testPercent, 10, 60),
        potAmount: Math.round(num(r.potAmount, t.potAmount, 100, 10_000_000)),
      };
      return v as AppSettings[K];
    }
    case "politicians": {
      const p = d.politicians;
      const v: PoliticianSettings = {
        nightly: bool(r.nightly, p.nightly),
        house: bool(r.house, p.house),
        senate: bool(r.senate, p.senate),
        yearsBack: Math.round(num(r.yearsBack, p.yearsBack, 0, 4)),
      };
      return v as AppSettings[K];
    }
    case "notify":
      return cleanNotify(raw) as AppSettings[K];
    case "phone":
      return cleanPhone(raw) as AppSettings[K];
    default:
      throw new Error(`Unknown settings section ${String(key)}`);
  }
}

export const SETTINGS_SECTIONS: SettingsSection[] = [
  "appearance",
  "news",
  "ai",
  "data",
  "testing",
  "politicians",
  "notify",
  "phone",
];

export function isSettingsSection(x: unknown): x is SettingsSection {
  return SETTINGS_SECTIONS.includes(x as SettingsSection);
}

/** One section, from a form or the database, made valid (unknown or bad values fall back to defaults). */
export function cleanSettingsSection<K extends SettingsSection>(
  key: K,
  raw: unknown,
  thisYear = new Date().getUTCFullYear(),
): AppSettings[K] {
  return cleanSection(key, raw, thisYear);
}

/** The whole document, made valid. */
export function cleanSettings(raw: unknown, thisYear = new Date().getUTCFullYear()): AppSettings {
  const r = obj(raw);
  return {
    appearance: cleanSection("appearance", r.appearance, thisYear),
    news: cleanSection("news", r.news, thisYear),
    ai: cleanSection("ai", r.ai, thisYear),
    data: cleanSection("data", r.data, thisYear),
    testing: cleanSection("testing", r.testing, thisYear),
    politicians: cleanSection("politicians", r.politicians, thisYear),
    notify: cleanSection("notify", r.notify, thisYear),
    phone: cleanSection("phone", r.phone, thisYear),
  };
}

// ---------- Using them ----------

/** A new strategy's starting money, costs and benchmark, from the testing defaults. */
export function withTestingDefaults(spec: StrategySpec, t: TestingDefaults): StrategySpec {
  return {
    ...spec,
    portfolio: { ...spec.portfolio, initialCapital: t.startingMoney },
    costs: { ...spec.costs, commission: { perTrade: t.commission }, slippageBps: t.slippageBps },
    benchmark: t.benchmark,
  };
}

/** "2016-01-01" from the chosen year, or the fallback (DATA_START) when none is chosen. */
export function dataStartFor(d: DataSettings, fallback: string): string {
  return d.startYear ? `${d.startYear}-01-01` : fallback;
}

/** "4:30 PM" for minutes after midnight. */
export function clockLabel(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

import { describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS,
  cleanSettings,
  cleanSettingsSection,
  clockLabel,
  dataStartFor,
  withTestingDefaults,
} from "./settings";
import type { StrategySpec } from "./strategy-spec";

describe("cleanSettings", () => {
  it("gives the defaults for nothing saved", () => {
    expect(cleanSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(cleanSettings({ news: "junk", ai: [] })).toEqual(DEFAULT_SETTINGS);
  });

  it("keeps good values and drops bad ones field by field", () => {
    const s = cleanSettings({
      appearance: { accent: "purple", textSize: "huge", pageNotes: false },
      news: { nightly: false, sources: { finnhub: false }, include: { ticker: false } },
      testing: { benchmark: " $qqq ", startingMoney: "25000", commission: -3, slippageBps: 10 },
    });
    expect(s.appearance).toEqual({
      accent: "purple",
      textSize: "standard",
      pageNotes: false,
      dailyTips: false,
    });
    expect(s.news.nightly).toBe(false);
    expect(s.news.sources).toEqual({ alpaca: true, sec: true, finnhub: false });
    expect(s.news.include.ticker).toBe(false);
    expect(s.news.include.myStocks).toBe(true);
    expect(s.testing).toMatchObject({
      benchmark: "QQQ",
      startingMoney: 25000,
      commission: 1,
      slippageBps: 10,
    });
  });

  it("only accepts the offered refresh times and sensible years", () => {
    const d = (raw: unknown) => cleanSettingsSection("data", raw, 2026);
    expect(d({ refreshAt: 17 * 60 }).refreshAt).toBe(17 * 60);
    expect(d({ refreshAt: 9 * 60 }).refreshAt).toBe(16 * 60 + 30);
    expect(d({ startYear: "2020" }).startYear).toBe(2020);
    expect(d({ startYear: 2010 }).startYear).toBeNull();
    expect(d({ startYear: 2031 }).startYear).toBeNull();
  });

  it("checks the AI model name and answer length", () => {
    expect(cleanSettingsSection("ai", { model: "qwen4:latest", answerLength: "short" })).toEqual({
      model: "qwen4:latest",
      think: false,
      answerLength: "short",
      quickTake: true,
      quickModel: null,
      briefing: true,
      cloud: { provider: "off", monthlyCap: 5, hideAmounts: true },
    });
    expect(cleanSettingsSection("ai", { model: "rm -rf /" }).model).toBeNull();
    expect(cleanSettingsSection("ai", { quickTake: false, quickModel: "qwen3:8b" })).toMatchObject({
      quickTake: false,
      quickModel: "qwen3:8b",
    });
    expect(cleanSettingsSection("ai", { quickModel: "$(boom)" }).quickModel).toBeNull();
  });

  it("caps how far back politicians' reports go", () => {
    expect(cleanSettingsSection("politicians", { yearsBack: 9 }).yearsBack).toBe(1);
    expect(cleanSettingsSection("politicians", { yearsBack: 3, senate: false })).toMatchObject({
      yearsBack: 3,
      senate: false,
      house: true,
    });
  });
});

describe("withTestingDefaults", () => {
  it("sets starting money, costs and benchmark, and keeps the rules", () => {
    const spec = {
      rules: { entry: [], exit: [] },
      portfolio: { initialCapital: 100000, maxPositions: 3 },
      costs: { commission: { perTrade: 1, perShare: 0.01 }, slippageBps: 5 },
      benchmark: "SPY",
    } as unknown as StrategySpec;
    const out = withTestingDefaults(spec, {
      ...DEFAULT_SETTINGS.testing,
      startingMoney: 5000,
      commission: 0,
      slippageBps: 10,
      benchmark: "QQQ",
    });
    expect(out.portfolio).toEqual({ initialCapital: 5000, maxPositions: 3 });
    expect(out.costs).toEqual({ commission: { perTrade: 0 }, slippageBps: 10 });
    expect(out.benchmark).toBe("QQQ");
    expect(out.rules).toBe(spec.rules);
  });
});

describe("helpers", () => {
  it("dataStartFor uses the chosen year, else the fallback", () => {
    expect(dataStartFor({ ...DEFAULT_SETTINGS.data, startYear: 2019 }, "2016-01-01")).toBe(
      "2019-01-01",
    );
    expect(dataStartFor(DEFAULT_SETTINGS.data, "2017-06-01")).toBe("2017-06-01");
  });

  it("clockLabel", () => {
    expect(clockLabel(16 * 60 + 30)).toBe("4:30 PM");
    expect(clockLabel(12 * 60)).toBe("12:00 PM");
    expect(clockLabel(0)).toBe("12:00 AM");
  });
});

it("keeps daily learning optional and accepts only a boolean preference", () => {
  expect(cleanSettingsSection("appearance", {}).dailyTips).toBe(false);
  expect(cleanSettingsSection("appearance", { dailyTips: true }).dailyTips).toBe(true);
  expect(cleanSettingsSection("appearance", { dailyTips: "yes" }).dailyTips).toBe(false);
});

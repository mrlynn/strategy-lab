import { expect, it, vi } from "vitest";
import type { Db } from "mongodb";
import type { AiStatus } from "./ollama";

vi.mock("server-only", () => ({}));
vi.mock("@strategy-lab/db", () => ({ addAiUsage: vi.fn(), getAiUsage: vi.fn() }));
vi.mock("./claude", () => ({
  cloudKeyPresent: vi.fn(),
  cloudLabel: vi.fn(),
  claudeRound: vi.fn(),
}));

const { answerSource } = await import("./provider");
const { getAiUsage } = await import("@strategy-lab/db");
const { cloudKeyPresent } = await import("./claude");

it("keeps page assistance local even when a cloud provider is enabled", async () => {
  const status = {
    available: true,
    model: "local-model",
    settings: { cloud: { provider: "haiku", monthlyCap: 10 } },
  } as AiStatus;
  const source = await answerSource({} as Db, status, () => [], true);
  expect(source.cloud).toBe(false);
  expect(source.label).toBe("local-model");
  expect(source.round).toBeUndefined();
  expect(cloudKeyPresent).not.toHaveBeenCalled();
  expect(getAiUsage).not.toHaveBeenCalled();
});

it("reports local setup problems without falling back to paid cloud", async () => {
  const status = {
    available: false,
    model: null,
    problem: "Start Ollama",
    settings: { cloud: { provider: "haiku", monthlyCap: 10 } },
  } as AiStatus;
  const source = await answerSource({} as Db, status, () => [], true);
  expect(source.cloud).toBe(false);
  expect(source.problem).toBe("Start Ollama");
});

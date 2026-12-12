import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

vi.mock("./AnswerText", () => ({
  AnswerText: ({ text }: { text: string }) => createElement("p", null, text),
}));
vi.mock("./ChatActions", () => ({
  CopyButton: () => createElement("button", null, "Copy quick take"),
}));
const { QuickTake } = await import("./QuickTake");
const render = (overrides: object = {}) =>
  renderToStaticMarkup(
    createElement(QuickTake, {
      text: "An initial overview",
      model: "quick-model",
      answerStarted: false,
      done: false,
      facts: [],
      ...overrides,
    }),
  );
it("shows the initial overview while waiting for the full answer", () => {
  const html = render();
  expect(html).toMatch(/<details[^>]* open=""/);
  expect(html).toContain("An initial overview");
  expect(html).toContain("Quick take from quick-model");
});
it("keeps the overview accessible but collapsed during and after the full answer", () => {
  for (const state of [
    { answerStarted: true },
    { answerStarted: true, done: true },
    { done: true },
  ]) {
    const html = render(state);
    expect(html).not.toMatch(/<details[^>]* open=/);
    expect(html).toContain("An initial overview");
    expect(html).toContain("<summary");
  }
});
it("keeps the quick take visible if the full answer fails", () => {
  expect(render({ done: true, failed: true })).toMatch(/<details[^>]* open=""/);
});
it("renders nothing when an older conversation has no quick take", () => {
  expect(render({ text: undefined })).toBe("");
});

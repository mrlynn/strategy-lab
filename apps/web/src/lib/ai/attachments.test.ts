import { expect, it } from "vitest";
import {
  attachmentExcerpts,
  attachmentSchema,
  imageMime,
  MAX_ATTACHMENT_TEXT,
  MAX_FILE_BYTES,
} from "./attachments";

it("recognizes image signatures rather than trusting file names", () => {
  expect(imageMime(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]))).toBe("image/png");
  expect(imageMime(new Uint8Array([255, 216, 255, 224]))).toBe("image/jpeg");
  expect(imageMime(new TextEncoder().encode("RIFF0000WEBP"))).toBe("image/webp");
  expect(imageMime(new TextEncoder().encode("<svg>script</svg>"))).toBeNull();
});

it("rejects oversized text, malformed image data and unsupported image formats", () => {
  expect(
    attachmentSchema.safeParse({
      kind: "text",
      name: "x.txt",
      text: "x".repeat(MAX_ATTACHMENT_TEXT + 1),
    }).success,
  ).toBe(false);
  expect(
    attachmentSchema.safeParse({
      kind: "image",
      name: "x.svg",
      mime: "image/svg+xml",
      data: "abcd",
    }).success,
  ).toBe(false);
  expect(
    attachmentSchema.safeParse({
      kind: "image",
      name: "x.png",
      mime: "image/png",
      data: "<script>",
    }).success,
  ).toBe(false);
  expect(
    attachmentSchema.safeParse({
      kind: "image",
      name: "x.png",
      mime: "image/png",
      data: "a".repeat(Math.ceil(MAX_FILE_BYTES / 3) * 4 + 1),
    }).success,
  ).toBe(false);
});

it("preserves uploaded text in bounded citable excerpts and marks truncation", () => {
  const text = "a".repeat(4001);
  const excerpts = attachmentExcerpts([
    { kind: "text", name: "holdings.csv", text, truncated: true },
  ]);
  expect(excerpts.map((e) => e.value).join("")).toBe(text);
  expect(excerpts.every((e) => e.value.length <= 1800)).toBe(true);
  expect(excerpts[0]!.label).toContain("file shortened");
  expect(
    attachmentExcerpts([{ kind: "image", name: "chart.png", mime: "image/png", data: "abcd" }]),
  ).toEqual([]);
});

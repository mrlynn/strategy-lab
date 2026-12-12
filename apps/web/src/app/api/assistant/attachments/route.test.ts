import { afterEach, expect, it, vi } from "vitest";

vi.mock("@/auth", () => ({ auth: vi.fn(async () => ({ user: { name: "Test" } })) }));
vi.mock("@/lib/pdf-text", () => ({
  pdfText: vi.fn(async () => ({ text: "PDF content", pages: 1 })),
}));
vi.mock("@/lib/ai/attachments", async () => await import("../../../../lib/ai/attachments"));

const { POST } = await import("./route");
const { auth } = await import("@/auth");
const { pdfText } = await import("@/lib/pdf-text");

afterEach(() => vi.clearAllMocks());
function upload(bytes: string | Uint8Array, name: string) {
  const form = new FormData();
  form.append("file", new File([bytes as BlobPart], name));
  return new Request("http://localhost/api/assistant/attachments", { method: "POST", body: form });
}
it("requires authentication before parsing files", async () => {
  vi.mocked(auth).mockResolvedValueOnce(null as never);
  const response = await POST(upload("text", "note.txt"));
  expect(response.status).toBe(401);
  expect(pdfText).not.toHaveBeenCalled();
});
it("reads UTF-8 text and explicitly marks truncation", async () => {
  const response = await POST(upload("x".repeat(17000), "report.csv"));
  expect(await response.json()).toMatchObject({
    kind: "text",
    name: "report.csv",
    truncated: true,
    text: "x".repeat(16000),
  });
});
it("reads PDFs using their signature", async () => {
  const response = await POST(upload("%PDF-1.7", "report.pdf"));
  expect(await response.json()).toMatchObject({ kind: "text", text: "PDF content" });
  expect(pdfText).toHaveBeenCalledOnce();
});
it("returns image bytes with detected MIME type", async () => {
  const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const response = await POST(upload(png, "screenshot.png"));
  expect(await response.json()).toMatchObject({
    kind: "image",
    mime: "image/png",
    data: Buffer.from(png).toString("base64"),
  });
});
it("rejects unsupported, oversized, empty and binary files", async () => {
  for (const [data, name] of [
    ["<svg/>", "x.svg"],
    ["x".repeat(4 * 1024 * 1024 + 1), "large.txt"],
    ["", "empty.txt"],
    ["\0data", "binary.txt"],
  ]) {
    expect((await POST(upload(data!, name!))).status).toBe(400);
  }
});
it("explains unreadable and scanned PDFs", async () => {
  vi.mocked(pdfText).mockRejectedValueOnce(new Error("Locked"));
  expect((await POST(upload("%PDF-", "locked.pdf"))).status).toBe(400);
  vi.mocked(pdfText).mockResolvedValueOnce({ text: "", pages: 1 });
  const response = await POST(upload("%PDF-", "scan.pdf"));
  expect(response.status).toBe(400);
  expect((await response.json()).error).toContain("screenshot");
});

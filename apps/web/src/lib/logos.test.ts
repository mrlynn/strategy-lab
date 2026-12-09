import { deflateSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { decodePng, logoTileSvg, logoTone, logoUrls, logoFor } = await import("./logos");

/** A tiny RGBA PNG encoder that uses every row filter, to exercise the decoder. */
function png(w: number, h: number, pixel: (x: number, y: number) => number[]): Uint8Array {
  const stride = w * 4;
  const px = new Uint8Array(stride * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px.set(pixel(x, y), y * stride + x * 4);
  const rows: number[] = [];
  for (let y = 0; y < h; y++) {
    const f = y % 5;
    rows.push(f);
    for (let i = 0; i < stride; i++) {
      const v = px[y * stride + i]!;
      const a = i >= 4 ? px[y * stride + i - 4]! : 0;
      const b = y > 0 ? px[(y - 1) * stride + i]! : 0;
      const c = i >= 4 && y > 0 ? px[(y - 1) * stride + i - 4]! : 0;
      const p = a + b - c;
      const pred =
        f === 0
          ? 0
          : f === 1
            ? a
            : f === 2
              ? b
              : f === 3
                ? (a + b) >> 1
                : Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c)
                  ? a
                  : Math.abs(p - b) <= Math.abs(p - c)
                    ? b
                    : c;
      rows.push((v - pred) & 255);
    }
  }
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    return Buffer.concat([len, Buffer.from(type, "latin1"), data, Buffer.alloc(4)]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(Buffer.from(rows))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// A circle on a see-through background, in the given colour.
const circle = (rgb: number[]) =>
  png(24, 24, (x, y) => ((x - 12) ** 2 + (y - 12) ** 2 < 64 ? [...rgb, 255] : [0, 0, 0, 0]));

describe("decodePng", () => {
  it("reads every filter type back exactly", () => {
    const img = decodePng(png(7, 6, (x, y) => [x * 30, y * 40, (x * y) % 256, 200 + x]))!;
    expect(img.width).toBe(7);
    for (let y = 0; y < 6; y++)
      for (let x = 0; x < 7; x++)
        expect([...img.rgba.subarray((y * 7 + x) * 4, (y * 7 + x) * 4 + 4)]).toEqual([
          x * 30,
          y * 40,
          (x * y) % 256,
          200 + x,
        ]);
  });
  it("gives up on things that aren't PNGs", () => {
    expect(decodePng(new Uint8Array(50))).toBeNull();
  });
});

describe("logoTone", () => {
  it("spots white logos on a clear background", () => {
    expect(logoTone(circle([255, 255, 255]))).toBe("light");
    expect(logoTone(circle([118, 185, 0]))).toBe("dark");
    // White on a solid square isn't see-through: it's fine on a white tile.
    expect(logoTone(png(10, 10, () => [255, 255, 255, 255]))).toBe("dark");
  });
});

describe("logoTileSvg", () => {
  it("puts white logos on a dark tile and embeds the image", () => {
    const data = { buffer: circle([255, 255, 255]) } as never;
    const light = logoTileSvg({ data, contentType: "image/png", tone: "light" });
    expect(light).toContain('fill="#1C1C1E"');
    expect(light).toContain('href="data:image/png;base64,');
    expect(logoTileSvg({ data, contentType: "image/png", tone: "dark" })).toContain(
      'fill="#FFFFFF"',
    );
  });
});

describe("logoUrls", () => {
  it("tries share-class spellings", () => {
    const u = logoUrls("BRK.B").join(" ");
    expect(u).toContain("/BRK.B.png");
    expect(u).toContain("/BRK-B.png");
    expect(u).toContain("/BRKB.png");
  });
});

describe("logoFor", () => {
  /** Just enough of a MongoDB collection for one ticker. */
  function fakeDb() {
    const docs = new Map<string, Record<string, unknown>>();
    const col = {
      findOne: async (q: { _id: string }) => docs.get(q._id) ?? null,
      replaceOne: async (q: { _id: string }, d: Record<string, unknown>) => void docs.set(q._id, d),
    };
    return { db: { collection: () => col } as never, docs };
  }

  it("downloads once, stores it, then serves the stored copy", async () => {
    const { db, docs } = fakeDb();
    const fetchFn = vi.fn(
      async () =>
        new Response(Buffer.from(circle([255, 255, 255])), {
          headers: { "Content-Type": "image/png" },
        }),
    ) as unknown as typeof fetch;
    const first = await logoFor(db, "aapl", { fetchFn });
    expect(first).toMatchObject({ _id: "AAPL", source: "nvstly", tone: "light" });
    await logoFor(db, "AAPL", { fetchFn });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(docs.has("AAPL")).toBe(true);
  });

  it("remembers tickers with no logo, and retries them later", async () => {
    const { db } = fakeDb();
    const fetchFn = vi.fn(
      async () => new Response("nope", { status: 404 }),
    ) as unknown as typeof fetch;
    const now = new Date("2026-12-08T00:00:00Z");
    expect(await logoFor(db, "SPY", { fetchFn, now })).toMatchObject({ source: "none" });
    const calls = (fetchFn as unknown as { mock: { calls: unknown[] } }).mock.calls.length;
    await logoFor(db, "SPY", { fetchFn, now: new Date("2026-12-09T00:00:00Z") });
    expect((fetchFn as unknown as { mock: { calls: unknown[] } }).mock.calls.length).toBe(calls);
    await logoFor(db, "SPY", { fetchFn, now: new Date("2026-12-30T00:00:00Z") });
    expect(
      (fetchFn as unknown as { mock: { calls: unknown[] } }).mock.calls.length,
    ).toBeGreaterThan(calls);
  });
});

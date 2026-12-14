import { getTickerSettings } from "@strategy-lab/db";
import {
  TICKER_PX_PER_SEC,
  quoteFromClose,
  type LiveMessage,
  type LiveQuote,
  type MenuBarStyle,
  type TickerSpeed,
} from "@strategy-lab/shared";
import { fromDesktopApp, onTickerSettingsChanged } from "@/lib/desktop";
import { getDb } from "@/lib/db";
import { latestPrices } from "@/lib/holdings";
import { alpacaKeys } from "@/lib/live/alpaca";
import { finnhubKey } from "@/lib/live/finnhub";
import { liveHub } from "@/lib/live/hub";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** What the desktop app's menu bar ticker is told to show. */
export interface MenuBarConfig {
  on: boolean;
  style: MenuBarStyle;
  speed: TickerSpeed;
  pxPerSec: number;
  symbols: string[];
}

export type MenuBarMessage =
  | ({ type: "settings" } & MenuBarConfig)
  /** Last stored closes, shown until (or unless) live prices arrive. */
  | { type: "closes"; quotes: LiveQuote[] }
  | LiveMessage;

/** How often to look for settings changes made outside this server (a backstop). */
const RECHECK_MS = 60_000;

/**
 * The desktop app's menu bar ticker, as Server-Sent Events. Only the desktop
 * app can open it (it sends the token it started this server with), so it
 * works signed out and with every window closed.
 *
 * It sends the ticker settings, then last closes, then the same live prices
 * the strip at the top of the page gets. While the menu bar ticker is
 * switched off it only sends settings, so nothing streams.
 */
export async function GET(req: Request) {
  if (!fromDesktopApp(req)) return new Response("Not found", { status: 404 });

  const encoder = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let open = true;
      let unsubscribe: (() => void) | null = null;
      let lastConfig = "";
      let lastFeed = "";
      let checking: Promise<void> = Promise.resolve();

      const write = (chunk: string) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          cleanup();
        }
      };
      const send = (msg: MenuBarMessage) => write(`data: ${JSON.stringify(msg)}\n\n`);

      const check = async () => {
        let config: MenuBarConfig;
        let live: boolean;
        try {
          const s = await getTickerSettings(getDb());
          config = {
            on: s.menuBar,
            style: s.menuBarStyle,
            speed: s.speed,
            pxPerSec: TICKER_PX_PER_SEC[s.speed],
            symbols: s.symbols,
          };
          live = s.live && Boolean(alpacaKeys() || finnhubKey());
        } catch {
          return; // Database not reachable right now: keep what's showing, try again later.
        }
        if (!open) return;
        const key = JSON.stringify(config);
        if (key !== lastConfig) {
          lastConfig = key;
          send({ type: "settings", ...config });
        }
        // Restart the price feed only when what it covers changes.
        const feed =
          config.on && config.symbols.length ? `${live}|${config.symbols.join(",")}` : "";
        if (feed === lastFeed) return;
        lastFeed = feed;
        unsubscribe?.();
        unsubscribe = null;
        if (!feed) return;
        const prices = await latestPrices(config.symbols).catch(
          () => new Map<string, { close: number; date: string; dayChange: number | null }>(),
        );
        if (!open || feed !== lastFeed) return;
        const closes: LiveQuote[] = [];
        for (const s of config.symbols) {
          const p = prices.get(s);
          if (p) closes.push(quoteFromClose(s, p));
        }
        send({ type: "closes", quotes: closes });
        if (live) unsubscribe = liveHub().subscribe(config.symbols, send);
      };
      // One check at a time, in order.
      const recheck = () => {
        checking = checking.then(check, check);
      };

      write("retry: 3000\n\n");
      recheck();
      const stopListening = onTickerSettingsChanged(recheck);
      const timer = setInterval(recheck, RECHECK_MS);
      // A comment line every 15 s keeps the connection from looking dead.
      const heartbeat = setInterval(() => write(": keep-alive\n\n"), 15_000);
      cleanup = () => {
        if (!open) return;
        open = false;
        clearInterval(timer);
        clearInterval(heartbeat);
        stopListening();
        unsubscribe?.();
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      };
      req.signal.addEventListener("abort", () => cleanup());
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-store, no-transform",
      Connection: "keep-alive",
      "Content-Encoding": "none",
      "X-Accel-Buffering": "no",
    },
  });
}

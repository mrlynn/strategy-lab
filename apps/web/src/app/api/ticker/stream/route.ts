import { cleanTickerList, type LiveMessage } from "@strategy-lab/shared";
import { auth } from "@/auth";
import { liveHub } from "@/lib/live/hub";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Live ticker prices as Server-Sent Events. The browser's EventSource
 * reconnects on its own if this drops. API keys stay on the server.
 *
 * GET /api/ticker/stream?symbols=SPY,QQQ,AAPL
 */
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user) return new Response("Unauthorized", { status: 401 });
  const symbols = cleanTickerList((new URL(req.url).searchParams.get("symbols") ?? "").split(","));
  if (!symbols.length) return new Response("No symbols", { status: 400 });

  const encoder = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let open = true;
      const write = (chunk: string) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          cleanup();
        }
      };
      const send = (msg: LiveMessage) => write(`data: ${JSON.stringify(msg)}\n\n`);
      // Ask the browser to wait 3 s before reconnecting after a drop.
      write("retry: 3000\n\n");
      const unsubscribe = liveHub().subscribe(symbols, send);
      // A comment line every 15 s keeps proxies and the desktop app from closing an idle stream.
      const heartbeat = setInterval(() => write(": keep-alive\n\n"), 15_000);
      cleanup = () => {
        if (!open) return;
        open = false;
        clearInterval(heartbeat);
        unsubscribe();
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
      // Stops gzip from holding events back in `next start`.
      "Content-Encoding": "none",
      "X-Accel-Buffering": "no",
    },
  });
}

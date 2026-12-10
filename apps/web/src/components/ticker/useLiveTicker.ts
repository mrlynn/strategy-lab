"use client";

import type { LiveFeedStatus, LiveMessage, LiveQuote } from "@strategy-lab/shared";
import { useEffect, useRef, useState } from "react";

/** Which way a price just moved, and a counter so the same direction can flash again. */
export interface Flash {
  dir: "up" | "down";
  n: number;
}

export interface LiveTicker {
  quotes: Record<string, LiveQuote>;
  status: LiveFeedStatus | null;
  /** False while the connection to the server is down (it retries on its own). */
  connected: boolean;
  flashes: Record<string, Flash>;
}

function headline(q: LiveQuote): number | null {
  return q.ext?.price ?? q.price;
}

/**
 * Subscribes to the server's live price stream (Server-Sent Events). Starts
 * from the closing prices the page was rendered with, then folds in updates.
 */
export function useLiveTicker(
  symbols: readonly string[],
  initial: readonly LiveQuote[],
  enabled: boolean,
): LiveTicker {
  const [quotes, setQuotes] = useState<Record<string, LiveQuote>>(() =>
    Object.fromEntries(initial.map((q) => [q.symbol, q])),
  );
  const [status, setStatus] = useState<LiveFeedStatus | null>(null);
  const [connected, setConnected] = useState(true);
  const [flashes, setFlashes] = useState<Record<string, Flash>>({});
  const counter = useRef(0);
  const key = symbols.join(",");

  // New server render (settings saved, page change): start from its prices again.
  const [initialKey, setInitialKey] = useState(key);
  if (initialKey !== key) {
    setInitialKey(key);
    setQuotes((cur) => {
      const next = Object.fromEntries(initial.map((q) => [q.symbol, q]));
      for (const s of symbols) if (cur[s]) next[s] = cur[s];
      return next;
    });
  }

  useEffect(() => {
    if (!enabled || !key) return;
    let es: EventSource | null = null;
    let disposed = false;
    let downTimer: ReturnType<typeof setTimeout> | null = null;
    const apply = (list: LiveQuote[], flash: boolean) => {
      setQuotes((cur) => {
        const next = { ...cur };
        const moved: Record<string, Flash> = {};
        for (const q of list) {
          const before = cur[q.symbol];
          next[q.symbol] = q;
          if (!flash || !before) continue;
          const a = headline(before);
          const b = headline(q);
          if (a != null && b != null && a !== b)
            moved[q.symbol] = { dir: b > a ? "up" : "down", n: ++counter.current };
        }
        if (Object.keys(moved).length) setFlashes((f) => ({ ...f, ...moved }));
        return next;
      });
    };
    const open = () => {
      if (disposed) return;
      es = new EventSource(`/api/ticker/stream?symbols=${encodeURIComponent(key)}`);
      es.onopen = () => {
        if (downTimer) clearTimeout(downTimer);
        downTimer = null;
        setConnected(true);
      };
      es.onmessage = (ev) => {
        let msg: LiveMessage;
        try {
          msg = JSON.parse(ev.data as string) as LiveMessage;
        } catch {
          return;
        }
        if (msg.type === "init") {
          setStatus(msg.status);
          apply(msg.quotes, false);
        } else if (msg.type === "quotes") apply(msg.quotes, true);
        else if (msg.type === "status") setStatus(msg.status);
      };
      es.onerror = () => {
        // EventSource retries by itself; only say so if it stays down a few seconds.
        downTimer ??= setTimeout(() => setConnected(false), 5000);
        if (es?.readyState === EventSource.CLOSED) {
          es.close();
          setTimeout(open, 5000);
        }
      };
    };
    open();
    return () => {
      disposed = true;
      if (downTimer) clearTimeout(downTimer);
      es?.close();
      es = null;
    };
  }, [enabled, key]);

  return { quotes, status, connected, flashes };
}

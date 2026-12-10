"use client";

import type { LiveFeedStatus, LiveMessage, LiveQuote } from "@strategy-lab/shared";
import { useEffect, useMemo, useState } from "react";

/**
 * One live price connection for the whole page, shared by every chart,
 * scanner row and watchlist on it. Browsers allow only about six open
 * connections to one server, so four charts each opening their own stream
 * would starve everything else. The server side is the same hub the ticker
 * uses, so this never opens a second connection to Alpaca either.
 */

type QuoteFn = (q: LiveQuote) => void;
type StatusFn = (s: LiveFeedStatus) => void;

interface Sub {
  symbols: Set<string>;
  onQuote: QuoteFn;
  onStatus?: StatusFn;
}

const subs = new Set<Sub>();
const latest = new Map<string, LiveQuote>();
let lastStatus: LiveFeedStatus | null = null;
let es: EventSource | null = null;
let openKey = "";
let timer: ReturnType<typeof setTimeout> | null = null;

function deliver(q: LiveQuote) {
  latest.set(q.symbol, q);
  for (const s of subs) if (s.symbols.has(q.symbol)) s.onQuote(q);
}

function reconcile() {
  timer = null;
  const all = new Set<string>();
  for (const s of subs) for (const x of s.symbols) all.add(x);
  const key = [...all].sort().slice(0, 60).join(",");
  if (key === openKey) return;
  es?.close();
  es = null;
  openKey = key;
  if (!key) return;
  const source = new EventSource(`/api/ticker/stream?symbols=${encodeURIComponent(key)}`);
  es = source;
  source.onmessage = (ev) => {
    let msg: LiveMessage;
    try {
      msg = JSON.parse(ev.data as string) as LiveMessage;
    } catch {
      return;
    }
    if (msg.type === "init" || msg.type === "quotes") for (const q of msg.quotes) deliver(q);
    if (msg.type === "init" || msg.type === "status") {
      lastStatus = msg.status;
      for (const s of subs) s.onStatus?.(msg.status);
    }
  };
  source.onerror = () => {
    if (source.readyState === EventSource.CLOSED && es === source) {
      openKey = "";
      es = null;
      setTimeout(schedule, 5000);
    }
  };
}

function schedule() {
  if (!timer) timer = setTimeout(reconcile, 120);
}

/** Calls `onQuote` with every live price for `symbols`. Returns the unsubscribe. */
export function subscribeQuotes(
  symbols: readonly string[],
  onQuote: QuoteFn,
  onStatus?: StatusFn,
): () => void {
  const sub: Sub = { symbols: new Set(symbols), onQuote, ...(onStatus ? { onStatus } : {}) };
  subs.add(sub);
  for (const s of sub.symbols) {
    const q = latest.get(s);
    if (q) onQuote(q);
  }
  if (lastStatus) onStatus?.(lastStatus);
  schedule();
  return () => {
    subs.delete(sub);
    schedule();
  };
}

/** Live quotes for a few tickers, as React state. */
export function useLiveQuotes(symbols: readonly string[]): {
  quotes: Record<string, LiveQuote>;
  status: LiveFeedStatus | null;
} {
  const key = useMemo(() => [...new Set(symbols)].sort().join(","), [symbols]);
  const [quotes, setQuotes] = useState<Record<string, LiveQuote>>({});
  const [status, setStatus] = useState<LiveFeedStatus | null>(lastStatus);
  useEffect(() => {
    if (!key) return;
    return subscribeQuotes(
      key.split(","),
      (q) => setQuotes((cur) => (cur[q.symbol] === q ? cur : { ...cur, [q.symbol]: q })),
      setStatus,
    );
  }, [key]);
  return { quotes, status };
}

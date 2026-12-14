"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

const REDUCE = "(prefers-reduced-motion: reduce)";

const subscribeReduce = (cb: () => void) => {
  const mq = window.matchMedia(REDUCE);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

/** True when the system asks for less motion. False on the server. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReduce,
    () => window.matchMedia(REDUCE).matches,
    () => false,
  );
}

export const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia(REDUCE).matches;

const noop = () => () => {};

/**
 * True when this component's first render happened in the browser (a page
 * reached by a client-side navigation), false when it was hydrated over
 * server HTML that the person may already be looking at.
 */
export function useMountedInBrowser(): boolean {
  const now = useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
  return useRef(now).current;
}

const KEY = "strategy-lab:celebrated";

function readCelebrated(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(KEY) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}

/**
 * A celebration plays the first time it is seen, then never again: the second
 * visit gets the calm, settled version. Remembered in this browser only (the
 * last 200 ids), never in the database.
 */
export function useFirstCelebration(id: string | null): boolean {
  const [first, setFirst] = useState(false);
  useEffect(() => {
    if (!id) return;
    const seen = readCelebrated();
    if (seen.has(id)) return;
    setFirst(true);
    try {
      localStorage.setItem(KEY, JSON.stringify([...seen, id].slice(-200)));
    } catch {
      /* private mode: celebrate every time, which is harmless */
    }
  }, [id]);
  return first;
}

/** Calls back once, the first time the element is at least `threshold` on screen. */
export function useOnFirstView<T extends Element>(
  onView: () => void,
  threshold = 0.4,
): React.RefObject<T | null> {
  const ref = useRef<T>(null);
  const cb = useRef(onView);
  useEffect(() => {
    cb.current = onView;
  });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      cb.current();
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          cb.current();
        }
      },
      { threshold },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [threshold]);
  return ref;
}

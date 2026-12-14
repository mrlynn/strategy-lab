"use client";

import Alert from "@mui/material/Alert";
import AlertTitle from "@mui/material/AlertTitle";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Stack from "@mui/material/Stack";
import CloseIcon from "@mui/icons-material/CloseRounded";
import NextLink from "next/link";
import { useEffect, useRef, useState } from "react";

interface EventView {
  id: string;
  kind: "alert" | "rule" | "loss-limit" | "signal";
  symbol: string | null;
  title: string;
  body: string;
  href: string | null;
  at: string;
}

const KEY = "strategy-lab:alerts-since";
const POLL_MS = 15_000;

/** A short two-note chime, made on the spot so there's no sound file to ship. */
function chime() {
  try {
    const Ctx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    [880, 1320].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      o.type = "sine";
      const t = ctx.currentTime + i * 0.16;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.15, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.32);
    });
    setTimeout(() => void ctx.close(), 1000);
  } catch {
    /* sound is a nice-to-have */
  }
}

/**
 * Pops up live alerts, rule heads-ups and the daily loss limit on every page,
 * the moment the background checker records them. Also sends a system
 * notification when you've allowed it (Trading desk > Alerts).
 */
export function AlertToaster() {
  const [shown, setShown] = useState<EventView[]>([]);
  const since = useRef<string | null>(null);

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const saved = localStorage.getItem(KEY);
      if (saved && Date.now() - Date.parse(saved) < 6 * 3600_000) since.current = saved;
    } catch {
      /* private mode */
    }
    const poll = async () => {
      try {
        const q = since.current ? `?since=${encodeURIComponent(since.current)}` : "";
        const res = await fetch(`/api/alerts/events${q}`, { cache: "no-store" });
        if (res.ok) {
          const body = (await res.json()) as {
            now: string;
            events: EventView[];
            notify: boolean;
            sound: boolean;
          };
          if (stop) return;
          const next = body.events.at(-1)?.at ?? (since.current ? since.current : body.now);
          since.current = next;
          try {
            localStorage.setItem(KEY, next);
          } catch {
            /* ignore */
          }
          if (body.events.length) {
            setShown((cur) => [...cur, ...body.events].slice(-4));
            if (body.sound) chime();
            if (
              body.notify &&
              typeof Notification !== "undefined" &&
              Notification.permission === "granted" &&
              document.visibilityState !== "visible"
            )
              for (const e of body.events) new Notification(e.title, { body: e.body, tag: e.id });
          }
        }
      } catch {
        /* try again next round */
      }
      if (!stop) timer = setTimeout(poll, POLL_MS);
    };
    void poll();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, []);

  if (!shown.length) return null;
  const close = (id: string) => setShown((cur) => cur.filter((e) => e.id !== id));
  return (
    <Stack
      spacing={1}
      role="status"
      aria-live="polite"
      sx={{
        position: "fixed",
        right: 16,
        // Above the phone tab bar on small screens.
        bottom: { xs: "calc(80px + env(safe-area-inset-bottom))", md: 16 },
        zIndex: (t) => t.zIndex.snackbar,
        width: 380,
        maxWidth: "calc(100vw - 32px)",
      }}
    >
      {shown.map((e) => (
        <Alert
          key={e.id}
          elevation={6}
          variant="filled"
          severity={
            e.kind === "loss-limit"
              ? "error"
              : e.kind === "rule" || e.kind === "signal"
                ? "info"
                : "warning"
          }
          action={
            <>
              {e.href && (
                <Button
                  color="inherit"
                  size="small"
                  component={NextLink}
                  href={e.href}
                  onClick={() => close(e.id)}
                >
                  Open
                </Button>
              )}
              <IconButton
                color="inherit"
                size="small"
                aria-label="Dismiss"
                onClick={() => close(e.id)}
              >
                <CloseIcon fontSize="small" />
              </IconButton>
            </>
          }
        >
          <AlertTitle sx={{ fontWeight: 700 }}>{e.title}</AlertTitle>
          {e.body}
        </Alert>
      ))}
    </Stack>
  );
}

import "server-only";
import { timingSafeEqual } from "node:crypto";
import { EventEmitter } from "node:events";

/**
 * The desktop app (apps/desktop) starts this server with a fresh random token
 * in STRATEGY_LAB_DESKTOP_TOKEN. Its menu bar ticker sends the token back to
 * read prices without a browser sign-in. Without the variable (npm run dev, a
 * browser), the desktop routes answer 404.
 */
function desktopToken(): string | null {
  const t = process.env.STRATEGY_LAB_DESKTOP_TOKEN?.trim();
  return t && t.length >= 32 ? t : null;
}

/** True when this server was started by the desktop app. */
export function inDesktopApp(): boolean {
  return desktopToken() != null;
}

/** Whether a request carries the desktop app's token. */
export function fromDesktopApp(req: Request): boolean {
  const want = desktopToken();
  const got = req.headers.get("x-strategy-lab-desktop") ?? "";
  if (!want || got.length !== want.length) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(want));
}

const g = globalThis as unknown as { __strategyLabTickerEvents?: EventEmitter };
const events = (g.__strategyLabTickerEvents ??= new EventEmitter().setMaxListeners(50));

/** Call after saving ticker settings, so the menu bar picks them up at once. */
export function tickerSettingsChanged(): void {
  events.emit("changed");
}

export function onTickerSettingsChanged(fn: () => void): () => void {
  events.on("changed", fn);
  return () => void events.off("changed", fn);
}

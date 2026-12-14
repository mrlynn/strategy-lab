// The words the menu bar ticker shows. Plain functions with no Electron in
// them, so they can be tested on their own (menu-bar-text.test.mjs).

"use strict";

/** Characters of the tape visible at once in the menu bar (a monospaced font, so ~7 px each). */
const SCROLL_WIDTH = 26;
/** Gap between one stock and the next on the tape. */
const GAP = "   ";
/** Seconds each stock stays up in "one at a time" mode. */
const CYCLE_SECONDS = 3;
/** Characters per second the tape moves at, for each speed setting. */
const CHARS_PER_SEC = { slow: 4, normal: 6, fast: 10 };

/** 602.15 -> "602.15", 1234.5 -> "1,234.50", 0.4321 -> "0.4321". */
function formatPrice(price) {
  if (price == null || !Number.isFinite(price)) return "—";
  const digits = Math.abs(price) < 1 ? 4 : 2;
  return price.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

/** 0.0042 -> "▲0.42%", -0.013 -> "▼1.30%", 0 -> "0.00%". */
function formatChange(changePct) {
  if (changePct == null || !Number.isFinite(changePct)) return "";
  const pct = Math.abs(changePct * 100).toFixed(2);
  if (pct === "0.00") return "0.00%";
  return `${changePct > 0 ? "▲" : "▼"}${pct}%`;
}

/** "SPY 602.15 ▲0.42%" (just "SPY —" with no price yet). */
function stockText(q) {
  if (!q || q.price == null) return `${q?.symbol ?? "?"} —`;
  const change = formatChange(q.changePct);
  return `${q.symbol} ${formatPrice(q.price)}${change ? ` ${change}` : ""}`;
}

/** The quotes to show, in the saved order, skipping stocks with no price at all. */
function orderedQuotes(symbols, quotes) {
  return symbols.map((s) => quotes.get(s)).filter((q) => q && q.price != null);
}

/**
 * Prefer a live quote over a stored close unless it's for an older trading
 * day (a stale stream from yesterday shouldn't hide today's close).
 */
function pickQuote(current, incoming) {
  if (!current) return incoming;
  if (!incoming || incoming.price == null) return current;
  if (incoming.day < current.day) return current;
  return incoming;
}

/** The whole tape, ending in a gap so it loops seamlessly. */
function tapeText(quotes) {
  if (!quotes.length) return "";
  return quotes.map(stockText).join(GAP) + GAP;
}

/**
 * The window of the tape visible at step `offset`: SCROLL_WIDTH characters,
 * wrapping around to the start. A short tape (one stock) doesn't move at all.
 * Works on code points, so ▲ and ▼ count as one character each.
 */
function scrollFrame(tape, offset, width = SCROLL_WIDTH) {
  const chars = Array.from(tape);
  if (!chars.length) return "";
  if (chars.length <= width) return chars.join("").trimEnd();
  const start = ((offset % chars.length) + chars.length) % chars.length;
  let out = "";
  for (let i = 0; i < width; i++) out += chars[(start + i) % chars.length];
  return out;
}

/**
 * "One at a time" text for step `index`, padded to the longest stock so the
 * menu bar items to its left don't jump around as it changes.
 */
function cycleFrame(quotes, index) {
  if (!quotes.length) return "";
  const texts = quotes.map(stockText);
  const width = Math.max(...texts.map((t) => Array.from(t).length));
  const text = texts[((index % texts.length) + texts.length) % texts.length];
  return text + " ".repeat(width - Array.from(text).length);
}

/** Hover text: as many stocks as fit (Windows cuts tray tooltips at 127 characters). */
function tooltipText(quotes, max = 120) {
  if (!quotes.length) return "Strategy Lab";
  let out = "";
  for (const q of quotes) {
    const next = out ? `${out} · ${stockText(q)}` : stockText(q);
    if (Array.from(next).length > max) return `${out} …`;
    out = next;
  }
  return out;
}

/** One line of the menu: "SPY    602.15   ▲0.42%   after hours 603.10". */
function menuLine(q) {
  let line = `${q.symbol}   ${formatPrice(q.price)}`;
  const change = formatChange(q.changePct);
  if (change) line += `   ${change}`;
  if (q.ext && Number.isFinite(q.ext.price)) {
    line += `   ${q.ext.kind === "pre" ? "pre-market" : "after hours"} ${formatPrice(q.ext.price)}`;
  }
  return line;
}

/** The line at the top of the menu saying what the prices are. */
function statusLine(status, hasLive) {
  if (!hasLive || !status) return "Last closing prices";
  const how = status.mode === "live" ? "live" : status.mode === "polling" ? "updating" : "";
  switch (status.phase) {
    case "open":
      return how ? `Market open · prices ${how}` : "Market open";
    case "pre":
      return "Before the open · pre-market prices";
    case "after":
      return "After the close · after-hours prices";
    default:
      return "Market closed · last closing prices";
  }
}

/** Milliseconds between scroll steps for a speed setting. */
function scrollStepMs(speed) {
  return Math.round(1000 / (CHARS_PER_SEC[speed] ?? CHARS_PER_SEC.normal));
}

module.exports = {
  SCROLL_WIDTH,
  CYCLE_SECONDS,
  formatPrice,
  formatChange,
  stockText,
  orderedQuotes,
  pickQuote,
  tapeText,
  scrollFrame,
  cycleFrame,
  tooltipText,
  menuLine,
  statusLine,
  scrollStepMs,
};

// The ticker in the Mac menu bar (the system tray on Windows and Linux).
//
// It's off until you switch it on in Settings > Ticker. The app keeps one
// connection open to its own server (/api/desktop/menu-bar), which says whether
// it's on and which tickers to show, then streams the same prices the strip at
// the top of the page gets. It needs no open window and no browser sign-in: the
// app proves who it is with a random token it starts the server with.
//
// How it shows them:
//   macOS: text next to a small flask icon in the menu bar. "Scrolling" slides
//     a 26-character window along the list one character at a time, in a
//     fixed-width font so it doesn't wobble; "One at a time" shows one stock
//     every 3 seconds. Click it for every price; pick one to open that stock.
//   Windows and Linux: a tray icon can't show text, so hovering shows a line of
//     prices and clicking shows the full list.
//
// Light on CPU: a scroll step only swaps a short string; it stops while the
// mouse is over it, while the screen is locked or the computer sleeps, and
// whenever it's switched off (then the tray icon is gone too).

"use strict";

const { Menu, Tray, nativeImage, powerMonitor } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const text = require("./menu-bar-text.cjs");

const IS_MAC = process.platform === "darwin";
const IS_LINUX = process.platform === "linux";
const RETRY_MIN_MS = 2_000;
const RETRY_MAX_MS = 30_000;
/** Linux trays only show a menu set ahead of time; refresh it at most this often. */
const LINUX_MENU_MS = 15_000;
/** Tooltip refresh at most this often (they flicker if replaced while showing). */
const TOOLTIP_MS = 5_000;

/**
 * @param {{
 *   openInApp: (path: string) => void,
 *   showApp: () => void,
 *   quit: () => void,
 *   log: (...args: string[]) => void,
 *   stateFile: string,
 * }} hooks
 */
function createMenuBarTicker(hooks) {
  /** @type {Tray | null} */
  let tray = null;
  let config = { on: false, style: "scroll", speed: "normal", symbols: [] };
  /** @type {Map<string, any>} latest quote per symbol */
  const quotes = new Map();
  let feedStatus = null;
  let hasLive = false;

  let paused = readPaused();
  let hovering = false;
  let asleep = false;
  let frameTimer = null;
  let step = 0;
  let tape = "";
  let shown = [];
  let lastTooltipAt = 0;
  let lastLinuxMenuAt = 0;
  let pendingRedraw = null;

  let abort = null;
  let retryMs = RETRY_MIN_MS;
  let retryTimer = null;
  let target = null; // { url, token }

  // ------------------------------------------------------------ connection

  function connect(url, token) {
    disconnect();
    target = { url, token };
    open();
  }

  function disconnect() {
    target = null;
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = null;
    abort?.abort();
    abort = null;
  }

  async function open() {
    if (!target) return;
    const mine = new AbortController();
    abort = mine;
    try {
      const res = await fetch(`${target.url}/api/desktop/menu-bar`, {
        headers: { "x-strategy-lab-desktop": target.token, accept: "text/event-stream" },
        signal: mine.signal,
      });
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
      retryMs = RETRY_MIN_MS;
      const decoder = new TextDecoder();
      let buf = "";
      for await (const chunk of res.body) {
        buf += decoder.decode(chunk, { stream: true });
        let cut;
        while ((cut = buf.indexOf("\n\n")) >= 0) {
          const event = buf.slice(0, cut);
          buf = buf.slice(cut + 2);
          const data = event
            .split("\n")
            .filter((l) => l.startsWith("data: "))
            .map((l) => l.slice(6))
            .join("\n");
          if (data) handle(JSON.parse(data));
        }
      }
      throw new Error("stream ended");
    } catch (err) {
      if (mine.signal.aborted || abort !== mine) return;
      hooks.log(`menu bar ticker: connection dropped (${err?.message ?? err}); retrying`);
      retryTimer = setTimeout(open, retryMs);
      retryMs = Math.min(retryMs * 2, RETRY_MAX_MS);
    }
  }

  function handle(msg) {
    switch (msg.type) {
      case "settings": {
        const symbolsChanged = msg.symbols.join(",") !== config.symbols.join(",");
        config = msg;
        if (symbolsChanged) {
          for (const s of [...quotes.keys()]) if (!config.symbols.includes(s)) quotes.delete(s);
        }
        apply();
        break;
      }
      case "closes":
        hasLive = false;
        feedStatus = null;
        for (const q of msg.quotes) quotes.set(q.symbol, text.pickQuote(quotes.get(q.symbol), q));
        redrawSoon();
        break;
      case "init":
        hasLive = true;
        feedStatus = msg.status;
        for (const q of msg.quotes) quotes.set(q.symbol, text.pickQuote(quotes.get(q.symbol), q));
        redrawSoon();
        break;
      case "quotes":
        for (const q of msg.quotes) quotes.set(q.symbol, text.pickQuote(quotes.get(q.symbol), q));
        redrawSoon();
        break;
      case "status":
        feedStatus = msg.status;
        break;
    }
  }

  // ------------------------------------------------------------ tray

  function apply() {
    if (config.on && config.symbols.length) {
      if (!tray) createTray();
      restartFrames();
      redraw();
    } else {
      destroyTray();
    }
  }

  function trayImage() {
    if (IS_MAC) {
      // A black "template" image: macOS recolors it for light and dark menu bars.
      const img = nativeImage.createFromPath(path.join(__dirname, "assets", "trayTemplate.png"));
      img.setTemplateImage(true);
      return img;
    }
    const img = nativeImage.createFromPath(path.join(__dirname, "assets", "icon.png"));
    return img.isEmpty() ? img : img.resize({ width: 32, height: 32, quality: "best" });
  }

  function createTray() {
    tray = new Tray(trayImage());
    tray.setToolTip("Strategy Lab");
    if (IS_MAC) {
      // Hold still while the pointer is over it, so it's easy to read.
      tray.on("mouse-enter", () => {
        hovering = true;
        restartFrames();
      });
      tray.on("mouse-leave", () => {
        hovering = false;
        restartFrames();
      });
    }
    if (IS_LINUX) {
      // Most Linux trays only open a menu that was set ahead of time.
      tray.setContextMenu(buildMenu());
    } else {
      // macOS and Windows: build the menu fresh on each click, with the newest prices.
      const pop = () => tray?.popUpContextMenu(buildMenu());
      tray.on("click", pop);
      tray.on("right-click", pop);
    }
    hooks.log("menu bar ticker: on");
  }

  function destroyTray() {
    stopFrames();
    if (!tray) return;
    tray.destroy();
    tray = null;
    hooks.log("menu bar ticker: off");
  }

  function buildMenu() {
    const list = text.orderedQuotes(config.symbols, quotes);
    const items = [{ label: text.statusLine(feedStatus, hasLive), enabled: false }];
    if (!list.length) {
      items.push({ label: "No prices yet (they download after you save)", enabled: false });
    }
    for (const q of list) {
      items.push({
        label: text.menuLine(q),
        toolTip: `Open ${q.symbol} in Strategy Lab`,
        click: () => hooks.openInApp(`/stocks/${encodeURIComponent(q.symbol)}`),
      });
    }
    items.push({ type: "separator" });
    if (IS_MAC) {
      items.push({
        label: config.style === "cycle" ? "Pause" : "Pause Scrolling",
        type: "checkbox",
        checked: paused,
        click: () => setPaused(!paused),
      });
    }
    items.push(
      { label: "Ticker Settings…", click: () => hooks.openInApp("/settings/ticker") },
      { label: "Open Strategy Lab", click: () => hooks.showApp() },
      { type: "separator" },
      { label: "Quit Strategy Lab", click: () => hooks.quit() },
    );
    return Menu.buildFromTemplate(items);
  }

  // ------------------------------------------------------------ drawing

  /** Coalesce bursts of price updates into one redraw. */
  function redrawSoon() {
    if (pendingRedraw) return;
    pendingRedraw = setTimeout(() => {
      pendingRedraw = null;
      redraw();
    }, 250);
  }

  function redraw() {
    if (!tray) return;
    shown = text.orderedQuotes(config.symbols, quotes);
    const now = Date.now();
    if (now - lastTooltipAt > TOOLTIP_MS) {
      lastTooltipAt = now;
      tray.setToolTip(IS_MAC ? "Strategy Lab ticker" : text.tooltipText(shown));
    }
    if (IS_LINUX && now - lastLinuxMenuAt > LINUX_MENU_MS) {
      lastLinuxMenuAt = now;
      tray.setContextMenu(buildMenu());
    }
    if (!IS_MAC) return;
    const nextTape = text.tapeText(shown);
    // Start from the first stock when prices first arrive; after that keep the
    // tape's position when prices change, so it doesn't jump back.
    if (!tape) step = 0;
    tape = nextTape;
    drawFrame();
  }

  function drawFrame() {
    if (!tray || !IS_MAC) return;
    const title =
      config.style === "cycle"
        ? text.cycleFrame(shown, Math.floor(step))
        : text.scrollFrame(tape, step);
    tray.setTitle(title ? ` ${title}` : "", { fontType: "monospaced" });
  }

  function moving() {
    return Boolean(tray) && IS_MAC && !paused && !hovering && !asleep;
  }

  function stopFrames() {
    if (frameTimer) clearInterval(frameTimer);
    frameTimer = null;
  }

  function restartFrames() {
    stopFrames();
    if (!moving()) return;
    const ms =
      config.style === "cycle" ? text.CYCLE_SECONDS * 1000 : text.scrollStepMs(config.speed);
    frameTimer = setInterval(() => {
      step += 1;
      drawFrame();
    }, ms);
  }

  function setPaused(value) {
    paused = value;
    try {
      fs.writeFileSync(hooks.stateFile, JSON.stringify({ paused }));
    } catch {
      // not fatal
    }
    restartFrames();
  }

  function readPaused() {
    try {
      return Boolean(JSON.parse(fs.readFileSync(hooks.stateFile, "utf8")).paused);
    } catch {
      return false;
    }
  }

  // Stand still while nobody can see it.
  const sleep = () => {
    asleep = true;
    stopFrames();
  };
  const wake = () => {
    asleep = false;
    restartFrames();
  };
  powerMonitor.on("lock-screen", sleep);
  powerMonitor.on("suspend", sleep);
  powerMonitor.on("unlock-screen", wake);
  powerMonitor.on("resume", wake);

  return {
    connect,
    disconnect,
    /** True while the ticker is showing, so Windows and Linux keep running in the tray. */
    isShowing: () => tray != null,
    stop() {
      disconnect();
      destroyTray();
    },
  };
}

module.exports = { createMenuBarTicker };

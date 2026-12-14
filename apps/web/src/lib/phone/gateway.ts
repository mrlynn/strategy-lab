import { randomBytes } from "node:crypto";
import http from "node:http";
import { allowedPhoneHost, networkKind, plainAddress } from "@strategy-lab/shared";

/**
 * The phone door. The app itself only listens on this computer (127.0.0.1),
 * so nothing else on the network can reach it. When "Use on your phone" is on,
 * this small forwarder opens a second port that phones on your home network or
 * your Tailscale network can use. It:
 *
 * - refuses any connection that isn't from a private address (home networks,
 *   Tailscale, this computer), so the open internet is turned away even if a
 *   router forwards the port by mistake;
 * - refuses any Host that isn't an IP address, a .local or .ts.net name or a
 *   one-word name, so a web page can't point its own domain here;
 * - never passes on the desktop app's private routes;
 * - marks each request with a secret header (made fresh each start) so the app
 *   knows the request came through here, and replaces any forwarding headers
 *   the phone sent with ones it set itself.
 *
 * Every page still needs a sign-in: a phone is signed in by scanning the
 * one-time QR code from Settings on the computer.
 */

export interface GatewayStatus {
  state: "off" | "on" | "error";
  port: number | null;
  error: string | null;
}

interface GatewayGlobal {
  server: http.Server | null;
  status: GatewayStatus;
  secret: string;
  wanted: { on: boolean; port: number } | null;
}

const g = globalThis as unknown as { __strategyLabPhoneGateway?: GatewayGlobal };
const shared = (g.__strategyLabPhoneGateway ??= {
  server: null,
  status: { state: "off", port: null, error: null },
  secret: randomBytes(32).toString("base64url"),
  wanted: null,
});

export const PHONE_HEADER = "x-strategy-lab-phone";

/** The secret the forwarder adds to each request it passes on. */
export function phoneSecret(): string {
  return shared.secret;
}

export function gatewayStatus(): GatewayStatus {
  return { ...shared.status };
}

/** The port the app itself listens on, on this computer only. */
export function appPort(): number {
  const p = Number(process.env.PORT);
  return Number.isInteger(p) && p > 0 ? p : 3000;
}

const HOP_HEADERS = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
]);

/**
 * Never through the phone port: the desktop app's private routes, and the
 * sign-in endpoints (a phone signs in with the one-time QR code instead, so a
 * password can't be guessed at from the home network).
 */
const BLOCKED = /^\/api\/(desktop|auth\/(callback|signin))(\/|$|\?)/i;

/** The request path with dot segments and doubled slashes cleaned up, or null if it's blocked. */
export function safePath(raw: string): string | null {
  if (!raw.startsWith("/")) return null;
  let u: URL;
  try {
    u = new URL(raw, "http://phone.invalid");
  } catch {
    return null;
  }
  const pathname = u.pathname.replace(/\/{2,}/g, "/");
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname).replace(/\/{2,}/g, "/");
  } catch {
    return null;
  }
  if (BLOCKED.test(pathname) || BLOCKED.test(decoded)) return null;
  return pathname + u.search;
}

function refuse(res: http.ServerResponse, code: number, text: string) {
  res.writeHead(code, { "content-type": "text/plain; charset=utf-8", connection: "close" });
  res.end(text);
}

/** Pure, for tests: rewrite "http://localhost:3000/x" in a redirect to the phone's address. */
export function rewriteLocation(location: string, port: number, phoneOrigin: string): string {
  for (const host of [`localhost:${port}`, `127.0.0.1:${port}`, `[::1]:${port}`]) {
    for (const scheme of ["http://", "https://"]) {
      const from = `${scheme}${host}`;
      if (location === from || location.startsWith(`${from}/`) || location.startsWith(`${from}?`))
        return phoneOrigin + location.slice(from.length);
    }
  }
  return location;
}

function handle(req: http.IncomingMessage, res: http.ServerResponse) {
  const from = plainAddress(req.socket.remoteAddress ?? "");
  if (!networkKind(from)) {
    req.socket.destroy();
    return;
  }
  const host = req.headers.host;
  if (!allowedPhoneHost(host)) {
    refuse(res, 421, "Open Strategy Lab with the address shown in its Settings.");
    return;
  }
  const path = safePath(req.url ?? "/");
  if (!path) {
    refuse(res, 404, "Not found");
    return;
  }

  const headers: http.OutgoingHttpHeaders = {};
  for (const [k, v] of Object.entries(req.headers)) {
    const key = k.toLowerCase();
    if (HOP_HEADERS.has(key)) continue;
    if (key.startsWith("x-forwarded-") || key === "forwarded" || key === "x-real-ip") continue;
    if (key.startsWith("x-strategy-lab-")) continue;
    headers[key] = v;
  }
  headers["x-forwarded-for"] = from;
  headers["x-forwarded-host"] = host!;
  headers["x-forwarded-proto"] = "http";
  headers[PHONE_HEADER] = shared.secret;

  const port = appPort();
  const upstream = http.request(
    { host: "127.0.0.1", port, method: req.method, path, headers },
    (up) => {
      const out: http.OutgoingHttpHeaders = {};
      for (const [k, v] of Object.entries(up.headers)) {
        if (HOP_HEADERS.has(k.toLowerCase())) continue;
        out[k] = v;
      }
      if (typeof out.location === "string")
        out.location = rewriteLocation(out.location, port, `http://${host}`);
      out["x-frame-options"] = "DENY";
      out["referrer-policy"] = "same-origin";
      res.writeHead(up.statusCode ?? 502, up.statusMessage, out);
      up.pipe(res);
    },
  );
  upstream.on("error", () => {
    if (!res.headersSent)
      refuse(res, 502, "Strategy Lab isn't answering on this computer right now.");
    else res.destroy();
  });
  req.on("aborted", () => upstream.destroy());
  res.on("close", () => upstream.destroy());
  req.pipe(upstream);
}

function stop(): Promise<void> {
  const server = shared.server;
  shared.server = null;
  shared.status = { state: "off", port: null, error: null };
  if (!server) return Promise.resolve();
  return new Promise((resolve) => {
    server.close(() => resolve());
    server.closeAllConnections();
  });
}

function listen(port: number, host: string): Promise<NodeJS.ErrnoException | null> {
  return new Promise((resolve) => {
    const server = http.createServer(handle);
    server.headersTimeout = 20_000;
    server.requestTimeout = 0; // live price streams stay open
    server.once("error", (e: NodeJS.ErrnoException) => resolve(e));
    server.listen({ port, host, ...(host === "::" ? { ipv6Only: false } : {}) }, () => {
      shared.server = server;
      shared.status = { state: "on", port, error: null };
      resolve(null);
    });
  });
}

async function start(port: number): Promise<void> {
  // "::" listens on every network, IPv4 and IPv6; handle() decides who gets in.
  // Computers without IPv6 fall back to every IPv4 network.
  let e = await listen(port, "::");
  if (e && (e.code === "EAFNOSUPPORT" || e.code === "EADDRNOTAVAIL"))
    e = await listen(port, "0.0.0.0");
  if (!e) return;
  shared.server = null;
  shared.status = {
    state: "error",
    port,
    error:
      e.code === "EADDRINUSE"
        ? `Port ${port} is already used by another program. Pick another port.`
        : e.message,
  };
}

let applying: Promise<void> = Promise.resolve();

/** Open, move or close the phone port to match the settings. */
export function applyPhoneSettings(want: { on: boolean; port: number }): Promise<void> {
  applying = applying.then(async () => {
    const cur = shared.status;
    shared.wanted = want;
    if (!want.on) {
      if (cur.state !== "off") await stop();
      return;
    }
    if (cur.state === "on" && cur.port === want.port) return;
    await stop();
    if (want.port === appPort()) {
      shared.status = {
        state: "error",
        port: want.port,
        error: `Port ${want.port} is the app's own port. Pick another one.`,
      };
      return;
    }
    await start(want.port);
  });
  return applying;
}

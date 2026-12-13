// Live checks for every key and service Strategy Lab uses. Each returns
// { ok: true | false | null, detail } where null means "couldn't tell" (no
// network, service down): the wizard then lets you keep the value anyway.
// Secrets are only ever sent to the service they belong to.

import { connect } from "node:net";

const TIMEOUT_MS = 15_000;

async function request(fetchImpl, url, init = {}) {
  try {
    const res = await fetchImpl(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
    let body = null;
    const text = await res.text();
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
    return { status: res.status, body };
  } catch (err) {
    return { status: 0, error: err instanceof Error ? err.message : String(err) };
  }
}

const offline = (what, r) => ({
  ok: null,
  detail: `couldn't reach ${what} (${r.error ?? `HTTP ${r.status}`}). Check your internet connection.`,
});

/** Is something listening on host:port? Used before the MongoDB driver is installed. */
export function portOpen(host, port, timeoutMs = 2000) {
  return new Promise((resolve) => {
    const sock = connect({ host, port });
    const done = (v) => {
      sock.destroy();
      resolve(v);
    };
    sock.setTimeout(timeoutMs, () => done(false));
    sock.once("connect", () => done(true));
    sock.once("error", () => done(false));
  });
}

/** Host and port of a mongodb:// URI (first host only), or null for mongodb+srv. */
export function mongoHostPort(uri) {
  const m = /^mongodb:\/\/(?:[^@/]*@)?([^/:,?]+)(?::(\d+))?/.exec(uri ?? "");
  return m ? { host: m[1], port: Number(m[2] ?? 27017) } : null;
}

/**
 * Ping MongoDB with the driver from node_modules. `loadDriver` returns the
 * mongodb module (or throws if it isn't installed yet).
 */
export async function checkMongo(uri, dbName, loadDriver) {
  if (!/^mongodb(\+srv)?:\/\//.test(uri ?? "")) {
    return { ok: false, detail: "it must start with mongodb:// or mongodb+srv://" };
  }
  let driver;
  try {
    driver = await loadDriver();
  } catch {
    const hp = mongoHostPort(uri);
    if (!hp) return { ok: null, detail: "packages aren't installed yet, so it can't be tested" };
    return (await portOpen(hp.host, hp.port))
      ? { ok: true, detail: `something is answering on ${hp.host}:${hp.port}` }
      : { ok: false, detail: `nothing is answering on ${hp.host}:${hp.port}` };
  }
  const client = new driver.MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
  try {
    await client.connect();
    const db = client.db(dbName || "strategy_lab");
    const info = await db.admin().command({ buildInfo: 1 });
    const hello = await db.admin().command({ hello: 1 });
    const rs = hello.setName ? `replica set "${hello.setName}"` : "single server";
    return {
      ok: true,
      detail: `MongoDB ${info.version}, ${rs}`,
      replicaSet: Boolean(hello.setName),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/auth/i.test(msg)) return { ok: false, detail: "the user name or password was refused" };
    return { ok: false, detail: msg.split("\n")[0] };
  } finally {
    await client.close().catch(() => {});
  }
}

/**
 * GitHub OAuth app: trade a made-up sign-in code. GitHub answers
 * "bad_verification_code" when the ID and secret are right and
 * "incorrect_client_credentials" when they aren't.
 */
export async function checkGitHubOAuth(clientId, clientSecret, fetchImpl = fetch) {
  const r = await request(fetchImpl, "https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      code: "strategy-lab-setup-check",
    }),
  });
  if (r.status === 0) return offline("GitHub", r);
  const error = typeof r.body === "object" && r.body ? r.body.error : undefined;
  if (error === "bad_verification_code")
    return { ok: true, detail: "GitHub accepted the client ID and secret" };
  if (error === "incorrect_client_credentials")
    return { ok: false, detail: "GitHub doesn't recognise that client ID and secret pair" };
  return { ok: null, detail: `GitHub gave an unexpected answer (${error ?? `HTTP ${r.status}`})` };
}

/**
 * Google OAuth client: trade a made-up sign-in code. Google answers
 * "invalid_grant" when the ID and secret are right (only the code is wrong) and
 * "invalid_client" when they aren't.
 */
export async function checkGoogleOAuth(clientId, clientSecret, fetchImpl = fetch) {
  if (!/\.apps\.googleusercontent\.com$/.test(clientId ?? ""))
    return { ok: false, detail: "a Google client ID ends in .apps.googleusercontent.com" };
  const r = await request(fetchImpl, "https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      code: "strategy-lab-setup-check",
      grant_type: "authorization_code",
      redirect_uri: "http://localhost:3000/api/auth/callback/google",
    }).toString(),
  });
  if (r.status === 0) return offline("Google", r);
  const error = typeof r.body === "object" && r.body ? r.body.error : undefined;
  if (error === "invalid_grant")
    return { ok: true, detail: "Google accepted the client ID and secret" };
  if (error === "invalid_client" || error === "unauthorized_client")
    return { ok: false, detail: "Google doesn't recognise that client ID and secret pair" };
  return { ok: null, detail: `Google gave an unexpected answer (${error ?? `HTTP ${r.status}`})` };
}

export async function checkGitHubLogin(login, fetchImpl = fetch) {
  if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(login ?? ""))
    return { ok: false, detail: "that isn't a valid GitHub user name" };
  const r = await request(fetchImpl, `https://api.github.com/users/${encodeURIComponent(login)}`, {
    headers: { Accept: "application/vnd.github+json", "User-Agent": "strategy-lab-setup" },
  });
  if (r.status === 200) return { ok: true, detail: `found ${r.body?.name || login} on GitHub` };
  if (r.status === 404) return { ok: false, detail: "GitHub has no user with that name" };
  return offline("GitHub", r);
}

/** Alpaca paper trading keys: read the paper account (read-only). */
export async function checkAlpaca(keyId, secret, fetchImpl = fetch) {
  const r = await request(fetchImpl, "https://paper-api.alpaca.markets/v2/account", {
    headers: { "APCA-API-KEY-ID": keyId, "APCA-API-SECRET-KEY": secret },
  });
  if (r.status === 200) {
    return { ok: true, detail: `paper account ${r.body?.status ?? "found"}` };
  }
  if (r.status === 401 || r.status === 403) {
    return {
      ok: false,
      detail:
        "Alpaca refused the keys. Make sure they're from the Paper Trading account (not Live), and that the secret was copied whole.",
    };
  }
  return offline("Alpaca", r);
}

export async function checkTiingo(token, fetchImpl = fetch) {
  const r = await request(
    fetchImpl,
    `https://api.tiingo.com/api/test?token=${encodeURIComponent(token)}`,
    { headers: { "Content-Type": "application/json" } },
  );
  if (r.status === 200) return { ok: true, detail: "Tiingo accepted the token" };
  if (r.status === 401 || r.status === 403)
    return { ok: false, detail: "Tiingo refused the token" };
  return offline("Tiingo", r);
}

/** The SEC only needs a real-looking address; nothing is sent from here. */
export function checkEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email ?? "")
    ? { ok: true, detail: "looks like an email address" }
    : { ok: false, detail: "that doesn't look like an email address" };
}

export async function checkFinnhub(key, fetchImpl = fetch) {
  const r = await request(
    fetchImpl,
    `https://finnhub.io/api/v1/quote?symbol=SPY&token=${encodeURIComponent(key)}`,
  );
  if (r.status === 200) return { ok: true, detail: "Finnhub accepted the key" };
  if (r.status === 401 || r.status === 403) return { ok: false, detail: "Finnhub refused the key" };
  return offline("Finnhub", r);
}

export async function checkCongressGov(key, fetchImpl = fetch) {
  const r = await request(
    fetchImpl,
    `https://api.congress.gov/v3/member?limit=1&format=json&api_key=${encodeURIComponent(key)}`,
  );
  if (r.status === 200) return { ok: true, detail: "Congress.gov accepted the key" };
  if (r.status === 401 || r.status === 403)
    return { ok: false, detail: "api.data.gov refused the key (new keys can take a few minutes)" };
  return offline("Congress.gov", r);
}

export async function checkAnthropic(key, fetchImpl = fetch) {
  const r = await request(fetchImpl, "https://api.anthropic.com/v1/models?limit=1", {
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01" },
  });
  if (r.status === 200) return { ok: true, detail: "Anthropic accepted the key" };
  if (r.status === 401 || r.status === 403)
    return { ok: false, detail: "Anthropic refused the key" };
  return offline("Anthropic", r);
}

/** Ollama: is it running, and which models are pulled? */
export async function checkOllama(host, fetchImpl = fetch) {
  const base = (host || "http://localhost:11434").replace(/\/$/, "");
  const r = await request(fetchImpl, `${base}/api/tags`);
  if (r.status === 200 && Array.isArray(r.body?.models)) {
    const models = r.body.models.map((m) => m.name);
    return {
      ok: true,
      models,
      detail: models.length ? `running, models: ${models.join(", ")}` : "running, no models yet",
    };
  }
  return { ok: false, models: [], detail: `not answering at ${base}` };
}

/**
 * Which model to pull for this much memory. Keep in step with
 * suggestedModel() in apps/web/src/lib/ai/ollama.ts.
 */
export function suggestedModel(memoryGb) {
  if (memoryGb >= 48)
    return { name: "qwen4", size: "about 36 GB", why: "the best local model for Ask AI" };
  if (memoryGb >= 24) return { name: "gemma4:26b", why: "a strong mid-size model for 24 to 47 GB" };
  if (memoryGb >= 16) return { name: "gemma4:12b", why: "the best fit for 16 GB" };
  return { name: "gemma4:e4b", why: "small enough for 8 GB; answers are simpler" };
}

/** Node major version from process.version-style strings. */
export function nodeMajor(version = process.version) {
  return Number(/^v?(\d+)/.exec(version)?.[1] ?? 0);
}

import { getAppSettings, redeemPairingCode } from "@strategy-lab/db";
import { encode } from "next-auth/jwt";
import { getDb } from "@/lib/db";
import { getWebEnv } from "@/env";
import { forgetPhoneAccessCache, viaPhone } from "@/lib/phone/session";

export const dynamic = "force-dynamic";

/** Same as the sign-in session's own length (auth.ts). */
const MAX_AGE = 7 * 24 * 60 * 60;

function page(title: string, text: string, status = 400) {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<style>body{font:17px -apple-system,system-ui,sans-serif;margin:0;min-height:100vh;display:grid;place-items:center;background:#f5f5f7;color:#1d1d1f}main{max-width:340px;padding:24px;text-align:center}h1{font-size:22px}p{color:#6e6e73;line-height:1.45}@media (prefers-color-scheme:dark){body{background:#000;color:#f5f5f7}p{color:#a1a1a6}}</style></head>
<body><main><h1>${title}</h1><p>${text}</p></main></body></html>`;
  return new Response(html, {
    status,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}

/**
 * Where the QR code from Settings > Use on your phone leads. The code works
 * once, for five minutes, and only through the phone port. It signs this phone
 * in, the same as a normal sign-in, marked as a phone so "Sign out every
 * phone" can end it.
 */
export async function GET(req: Request) {
  if (!viaPhone(req.headers))
    return page("Open this on your phone", "Scan the QR code with your phone's camera instead.");
  const code = new URL(req.url).searchParams.get("code") ?? "";
  const db = getDb();
  const used = await redeemPairingCode(db, code);
  if (!used)
    return page(
      "That code has expired",
      "Codes work once, for five minutes. On your computer, open Settings &gt; Use on your phone and show a new code.",
    );
  const { phone } = await getAppSettings(db);
  forgetPhoneAccessCache();
  const secure = req.headers.get("x-forwarded-proto") === "https";
  const name = `${secure ? "__Secure-" : ""}authjs.session-token`;
  const token = await encode({
    token: { name: used.name, sub: "phone", phone: true, pairGen: phone.pairGen },
    secret: getWebEnv().AUTH_SECRET,
    salt: name,
    maxAge: MAX_AGE,
  });
  const cookie = [
    `${name}=${token}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${MAX_AGE}`,
    ...(secure ? ["Secure"] : []),
  ].join("; ");
  return new Response(null, {
    status: 303,
    headers: { location: "/today?paired=1", "set-cookie": cookie, "cache-control": "no-store" },
  });
}

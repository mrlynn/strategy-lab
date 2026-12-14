import { timingSafeEqual } from "node:crypto";
import { getAppSettings, getDb } from "@strategy-lab/db";
import { PHONE_HEADER, phoneSecret } from "./gateway";

/** Whether a request came in through the phone port (see gateway.ts). */
export function viaPhone(headers: Headers): boolean {
  const got = headers.get(PHONE_HEADER) ?? "";
  const want = phoneSecret();
  if (got.length !== want.length) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(want));
}

let cache: { at: number; gen: number; on: boolean } | null = null;

/** The current "Sign out every phone" number, and whether phone access is on (cached briefly). */
export async function phoneAccess(): Promise<{ gen: number; on: boolean }> {
  if (cache && Date.now() - cache.at < 5_000) return cache;
  const { phone } = await getAppSettings(getDb());
  cache = { at: Date.now(), gen: phone.pairGen, on: phone.on };
  return cache;
}

export function forgetPhoneAccessCache(): void {
  cache = null;
}

/** Phone sign-ins carry this: when the number moves on, they stop working. */
export interface PhoneClaim {
  phone: true;
  pairGen: number;
}

import "server-only";
import { getAppSettings } from "@strategy-lab/db";
import { DEFAULT_SETTINGS, type AppSettings } from "@strategy-lab/shared";
import { getDb } from "./db";

/** The saved settings, or the defaults if the database can't be reached. */
export async function loadSettings(): Promise<AppSettings> {
  try {
    return await getAppSettings(getDb());
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export type KeyName =
  "alpaca" | "tiingo" | "sec" | "finnhub" | "auth" | "password" | "google" | "github";

export interface KeyStatus {
  name: KeyName;
  label: string;
  /** The .env.local names, for the "how to set it" hint. */
  vars: string[];
  set: boolean;
  needed: "required" | "optional";
  usedFor: string;
}

const has = (v: string | undefined) => Boolean(v && v.trim());

/**
 * Which keys are set in .env.local: yes or no only. The values never leave
 * the server and never go in the database.
 */
export function keyStatuses(env: NodeJS.ProcessEnv = process.env): KeyStatus[] {
  return [
    {
      name: "alpaca",
      label: "Alpaca market data",
      vars: ["ALPACA_API_KEY_ID", "ALPACA_API_SECRET_KEY"],
      set:
        has(env.ALPACA_API_KEY_ID) &&
        (has(env.ALPACA_API_SECRET_KEY) || has(env.ALPACA_API_SECRET)),
      needed: "required",
      usedFor: "Daily prices, live ticker prices, the stock search list and news headlines",
    },
    {
      name: "sec",
      label: "SEC contact email",
      vars: ["SEC_CONTACT_EMAIL"],
      set: Boolean(env.SEC_CONTACT_EMAIL?.includes("@")),
      needed: "optional",
      usedFor: "Company filings and insiders' trades from the SEC",
    },
    {
      name: "finnhub",
      label: "Finnhub",
      vars: ["FINNHUB_API_KEY"],
      set: has(env.FINNHUB_API_KEY),
      needed: "optional",
      usedFor: "About a year of extra headlines per stock, and a backup for live ticker prices",
    },
    {
      name: "tiingo",
      label: "Tiingo",
      vars: ["TIINGO_API_TOKEN"],
      set: has(env.TIINGO_API_TOKEN),
      needed: "optional",
      usedFor: "A second opinion when checking downloaded prices",
    },
    {
      name: "auth",
      label: "Sign-in secret",
      vars: ["AUTH_SECRET"],
      set: has(env.AUTH_SECRET),
      needed: "required",
      usedFor: "Keeps your sign-in cookie safe",
    },
    {
      name: "password",
      label: "Password sign-in",
      vars: ["APP_USERNAME", "APP_PASSWORD_HASH"],
      set: has(env.APP_USERNAME) && has(env.APP_PASSWORD_HASH),
      needed: "optional",
      usedFor:
        "Signing in with a user name and password (set it with npm run password). You need at least one way to sign in",
    },
    {
      name: "google",
      label: "Google sign-in",
      vars: ["AUTH_GOOGLE_ID", "AUTH_GOOGLE_SECRET", "ALLOWED_GOOGLE_EMAIL"],
      set: has(env.AUTH_GOOGLE_ID) && has(env.AUTH_GOOGLE_SECRET) && has(env.ALLOWED_GOOGLE_EMAIL),
      needed: "optional",
      usedFor: "Signing in with your Google account. You need at least one way to sign in",
    },
    {
      name: "github",
      label: "GitHub sign-in",
      vars: ["AUTH_GITHUB_ID", "AUTH_GITHUB_SECRET", "ALLOWED_GITHUB_LOGIN"],
      set: has(env.AUTH_GITHUB_ID) && has(env.AUTH_GITHUB_SECRET) && has(env.ALLOWED_GITHUB_LOGIN),
      needed: "optional",
      usedFor: "Signing in with your GitHub account. You need at least one way to sign in",
    },
  ];
}

export function keyStatus(name: KeyName): KeyStatus {
  return keyStatuses().find((k) => k.name === name)!;
}

export { appearanceCss } from "./appearance";

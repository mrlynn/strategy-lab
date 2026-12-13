import { getDbEnv, parseEnv } from "@strategy-lab/db";
import { z } from "zod";

const optional = z
  .string()
  .optional()
  .transform((v) => (v && v.trim() ? v.trim() : undefined));

const webEnvSchema = z
  .object({
    AUTH_SECRET: z.string().min(32, "AUTH_SECRET must be at least 32 characters"),
    // Each way to sign in is on only when its settings are filled in. At least one is needed.
    AUTH_GITHUB_ID: optional,
    AUTH_GITHUB_SECRET: optional,
    ALLOWED_GITHUB_LOGIN: optional,
    AUTH_GOOGLE_ID: optional,
    AUTH_GOOGLE_SECRET: optional,
    /** One Google email, or several separated by commas. */
    ALLOWED_GOOGLE_EMAIL: optional,
    APP_USERNAME: optional,
    /** Made by `npm run password`; never the password itself. */
    APP_PASSWORD_HASH: optional,
  })
  .superRefine((env, ctx) => {
    const groups: [string, (keyof typeof env)[]][] = [
      ["GitHub", ["AUTH_GITHUB_ID", "AUTH_GITHUB_SECRET", "ALLOWED_GITHUB_LOGIN"]],
      ["Google", ["AUTH_GOOGLE_ID", "AUTH_GOOGLE_SECRET", "ALLOWED_GOOGLE_EMAIL"]],
      ["Password", ["APP_USERNAME", "APP_PASSWORD_HASH"]],
    ];
    let complete = 0;
    for (const [name, keys] of groups) {
      const missing = keys.filter((k) => !env[k]);
      if (missing.length === 0) complete++;
      else if (missing.length < keys.length)
        ctx.addIssue({
          code: "custom",
          path: missing.slice(0, 1),
          message: `${name} sign-in is half set up: also set ${missing.join(", ")} (or clear the others)`,
        });
    }
    if (complete === 0)
      ctx.addIssue({
        code: "custom",
        message:
          "No way to sign in is set up. Run `npm run password` for a user name and password, or `npm run setup`.",
      });
  });

export type WebEnv = z.infer<typeof webEnvSchema>;

/** Check the web app's own settings (not the database ones). Throws a readable error. */
export function parseWebEnv(source: Record<string, string | undefined> = process.env): WebEnv {
  return parseEnv(webEnvSchema, source as NodeJS.ProcessEnv);
}

let cached: WebEnv | undefined;

/** Validates web and database settings. Never import this from a client component. */
export function getWebEnv(): WebEnv {
  if (!cached) {
    getDbEnv();
    cached = parseWebEnv();
  }
  return cached;
}

export type SignInMethod = "password" | "google" | "github";

/** The ways to sign in that are fully set up, in the order the sign-in page shows them. */
export function signInMethods(env: WebEnv = getWebEnv()): SignInMethod[] {
  const out: SignInMethod[] = [];
  if (env.APP_USERNAME && env.APP_PASSWORD_HASH) out.push("password");
  if (env.AUTH_GOOGLE_ID && env.AUTH_GOOGLE_SECRET && env.ALLOWED_GOOGLE_EMAIL) out.push("google");
  if (env.AUTH_GITHUB_ID && env.AUTH_GITHUB_SECRET && env.ALLOWED_GITHUB_LOGIN) out.push("github");
  return out;
}

/** Parse a comma-separated list of emails, lower-cased. */
export function emailList(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

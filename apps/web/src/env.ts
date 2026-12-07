import { getDbEnv, parseEnv } from "@strategy-lab/db";
import { z } from "zod";

const webEnvSchema = z.object({
  AUTH_SECRET: z.string().min(32, "AUTH_SECRET must be at least 32 characters"),
  AUTH_GITHUB_ID: z.string().min(1, "AUTH_GITHUB_ID is required"),
  AUTH_GITHUB_SECRET: z.string().min(1, "AUTH_GITHUB_SECRET is required"),
  ALLOWED_GITHUB_LOGIN: z.string().min(1, "ALLOWED_GITHUB_LOGIN is required"),
});

export type WebEnv = z.infer<typeof webEnvSchema>;

let cached: WebEnv | undefined;

/** Validates web and database settings. Never import this from a client component. */
export function getWebEnv(): WebEnv {
  if (!cached) {
    getDbEnv();
    cached = parseEnv(webEnvSchema);
  }
  return cached;
}

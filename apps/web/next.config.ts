import { existsSync } from "node:fs";
import { resolve } from "node:path";
import type { NextConfig } from "next";

// Secrets live in one .env.local at the repo root, shared with the worker.
// Variables already set in the environment (or in apps/web/.env.local) win.
for (const name of [".env.local", ".env"]) {
  const file = resolve(process.cwd(), "../..", name);
  if (existsSync(file)) process.loadEnvFile(file);
}

const nextConfig: NextConfig = {
  transpilePackages: ["@strategy-lab/db", "@strategy-lab/shared", "@strategy-lab/engine"],
  serverExternalPackages: ["mongodb", "unpdf"],
  poweredByHeader: false,
};

export default nextConfig;

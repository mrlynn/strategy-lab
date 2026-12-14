import { existsSync } from "node:fs";
import { hostname, networkInterfaces } from "node:os";
import { resolve } from "node:path";
import type { NextConfig } from "next";

// Secrets live in one .env.local at the repo root, shared with the worker.
// Variables already set in the environment (or in apps/web/.env.local) win.
for (const name of [".env.local", ".env"]) {
  const file = resolve(process.cwd(), "../..", name);
  if (existsSync(file)) process.loadEnvFile(file);
}

/**
 * `npm run dev` only: let a phone paired through Settings > Use on your phone
 * load the development scripts too (the desktop app and `npm start` don't
 * need this). This computer's own network addresses and names, nothing else.
 */
function phoneDevOrigins(): string[] {
  const out = new Set<string>(["*.ts.net", "*.local"]);
  const name = hostname().toLowerCase();
  if (/^[a-z0-9-]+$/.test(name)) out.add(name);
  for (const list of Object.values(networkInterfaces()))
    for (const nic of list ?? []) if (!nic.internal && nic.family === "IPv4") out.add(nic.address);
  return [...out];
}

const nextConfig: NextConfig = {
  allowedDevOrigins: phoneDevOrigins(),
  transpilePackages: ["@strategy-lab/db", "@strategy-lab/shared", "@strategy-lab/engine"],
  serverExternalPackages: ["mongodb", "unpdf"],
  poweredByHeader: false,
};

export default nextConfig;

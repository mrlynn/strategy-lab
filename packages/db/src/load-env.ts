import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

/**
 * Load .env.local and .env from the repo root, if present, without overriding
 * variables already set in the environment. Used by the worker and scripts;
 * the web app loads the same files in next.config.ts. Kept out of the
 * package index so Next.js never bundles filesystem access.
 */
export function loadRootEnv(startDir: string = process.cwd()): void {
  const root = findRepoRoot(startDir);
  if (!root) return;
  for (const name of [".env.local", ".env"]) {
    const file = join(root, name);
    if (existsSync(file)) process.loadEnvFile(file);
  }
}

function findRepoRoot(startDir: string): string | undefined {
  let dir = resolve(startDir);
  for (;;) {
    if (existsSync(join(dir, ".nvmrc")) && existsSync(join(dir, "package.json"))) return dir;
    const parent = dirname(dir);
    if (parent === dir) return undefined;
    dir = parent;
  }
}

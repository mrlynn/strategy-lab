/**
 * Strategy Lab as an MCP server, so Claude Desktop, Claude Code or another
 * assistant can look things up in the app and queue backtests. It talks MCP
 * over stdin/stdout and reads the same MongoDB the app uses.
 *
 *   npm run --silent mcp
 *
 * Setup for Claude Desktop and Claude Code: docs/setup/claude-mcp.md.
 * Read-only apart from queueing backtests and price downloads; it never
 * places orders.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// stdout carries the protocol: anything else printed there would break it.
console.log = console.error;
console.info = console.error;
console.debug = console.error;

const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const { loadRootEnv } = await import("../../../packages/db/src/load-env.ts");
// Assistants start this from any folder, so find .env.local from the repo, not the cwd.
loadRootEnv(root);

const { StdioServerTransport } = await import("@modelcontextprotocol/sdk/server/stdio.js");
const { createServer } = await import("../src/lib/mcp/server.ts");
const { closeMongo } = await import("@strategy-lab/db");

const version =
  (JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { version?: string }).version ??
  "0.0.0";

const server = createServer(version);
let closing = false;
async function shutdown() {
  if (closing) return;
  closing = true;
  await server.close().catch(() => {});
  await closeMongo().catch(() => {});
  process.exit(0);
}
process.stdin.on("close", shutdown);
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

await server.connect(new StdioServerTransport());
console.error("Strategy Lab MCP server ready (stdio).");

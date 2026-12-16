import "server-only";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { callMcpTool, mcpTools } from "./tools";

/** Read by the assistant when it connects: how to use these tools well. */
export const INSTRUCTIONS = `Strategy Lab is a personal app on this computer for testing stock-trading rules on past prices, tracking what the person owns, and following the market. These tools read its data and can queue a backtest. They cannot place trades, move money, or change or delete anything the person saved.

How to answer with them:
- The person is learning about investing. Explain any finance term in plain words the first time you use it (for example "drawdown: the biggest fall from a high point").
- Use only numbers the tools return; don't work out new totals yourself when a tool already gives one. Lines start with ids like [F3]: those are just fact numbers, you don't need to quote them.
- Results about the past are not forecasts. Don't tell the person to buy or sell; say what the numbers show and what to look at next.
- "Later test period" (out-of-sample) is the stretch a rule wasn't tuned on. If a rule did well early but not there, say it probably got lucky (overfitting).
- Each result ends with links that open the same view in Strategy Lab; offer them.
- Amounts the person owns may read "(hidden)" when they chose to keep dollar amounts off cloud AI.`;

export function createServer(version: string): Server {
  const server = new Server(
    { name: "strategy-lab", title: "Strategy Lab", version },
    { capabilities: { tools: {} }, instructions: INSTRUCTIONS },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: mcpTools().map((t) => ({
      name: t.name,
      title: t.title,
      description: t.description,
      inputSchema: t.inputSchema as { type: "object" },
      annotations: {
        title: t.title,
        readOnlyHint: t.readOnly,
        destructiveHint: false,
        idempotentHint: t.readOnly,
        // Only this app's own database and the market data it already uses.
        openWorldHint: false,
      },
    })),
  }));

  server.setRequestHandler(CallToolRequestSchema, async (req) => {
    const out = await callMcpTool(req.params.name, req.params.arguments ?? {});
    return { content: [{ type: "text", text: out.text }], isError: out.isError };
  });

  return server;
}

import { describe, expect, it } from "vitest";
import {
  claudeCodeCommand,
  desktopConfigPath,
  mergeDesktopConfig,
  serverEntry,
} from "./mcp-config.mjs";

describe("mcp-config", () => {
  it("finds Claude Desktop's settings file on each system", () => {
    expect(desktopConfigPath("darwin", {}, "/Users/me")).toBe(
      "/Users/me/Library/Application Support/Claude/claude_desktop_config.json",
    );
    expect(desktopConfigPath("linux", {}, "/home/me")).toBe(
      "/home/me/.config/Claude/claude_desktop_config.json",
    );
  });

  it("uses full paths so Claude Desktop can start it without a shell PATH", () => {
    const e = serverEntry({
      repo: "/Users/me/code/strategy-lab",
      nodeBin: "/opt/homebrew/bin",
      platform: "darwin",
    });
    expect(e).toEqual({
      command: "/opt/homebrew/bin/npm",
      args: ["run", "--silent", "--prefix", "/Users/me/code/strategy-lab", "mcp"],
      env: { PATH: "/opt/homebrew/bin:/usr/bin:/bin" },
    });
  });

  it("adds the entry and keeps other servers and settings", () => {
    const entry = { command: "npm", args: ["run", "mcp"], env: { PATH: "/x" } };
    const before = JSON.stringify({ theme: "dark", mcpServers: { other: { command: "o" } } });
    const after = JSON.parse(mergeDesktopConfig(before, entry));
    expect(after.theme).toBe("dark");
    expect(after.mcpServers.other).toEqual({ command: "o" });
    expect(after.mcpServers["strategy-lab"]).toEqual(entry);
    expect(JSON.parse(mergeDesktopConfig("", entry)).mcpServers["strategy-lab"]).toEqual(entry);
    expect(() => mergeDesktopConfig("[1]", entry)).toThrow(/isn't a JSON object/);
    expect(() => mergeDesktopConfig("{oops", entry)).toThrow();
  });

  it("quotes paths with spaces in the Claude Code command", () => {
    const e = serverEntry({
      repo: "/Users/me/my code/strategy-lab",
      nodeBin: "/usr/local/bin",
      platform: "darwin",
    });
    expect(claudeCodeCommand(e)).toBe(
      "claude mcp add --scope user strategy-lab -e PATH=/usr/local/bin:/usr/bin:/bin -- /usr/local/bin/npm run --silent --prefix '/Users/me/my code/strategy-lab' mcp",
    );
  });
});

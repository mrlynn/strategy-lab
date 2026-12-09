/** Pure parsing of a model answer into blocks, shared by the chat UI and tests. */

export type Block =
  | { kind: "p" | "ul"; lines: string[] }
  | { kind: "table"; header: string[]; rows: string[][] }
  | { kind: "chart"; id: string };

const CHART = /\[chart:?\s*(D\d+)\]/gi;

const cells = (line: string) =>
  line
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());

/** Splits the answer into paragraphs, "- " bullet lists and markdown tables. */
export function answerBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  let table: string[] = [];
  const flushTable = () => {
    if (!table.length) return;
    const rows = table.filter((l) => !/^\|?\s*:?-{2,}/.test(l)).map(cells);
    if (rows.length) blocks.push({ kind: "table", header: rows[0]!, rows: rows.slice(1) });
    table = [];
  };
  for (const raw of text.replace(/^#+\s*/gm, "").split("\n")) {
    let line = raw.trim();
    if (line.startsWith("|")) {
      table.push(line);
      continue;
    }
    flushTable();
    // [chart D3] places a chart after the text around it.
    const charts = [...line.matchAll(CHART)].map((m) => m[1]!.toUpperCase());
    const rest = charts.length ? line.replace(CHART, "").trim() : line;
    if (charts.length && !rest) {
      for (const id of charts) blocks.push({ kind: "chart", id });
      continue;
    }
    line = rest;
    if (!line) {
      blocks.push({ kind: "p", lines: [] });
      continue;
    }
    const bullet = /^([-*•]|\d+\.)\s+/.test(line);
    const content = line.replace(/^([-*•]|\d+\.)\s+/, "");
    const kind = bullet ? "ul" : "p";
    const last = blocks[blocks.length - 1];
    if (last && last.kind === kind && last.lines.length) last.lines.push(content);
    else blocks.push({ kind, lines: [content] });
    for (const id of charts) blocks.push({ kind: "chart", id });
  }
  flushTable();
  return blocks.filter((b) =>
    b.kind === "chart"
      ? true
      : b.kind === "table"
        ? b.rows.length || b.header.length
        : b.lines.length,
  );
}

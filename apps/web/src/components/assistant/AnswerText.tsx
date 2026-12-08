"use client";

import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import type { Fact } from "@strategy-lab/shared";
import { Fragment } from "react";

const CITE = /\[(F\d+(?:\s*[,;]\s*F\d+)*)\]|\*\*([^*]+)\*\*/g;

/** One fact id as a small chip that shows the fact on hover. */
function Cite({ id, fact }: { id: string; fact?: Fact }) {
  const chip = (
    <Chip
      component="span"
      label={id}
      size="small"
      variant="outlined"
      color={fact ? "primary" : "warning"}
      sx={{ height: 18, fontSize: 11, mx: 0.25, verticalAlign: "text-bottom", cursor: "help" }}
    />
  );
  return (
    <Tooltip
      arrow
      title={
        fact ? (
          <Box sx={{ p: 0.5, maxWidth: 360 }}>
            <Typography variant="caption" sx={{ display: "block", opacity: 0.8 }}>
              {fact.label}
            </Typography>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              {fact.value}
            </Typography>
            {fact.hint && (
              <Typography variant="caption" sx={{ display: "block", mt: 0.5, opacity: 0.85 }}>
                {fact.hint}
              </Typography>
            )}
          </Box>
        ) : (
          "The answer cites a fact that doesn't exist. Treat this part with suspicion."
        )
      }
    >
      {chip}
    </Tooltip>
  );
}

function Inline({ text, facts }: { text: string; facts: Map<string, Fact> }) {
  const parts: React.ReactNode[] = [];
  let at = 0;
  for (const m of text.matchAll(CITE)) {
    if (m.index > at) parts.push(text.slice(at, m.index));
    if (m[1])
      for (const id of m[1].split(/\s*[,;]\s*/))
        parts.push(<Cite key={`${m.index}-${id}`} id={id} fact={facts.get(id)} />);
    else parts.push(<strong key={m.index}>{m[2]}</strong>);
    at = m.index + m[0].length;
  }
  if (at < text.length) parts.push(text.slice(at));
  return <>{parts}</>;
}

/** The model's answer: paragraphs and "- " bullets, with fact ids as hoverable chips. */
export function AnswerText({ text, facts }: { text: string; facts: readonly Fact[] }) {
  const byId = new Map(facts.map((f) => [f.id, f]));
  const blocks: { bullets: boolean; lines: string[] }[] = [];
  for (const raw of text.replace(/^#+\s*/gm, "").split("\n")) {
    const line = raw.trim();
    if (!line) {
      blocks.push({ bullets: false, lines: [] });
      continue;
    }
    const bullet = /^([-*•]|\d+\.)\s+/.test(line);
    const content = line.replace(/^([-*•]|\d+\.)\s+/, "");
    const lastBlock = blocks[blocks.length - 1];
    if (lastBlock && lastBlock.bullets === bullet && lastBlock.lines.length)
      lastBlock.lines.push(content);
    else blocks.push({ bullets: bullet, lines: [content] });
  }
  return (
    <Box sx={{ "& p": { m: 0, mb: 1 }, "& ul": { m: 0, mb: 1, pl: 2.5 } }}>
      {blocks
        .filter((b) => b.lines.length)
        .map((b, i) =>
          b.bullets ? (
            <ul key={i}>
              {b.lines.map((l, k) => (
                <li key={k}>
                  <Typography variant="body2" component="span">
                    <Inline text={l} facts={byId} />
                  </Typography>
                </li>
              ))}
            </ul>
          ) : (
            <Typography key={i} variant="body2" component="p">
              {b.lines.map((l, k) => (
                <Fragment key={k}>
                  {k > 0 && " "}
                  <Inline text={l} facts={byId} />
                </Fragment>
              ))}
            </Typography>
          ),
        )}
    </Box>
  );
}

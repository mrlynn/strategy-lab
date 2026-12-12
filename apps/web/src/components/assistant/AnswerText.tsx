"use client";

import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Link from "@mui/material/Link";
import Paper from "@mui/material/Paper";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import type { ChartDataset, Fact } from "@strategy-lab/shared";
import NextLink from "next/link";
import { Fragment } from "react";
import { answerBlocks } from "@/lib/ai/answer-blocks";
import { AnswerChart } from "./AnswerChart";
import { stockPath } from "../quicklook/stock-links";
import { splitTickers } from "../quicklook/ticker-words";

const CITE = /\[(F\d+(?:\s*[,;]\s*F\d+)*)\]|\*\*([^*]+)\*\*/g;

/** One fact id as a small chip that shows the fact on hover. */
function Cite({ id, fact }: { id: string; fact?: Fact }) {
  const sx = { height: 18, fontSize: 11, mx: 0.25, verticalAlign: "text-bottom" } as const;
  const external = !!fact?.href && /^https?:\/\//.test(fact.href);
  const chip = fact?.href ? (
    external ? (
      <Chip
        component="a"
        href={fact.href}
        target="_blank"
        rel="noopener noreferrer"
        clickable
        label={id}
        size="small"
        variant="outlined"
        color="primary"
        sx={sx}
      />
    ) : (
      <Chip
        component={NextLink}
        href={fact.href}
        clickable
        label={id}
        size="small"
        variant="outlined"
        color="primary"
        sx={sx}
      />
    )
  ) : (
    <Chip
      component="span"
      label={id}
      size="small"
      variant="outlined"
      color={fact ? "primary" : "warning"}
      sx={{ ...sx, cursor: "help" }}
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
            {fact.href && (
              <Typography variant="caption" sx={{ display: "block", mt: 0.5, opacity: 0.85 }}>
                {external ? "Click to open the article." : "Click to see it in the app."}
              </Typography>
            )}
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

/** Tickers the facts link to (a stock page), so they're linked in the text too. */
function factTickers(facts: Map<string, Fact>): Set<string> {
  const out = new Set<string>();
  for (const f of facts.values()) {
    const m = f.href ? /^\/stocks\/([A-Z0-9.-]{2,10})(?:[#?]|$)/.exec(f.href) : null;
    if (m) out.add(decodeURIComponent(m[1]!));
  }
  return out;
}

/** Plain text with every ticker as a link: a click opens its quick look. */
function withTickers(text: string, extra: ReadonlySet<string>, key: string): React.ReactNode[] {
  return splitTickers(text, extra).map((p, i) =>
    typeof p === "string" ? (
      p
    ) : (
      <Link
        key={`${key}-${i}`}
        component={NextLink}
        href={stockPath(p.symbol)}
        prefetch={false}
        underline="hover"
        sx={{ fontWeight: 600 }}
      >
        {p.text}
      </Link>
    ),
  );
}

function Inline({
  text,
  facts,
  tickers,
}: {
  text: string;
  facts: Map<string, Fact>;
  tickers: ReadonlySet<string>;
}) {
  const parts: React.ReactNode[] = [];
  let at = 0;
  for (const m of text.matchAll(CITE)) {
    if (m.index > at) parts.push(...withTickers(text.slice(at, m.index), tickers, `t${at}`));
    if (m[1])
      for (const id of m[1].split(/\s*[,;]\s*/))
        parts.push(<Cite key={`${m.index}-${id}`} id={id} fact={facts.get(id)} />);
    else
      parts.push(
        <strong key={m.index}>
          <Inline text={m[2]!} facts={facts} tickers={tickers} />
        </strong>,
      );
    at = m.index + m[0].length;
  }
  if (at < text.length) parts.push(...withTickers(text.slice(at), tickers, `t${at}`));
  return <>{parts}</>;
}

/** The model's answer: paragraphs, bullets and small tables, with fact ids as hoverable chips. */
export function AnswerText({
  text,
  facts,
  charts,
}: {
  text: string;
  facts: readonly Fact[];
  /** Chart data by id ("D3"), for [chart D3] in the answer. */
  charts?: ReadonlyMap<string, ChartDataset>;
}) {
  const byId = new Map(facts.map((f) => [f.id, f]));
  const tickers = factTickers(byId);
  return (
    <Box sx={{ "& p": { m: 0, mb: 1 }, "& ul": { m: 0, mb: 1, pl: 2.5 } }}>
      {answerBlocks(text).map((b, i) =>
        b.kind === "chart" ? (
          charts?.get(b.id) ? (
            <AnswerChart key={i} d={charts.get(b.id)!} />
          ) : null
        ) : b.kind === "table" ? (
          <TableContainer
            key={i}
            component={Paper}
            variant="outlined"
            sx={{ mb: 1.5, maxWidth: "100%", overflowX: "auto" }}
          >
            <Table size="small">
              <TableHead>
                <TableRow>
                  {b.header.map((h, k) => (
                    <TableCell key={k} sx={{ fontWeight: 600, whiteSpace: "nowrap" }}>
                      <Inline text={h} facts={byId} tickers={tickers} />
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {b.rows.map((r, k) => (
                  <TableRow key={k}>
                    {r.map((c, j) => (
                      <TableCell key={j}>
                        <Inline text={c} facts={byId} tickers={tickers} />
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        ) : b.kind === "ul" ? (
          <ul key={i}>
            {b.lines.map((l, k) => (
              <li key={k}>
                <Typography variant="body2" component="span">
                  <Inline text={l} facts={byId} tickers={tickers} />
                </Typography>
              </li>
            ))}
          </ul>
        ) : (
          <Typography key={i} variant="body2" component="p">
            {b.lines.map((l, k) => (
              <Fragment key={k}>
                {k > 0 && " "}
                <Inline text={l} facts={byId} tickers={tickers} />
              </Fragment>
            ))}
          </Typography>
        ),
      )}
    </Box>
  );
}

"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Collapse from "@mui/material/Collapse";
import Divider from "@mui/material/Divider";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import AutoAwesome from "@mui/icons-material/AutoAwesomeOutlined";
import ExpandMore from "@mui/icons-material/ExpandMoreRounded";
import OpenInNew from "@mui/icons-material/OpenInNewRounded";
import NextLink from "next/link";
import { useState } from "react";
import { TOPIC_LABEL, type NewsKind } from "@strategy-lab/shared";
import { Term } from "@/components/Term";
import {
  HORIZON_SHORT,
  LEANING_COLOR,
  LEANING_SHORT,
  STRENGTH_LABEL,
  type NewsView,
} from "@/lib/news";
import { signedPct } from "@/lib/format";
import { newsAnchor } from "./anchor";

const LEANING_TEXT = {
  positive: "success.main",
  negative: "error.main",
  mixed: "warning.main",
  neutral: "text.secondary",
} as const;

const when = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "America/New_York",
  });

type Filter = "all" | NewsKind;

/** The news list: newest first, each item folds open to the AI's reading. */
export function NewsList({
  items,
  showSymbols = false,
  initial = 12,
  filters = true,
  emptyText = "No news in this stretch.",
  anchors = true,
}: {
  items: NewsView[];
  showSymbols?: boolean;
  initial?: number;
  filters?: boolean;
  emptyText?: string;
  /** Give each item an id that citations can link to (once per page). */
  anchors?: boolean;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [shown, setShown] = useState(initial);
  const list = filter === "all" ? items : items.filter((i) => i.kind === filter);
  const counts = {
    article: items.filter((i) => i.kind === "article").length,
    filing: items.filter((i) => i.kind === "filing").length,
    insider: items.filter((i) => i.kind === "insider").length,
  };
  return (
    <Stack spacing={1.5}>
      {filters && items.length > 0 && (
        <ToggleButtonGroup
          size="small"
          exclusive
          value={filter}
          onChange={(_, v: Filter | null) => v && setFilter(v)}
          aria-label="Show"
          sx={{ flexWrap: "wrap" }}
        >
          <ToggleButton value="all">All ({items.length})</ToggleButton>
          <ToggleButton value="article">Articles ({counts.article})</ToggleButton>
          <ToggleButton value="filing">Filings ({counts.filing})</ToggleButton>
          <ToggleButton value="insider">Insider trades ({counts.insider})</ToggleButton>
        </ToggleButtonGroup>
      )}
      {list.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          {emptyText}
        </Typography>
      ) : (
        <Stack divider={<Divider flexItem />}>
          {list.slice(0, shown).map((item) => (
            <NewsRow key={item.id} item={item} showSymbols={showSymbols} anchor={anchors} />
          ))}
        </Stack>
      )}
      {list.length > shown && (
        <Box>
          <Button size="small" onClick={() => setShown((n) => n + 20)}>
            Show more ({list.length - shown} left)
          </Button>
        </Box>
      )}
    </Stack>
  );
}

function NewsRow({
  item,
  showSymbols,
  anchor,
}: {
  item: NewsView;
  showSymbols: boolean;
  anchor: boolean;
}) {
  const [open, setOpen] = useState(false);
  const impact = item.ai?.impact;
  const canOpen = Boolean(item.ai || item.plain || item.insiderLines.length || item.teaser);
  return (
    <Box {...(anchor ? { id: newsAnchor(item.id) } : {})} sx={{ py: 1.5, scrollMarginTop: 96 }}>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: "flex-start" }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="caption" color="text.secondary" component="div">
            {when(item.publishedAt)} · {item.outlet}
            {item.formLabel && item.kind !== "insider" ? ` · ${item.formLabel}` : ""}
          </Typography>
          <Link
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            underline="hover"
            color="text.primary"
            sx={{ fontWeight: 600, display: "inline", lineHeight: 1.35 }}
          >
            {item.headline}
            <OpenInNew sx={{ fontSize: 14, ml: 0.5, verticalAlign: "-2px", opacity: 0.5 }} />
          </Link>
          <Stack direction="row" sx={{ flexWrap: "wrap", gap: 0.75, mt: 0.75 }}>
            {showSymbols &&
              item.symbols
                .slice(0, 4)
                .map((s) => (
                  <Chip
                    key={s}
                    size="small"
                    variant="outlined"
                    label={s}
                    clickable
                    component={NextLink}
                    href={`/stocks/${encodeURIComponent(s)}#news`}
                  />
                ))}
            {impact && (
              <Chip
                size="small"
                color={LEANING_COLOR[impact.leaning]}
                label={`${LEANING_SHORT[impact.leaning]}${
                  impact.leaning === "neutral" ? "" : ` · ${STRENGTH_LABEL[impact.strength]}`
                }`}
              />
            )}
            {item.insiderBuy && <Chip size="small" color="success" label="Insider bought" />}
            {item.ai && !item.ai.aboutTheCompany && (
              <Chip size="small" variant="outlined" label="Passing mention" />
            )}
            {item.ai && <Chip size="small" variant="outlined" label={TOPIC_LABEL[item.ai.topic]} />}
            {item.reaction && (
              <Chip
                size="small"
                variant="outlined"
                label={
                  <>
                    <Term k="marketReaction">{signedPct(item.reaction.oneDay)} that day</Term>
                    {item.reaction.fiveDay != null &&
                      `, ${signedPct(item.reaction.fiveDay)} after a week`}
                  </>
                }
              />
            )}
          </Stack>
          {!open && (item.ai?.summary || item.plain) && (
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{
                mt: 0.75,
                display: "-webkit-box",
                WebkitLineClamp: 2,
                WebkitBoxOrient: "vertical",
                overflow: "hidden",
              }}
            >
              {item.ai?.summary ?? item.plain}
            </Typography>
          )}
        </Box>
        {canOpen && (
          <Button
            size="small"
            onClick={() => setOpen((v) => !v)}
            endIcon={
              <ExpandMore
                sx={{ transform: open ? "rotate(180deg)" : "none", transition: "transform .2s" }}
              />
            }
            sx={{ flexShrink: 0 }}
            aria-expanded={open}
          >
            {item.ai ? "AI reading" : "Details"}
          </Button>
        )}
      </Stack>
      <Collapse in={open} unmountOnExit>
        <Details item={item} />
      </Collapse>
    </Box>
  );
}

function Details({ item }: { item: NewsView }) {
  const ai = item.ai;
  const impact = ai?.impact;
  return (
    <Stack
      spacing={1.5}
      sx={{
        mt: 1.5,
        p: 2,
        borderRadius: "12px",
        bgcolor: "rgba(var(--mui-palette-primary-mainChannel) / 0.05)",
      }}
    >
      {item.insiderLines.length > 0 && (
        <Box>
          <Typography variant="subtitle2" gutterBottom>
            <Term k="form4">What the insider reported</Term>
          </Typography>
          {item.insiderLines.map((l, i) => (
            <Typography key={i} variant="body2">
              • {l}
            </Typography>
          ))}
        </Box>
      )}
      {item.plain && !ai && <Typography variant="body2">{item.plain}</Typography>}
      {!ai && item.teaser && item.teaser !== item.plain && (
        <Typography variant="body2" color="text.secondary">
          {item.teaser}
        </Typography>
      )}
      {ai ? (
        <>
          <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
            <AutoAwesome fontSize="small" color="primary" />
            <Typography variant="subtitle2">What happened</Typography>
          </Stack>
          <Typography variant="body2">{ai.summary}</Typography>
          {item.plain && (
            <Typography variant="body2" color="text.secondary">
              {item.plain}
            </Typography>
          )}
          {ai.whyItMatters && (
            <>
              <Typography variant="subtitle2">Why it might matter</Typography>
              <Typography variant="body2">{ai.whyItMatters}</Typography>
            </>
          )}
          {impact && (
            <>
              <Typography variant="subtitle2">
                What it could mean for {impact.symbol}:{" "}
                <Box component="span" sx={{ color: LEANING_TEXT[impact.leaning] }}>
                  {LEANING_SHORT[impact.leaning].toLowerCase()}
                </Box>
              </Typography>
              <Stack direction="row" sx={{ flexWrap: "wrap", gap: 0.75 }}>
                <Chip
                  size="small"
                  variant="outlined"
                  label={`Size: ${STRENGTH_LABEL[impact.strength]}`}
                />
                <Chip size="small" variant="outlined" label={HORIZON_SHORT[impact.horizon]} />
                <Chip
                  size="small"
                  variant="outlined"
                  label={<Term k="aiConfidence">{`${impact.confidence} confidence`}</Term>}
                />
              </Stack>
              <Typography variant="body2">{impact.reasoning}</Typography>
              <Typography variant="subtitle2">The case against</Typography>
              <Typography variant="body2">{impact.counterCase}</Typography>
            </>
          )}
          {ai.terms.length > 0 && (
            <Box>
              <Typography variant="subtitle2" gutterBottom>
                Words to know
              </Typography>
              {ai.terms.map((t) => (
                <Typography key={t.term} variant="body2">
                  <b>{t.term}</b>: {t.meaning}
                </Typography>
              ))}
            </Box>
          )}
          {ai.unsupportedNumbers.length > 0 && (
            <Alert severity="warning" variant="outlined">
              The AI wrote {ai.unsupportedNumbers.join(", ")}, which isn&apos;t in the article.
              Check the original before relying on it.
            </Alert>
          )}
          <Typography variant="caption" color="text.secondary">
            Read by {ai.model} on your computer. An AI reading of one item, not advice: it can be
            wrong, and the price has usually already reacted to public news.
          </Typography>
        </>
      ) : item.aiError ? (
        <Typography variant="caption" color="text.secondary">
          The AI couldn&apos;t read this one yet ({item.aiError.slice(0, 120)}). It tries again on
          the next news check.
        </Typography>
      ) : item.kind !== "insider" ? (
        <Typography variant="caption" color="text.secondary">
          Not read by the AI yet. It reads the newest items first on each news check.
        </Typography>
      ) : null}
      <Box>
        <Link href={item.url} target="_blank" rel="noopener noreferrer" variant="body2">
          Read the original
        </Link>
      </Box>
    </Stack>
  );
}

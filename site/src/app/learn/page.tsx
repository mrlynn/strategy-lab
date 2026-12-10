import type { Metadata } from "next";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import { LEARN_EXTRA, TRACKS, TRACK_INTRO, lessons } from "@/lib/learn";
import { DocsMobileNav, DocsSide } from "@/components/DocsNav";

export const metadata: Metadata = {
  title: "Learn: increase your stock and trading IQ",
  description:
    "Free, plain-language lessons on stocks, charts, indicators, backtesting, risk and research, written for tech-minded people who are new to markets. Each one ends with something to try in Strategy Lab.",
};

export default function LearnHome() {
  const list = lessons.all();
  const total = list.reduce((m, d) => m + Number(d.extra.minutes ?? 0), 0);
  return (
    <div className="docs-grid">
      <DocsSide
        docs={list}
        sections={TRACKS}
        base="learn"
        allLabel="All lessons"
        extra={LEARN_EXTRA}
      />
      <div style={{ gridColumn: "span 2" }}>
        <DocsMobileNav docs={list} sections={TRACKS} base="learn" allLabel="All lessons" />
        <Typography variant="overline" color="primary" component="p">
          Learn
        </Typography>
        <Typography variant="h1" sx={{ mb: 1.5 }}>
          Increase your stock and trading IQ.
        </Typography>
        <Typography variant="subtitle1" color="text.secondary" sx={{ maxWidth: 760, mb: 3 }}>
          {list.length} short lessons for people who are comfortable with technology and new to
          markets. Plain words, real numbers, no hype. Each lesson ends with something to try in
          Strategy Lab and a couple of questions to check yourself. About{" "}
          {Math.round(total / 5) * 5} minutes for the lot.
        </Typography>
        <Box sx={{ display: "flex", gap: 1.5, flexWrap: "wrap", mb: 5 }}>
          <Button
            href={`/learn/${list[0].slug}/`}
            variant="contained"
            disableElevation
            sx={{ borderRadius: 99, px: 3 }}
          >
            Start with lesson 1
          </Button>
          <Button href="/start/" variant="outlined" sx={{ borderRadius: 99, px: 3 }}>
            Not sure where to start? Find your path
          </Button>
          <Button href="/learn/glossary/" sx={{ borderRadius: 99, px: 2 }}>
            Glossary
          </Button>
        </Box>
        {TRACKS.map((t, ti) => (
          <Box key={t} component="section" sx={{ mb: 5 }}>
            <Typography variant="h3" component="h2" sx={{ mb: 0.5 }}>
              {ti + 1}. {t}
            </Typography>
            <Typography color="text.secondary" sx={{ mb: 2, maxWidth: 720 }}>
              {TRACK_INTRO[t]}
            </Typography>
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr", lg: "1fr 1fr 1fr" },
                gap: 2,
              }}
            >
              {list
                .filter((d) => d.section === t)
                .map((d) => (
                  <Paper
                    key={d.slug}
                    component="a"
                    href={`/learn/${d.slug}/`}
                    sx={{
                      p: 2,
                      textDecoration: "none",
                      color: "inherit",
                      display: "flex",
                      flexDirection: "column",
                      gap: 0.75,
                      "&:hover": { borderColor: "primary.main" },
                    }}
                  >
                    <Typography variant="caption" color="text.secondary">
                      Lesson {list.indexOf(d) + 1} · {d.extra.level} · {d.extra.minutes} min
                    </Typography>
                    <Typography sx={{ fontWeight: 650 }}>{d.title}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {d.description}
                    </Typography>
                  </Paper>
                ))}
            </Box>
          </Box>
        ))}
        <Paper sx={{ p: 3, maxWidth: 820 }}>
          <Chip
            label="How the app teaches"
            size="small"
            color="primary"
            variant="outlined"
            sx={{ mb: 1 }}
          />
          <Typography sx={{ mb: 1 }}>
            The lessons are the theory. Strategy Lab is the practice: every page opens with{" "}
            <strong>What this page means</strong>, every dotted word has a one-line explanation, and
            Ask AI explains your own results from the numbers on the page.
          </Typography>
          <Button href="/docs/quick-start/" size="small">
            Install it free
          </Button>
        </Paper>
      </div>
    </div>
  );
}

import type { Metadata } from "next";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import Link from "@mui/material/Link";
import { SECTIONS, allDocs } from "@/lib/docs";
import { DocsMobileNav, DocsSide } from "@/components/DocsNav";

export const metadata: Metadata = {
  title: "Docs: install and set up",
  description:
    "Step-by-step install and setup for every piece of Strategy Lab: Node.js, MongoDB, GitHub sign-in, data keys, the worker, local AI and the desktop app.",
};

const INTRO: Record<string, string> = {
  "Getting started":
    "What you need, the three-command install, and the wizard that does most of the work for you.",
  "Install the stack":
    "Each piece, one page at a time, for Mac, Windows and Linux. Use these if you'd rather do it by hand or want to know what the wizard did.",
  "Data feeds and keys":
    "Every free account and key: what it adds, how to get it, and where it goes.",
  "Using Strategy Lab": "Your first hour in the app, and how a backtest keeps itself honest.",
  Reference: "Every setting, every background job, every command, and fixes for common problems.",
};

export default function DocsHome() {
  const docs = allDocs();
  return (
    <div className="docs-grid" style={{ gridTemplateColumns: undefined }}>
      <DocsSide sections={SECTIONS} docs={docs} />
      <div style={{ gridColumn: "span 2" }}>
        <DocsMobileNav sections={SECTIONS} docs={docs} />
        <Typography variant="overline" color="primary" component="p">
          Docs
        </Typography>
        <Typography variant="h1" sx={{ mb: 1.5 }}>
          Install and set up Strategy Lab
        </Typography>
        <Typography variant="subtitle1" color="text.secondary" sx={{ maxWidth: 720, mb: 4 }}>
          Strategy Lab runs on your own computer: a Mac, Windows 10 or 11, or Linux. Plan on 20 to
          30 minutes the first time, most of it spent making a few free accounts. A setup wizard
          does the rest and tests every key as you type it.
        </Typography>

        <Paper sx={{ p: { xs: 2.5, md: 3 }, mb: 5, maxWidth: 820 }}>
          <Typography variant="h4" component="h2" sx={{ mb: 1 }}>
            In a hurry?
          </Typography>
          <Typography color="text.secondary" sx={{ mb: 2 }}>
            Four lines on a Mac or Linux. The <Link href="/docs/quick-start/">quick start</Link> has
            the Windows version and what to expect at each step.
          </Typography>
          <Box
            component="pre"
            sx={{
              m: 0,
              p: 2,
              borderRadius: "10px",
              bgcolor: "var(--sl-code-bg)",
              fontFamily: "var(--sl-mono)",
              fontSize: "0.85rem",
              overflowX: "auto",
            }}
          >
            {`git clone https://github.com/mrlynn/strategy-lab.git
cd strategy-lab
./scripts/bootstrap.sh     # installs Node.js if needed, then runs the setup wizard
npm run dev                # open http://localhost:3000`}
          </Box>
        </Paper>

        {SECTIONS.map((s) => (
          <Box key={s} component="section" sx={{ mb: 5 }}>
            <Typography variant="h3" component="h2" sx={{ mb: 0.5 }}>
              {s}
            </Typography>
            <Typography color="text.secondary" sx={{ mb: 2, maxWidth: 720 }}>
              {INTRO[s]}
            </Typography>
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr", lg: "1fr 1fr 1fr" },
                gap: 2,
              }}
            >
              {docs
                .filter((d) => d.section === s)
                .map((d) => (
                  <Paper
                    key={d.slug}
                    component="a"
                    href={`/docs/${d.slug}/`}
                    sx={{
                      p: 2,
                      textDecoration: "none",
                      color: "inherit",
                      transition: "border-color .15s",
                      "&:hover": { borderColor: "primary.main" },
                    }}
                  >
                    <Typography sx={{ fontWeight: 650, mb: 0.5 }}>{d.title}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {d.description}
                    </Typography>
                  </Paper>
                ))}
            </Box>
          </Box>
        ))}
      </div>
    </div>
  );
}

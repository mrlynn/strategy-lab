import type { Metadata } from "next";
import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";
import { allDocs } from "@/lib/docs";
import { lessons } from "@/lib/learn";
import { PathFinder, type RefInfo } from "@/components/PathFinder";

export const metadata: Metadata = {
  title: "Find your path",
  description:
    "Five quick questions about you, your comfort with installing software, and what you know about markets. Get a personal plan: how to install Strategy Lab, which lessons to read, and what to try first.",
};

export default function StartPage() {
  const refs: RefInfo = {};
  for (const d of allDocs()) refs[`docs:${d.slug}`] = { title: d.title };
  for (const d of lessons.all())
    refs[`learn:${d.slug}`] = {
      title: d.title,
      minutes: Number(d.extra.minutes ?? 0),
      level: d.extra.level,
    };
  return (
    <Container maxWidth="lg" sx={{ py: { xs: 5, md: 8 } }}>
      <Typography variant="overline" color="primary" component="p" sx={{ textAlign: "center" }}>
        Find your path
      </Typography>
      <Typography
        variant="subtitle1"
        color="text.secondary"
        sx={{ textAlign: "center", maxWidth: 640, mx: "auto", mb: { xs: 4, md: 6 } }}
      >
        Five quick questions, then a plan made for you: how to install it, what to learn first, and
        what to try in the app.
      </Typography>
      <PathFinder refs={refs} />
    </Container>
  );
}

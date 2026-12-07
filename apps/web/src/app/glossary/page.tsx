import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { GLOSSARY_SECTIONS, type GlossaryEntry } from "@strategy-lab/shared";
import { AppShell } from "@/components/AppShell";

export default function GlossaryPage() {
  return (
    <AppShell>
      <Stack spacing={3}>
        <Typography variant="h1">Glossary</Typography>
        <Typography color="text.secondary">
          Every trading word the app uses, in plain English. The same text appears when you hover an
          underlined word anywhere else.
        </Typography>
        {GLOSSARY_SECTIONS.map((section) => (
          <Card key={section.title}>
            <CardContent>
              <Typography variant="h2" gutterBottom>
                {section.title}
              </Typography>
              <Stack spacing={2.5}>
                {Object.entries(section.entries as Record<string, GlossaryEntry>).map(
                  ([key, e]) => (
                    <div key={key} id={key} style={{ scrollMarginTop: 80 }}>
                      <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                        {e.term}
                      </Typography>
                      <Typography variant="body2">{e.short}</Typography>
                      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                        {e.long}
                      </Typography>
                      {e.goodBad && (
                        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                          <b>Good or bad?</b> {e.goodBad}
                        </Typography>
                      )}
                    </div>
                  ),
                )}
              </Stack>
            </CardContent>
          </Card>
        ))}
      </Stack>
    </AppShell>
  );
}

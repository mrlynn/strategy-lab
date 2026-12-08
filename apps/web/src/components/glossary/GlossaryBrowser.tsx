"use client";

import Search from "@mui/icons-material/SearchRounded";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import InputAdornment from "@mui/material/InputAdornment";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useMemo, useState } from "react";
import { filterGlossary, type GlossarySectionData } from "@/lib/glossary-filter";

/** Every term, with a search box and a row of section shortcuts. */
export function GlossaryBrowser({ sections }: { sections: GlossarySectionData[] }) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => filterGlossary(sections, q), [sections, q]);
  const count = shown.reduce((n, s) => n + s.entries.length, 0);

  return (
    <Stack spacing={3}>
      <Stack spacing={1.5}>
        <TextField
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search terms, such as drawdown or RSI"
          autoFocus
          sx={{ maxWidth: 480 }}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <Search fontSize="small" />
                </InputAdornment>
              ),
            },
            htmlInput: { "aria-label": "Search the glossary" },
          }}
        />
        {!q && (
          <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }}>
            {sections.map((s) => (
              <Chip
                key={s.title}
                label={s.title}
                variant="outlined"
                size="small"
                component="a"
                href={`#section-${s.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
                clickable
              />
            ))}
          </Stack>
        )}
        {q && (
          <Typography variant="body2" color="text.secondary" aria-live="polite">
            {count === 0
              ? `Nothing matches “${q}”. Try a shorter word.`
              : `${count} term${count === 1 ? "" : "s"} match “${q}”.`}
          </Typography>
        )}
      </Stack>
      {shown.map((section) => (
        <Card key={section.title}>
          <CardContent>
            <Typography
              variant="h2"
              gutterBottom
              id={`section-${section.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
              sx={{ scrollMarginTop: 96 }}
            >
              {section.title}
            </Typography>
            <Stack spacing={2.5}>
              {section.entries.map((e) => (
                <div key={e.key} id={e.key} style={{ scrollMarginTop: 96 }}>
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
              ))}
            </Stack>
          </CardContent>
        </Card>
      ))}
    </Stack>
  );
}

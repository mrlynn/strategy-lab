"use client";
/** Filters the glossary entries already on the page; without JavaScript, everything simply shows. */
import { useEffect, useState } from "react";
import TextField from "@mui/material/TextField";

export function GlossarySearch({ total }: { total: number }) {
  const [q, setQ] = useState("");
  const [shown, setShown] = useState(total);
  useEffect(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    let n = 0;
    document.querySelectorAll<HTMLElement>("[data-term]").forEach((el) => {
      const hit = words.every((w) => (el.dataset.term ?? "").includes(w));
      el.hidden = !hit;
      if (hit) n++;
    });
    document.querySelectorAll<HTMLElement>("[data-gsection]").forEach((sec) => {
      sec.hidden = !sec.querySelector("[data-term]:not([hidden])");
    });
    setShown(n);
  }, [q]);
  return (
    <TextField
      fullWidth
      size="small"
      placeholder={`Search ${total} terms: "drawdown", "VWAP", "Form 4"…`}
      value={q}
      onChange={(e) => setQ(e.target.value)}
      helperText={q ? `${shown} matching` : " "}
      sx={{ maxWidth: 560, mb: 2 }}
      slotProps={{ htmlInput: { "aria-label": "Search the glossary" } }}
    />
  );
}

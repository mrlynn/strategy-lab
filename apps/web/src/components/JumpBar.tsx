"use client";

import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import { useEffect, useState } from "react";

interface Section {
  id: string;
  label: string;
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40) || "section";

/** A short label for a section title: up to a colon or question mark, at most 4 words. */
function shortLabel(text: string): string {
  const head = text.split(/[:?…]/)[0]!.trim();
  const words = head.split(/\s+/);
  return words.length > 4 ? `${words.slice(0, 4).join(" ")}…` : head;
}

/**
 * A sticky row of "jump to" links for long pages. It reads the page's section
 * titles (h2) once the page has drawn, so pages only need to place it under
 * their header. A title can set its own short label with data-jump-label, or
 * opt out with data-jump-skip. The current section is highlighted as you scroll.
 */
export function JumpBar() {
  const [sections, setSections] = useState<Section[]>([]);
  const [current, setCurrent] = useState<string | null>(null);

  useEffect(() => {
    const main = document.querySelector("main");
    if (!main) return;
    const used = new Set<string>();
    const found: Section[] = [];
    const heads: HTMLElement[] = [];
    main.querySelectorAll<HTMLElement>("h2").forEach((h) => {
      if (h.dataset.jumpSkip != null || h.closest("nav, aside, [role=alert]")) return;
      const text = (h.dataset.jumpLabel ?? h.textContent ?? "").trim();
      if (!text) return;
      let id = h.id || `s-${slug(text)}`;
      while (used.has(id)) id += "-x";
      used.add(id);
      h.id = id;
      h.style.scrollMarginTop = "96px";
      found.push({ id, label: h.dataset.jumpLabel ?? shortLabel(text) });
      heads.push(h);
    });
    setSections(found);
    if (!heads.length) return;
    const io = new IntersectionObserver(
      (entries) => {
        const top = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (top) setCurrent(top.target.id);
      },
      { rootMargin: "-90px 0px -65% 0px" },
    );
    heads.forEach((h) => io.observe(h));
    return () => io.disconnect();
  }, []);

  return (
    <Box
      component="nav"
      aria-label="Jump to a section"
      sx={(t) => ({
        position: "sticky",
        top: { xs: 52 + 34 + 8, md: 34 + 8 },
        zIndex: t.zIndex.appBar - 2,
        minHeight: 36,
        display: "flex",
        gap: 0.5,
        p: "3px",
        width: "fit-content",
        maxWidth: "100%",
        overflowX: "auto",
        scrollbarWidth: "none",
        borderRadius: "10px",
        bgcolor: "rgba(255, 255, 255, 0.78)",
        backdropFilter: "saturate(180%) blur(20px)",
        boxShadow: "0 2px 10px rgba(0,0,0,0.06), 0 0 0 0.5px rgba(0,0,0,0.08)",
        visibility: sections.length ? "visible" : "hidden",
        ...t.applyStyles("dark", {
          bgcolor: "rgba(40, 40, 44, 0.78)",
          boxShadow: "0 2px 10px rgba(0,0,0,0.4), 0 0 0 0.5px rgba(255,255,255,0.1)",
        }),
      })}
    >
      {sections.map((s) => {
        const on = s.id === current;
        return (
          <ButtonBase
            key={s.id}
            href={`#${s.id}`}
            aria-current={on ? "location" : undefined}
            onClick={() => setCurrent(s.id)}
            sx={(t) => ({
              px: 1.5,
              py: 0.5,
              borderRadius: "7px",
              fontSize: 13,
              fontWeight: 500,
              whiteSpace: "nowrap",
              color: on ? t.vars!.palette.primary.main : t.vars!.palette.text.secondary,
              bgcolor: on ? t.vars!.palette.action.selected : "transparent",
              "&:hover": { color: t.vars!.palette.text.primary },
              "&.Mui-focusVisible": {
                outline: `3px solid rgba(${t.vars!.palette.primary.mainChannel} / 0.5)`,
              },
            })}
          >
            {s.label}
          </ButtonBase>
        );
      })}
    </Box>
  );
}

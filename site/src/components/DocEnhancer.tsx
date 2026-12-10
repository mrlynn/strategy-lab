"use client";
/**
 * Small extras on a rendered guide: copy buttons on code blocks, and Mac / Windows / Linux tabs
 * that start on the reader's own computer and stay in step across the page (and the site).
 */
import { useEffect } from "react";

const KEY = "sl-os";

function guessOs(): string {
  const p = (navigator.userAgent || "").toLowerCase();
  if (p.includes("win")) return "windows";
  if (p.includes("linux") && !p.includes("android")) return "linux";
  return "mac";
}

export function DocEnhancer() {
  useEffect(() => {
    const root = document.querySelector(".prose");
    if (!root) return;

    const onCopy = (e: Event) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-copy]");
      if (!btn) return;
      const code = btn.closest(".code")?.querySelector("code")?.textContent ?? "";
      navigator.clipboard?.writeText(code).then(() => {
        btn.textContent = "Copied";
        setTimeout(() => (btn.textContent = "Copy"), 1500);
      });
    };

    const groups = Array.from(root.querySelectorAll<HTMLElement>("[data-os-tabs]"));
    const choose = (os: string, save: boolean) => {
      for (const g of groups) {
        const keys = Array.from(g.querySelectorAll<HTMLElement>(".os-panel")).map(
          (p) => p.dataset.os,
        );
        const pick = keys.includes(os) ? os : keys[0];
        g.querySelectorAll<HTMLButtonElement>(".os-bar button").forEach((b) =>
          b.setAttribute("aria-selected", String(b.dataset.os === pick)),
        );
        g.querySelectorAll<HTMLElement>(".os-panel").forEach((p) =>
          p.classList.toggle("active", p.dataset.os === pick),
        );
        g.classList.add("ready");
      }
      if (save) localStorage.setItem(KEY, os);
    };
    const onTab = (e: Event) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>(".os-bar button");
      if (b?.dataset.os) choose(b.dataset.os, true);
    };
    choose(localStorage.getItem(KEY) ?? guessOs(), false);

    root.addEventListener("click", onCopy);
    root.addEventListener("click", onTab);
    return () => {
      root.removeEventListener("click", onCopy);
      root.removeEventListener("click", onTab);
    };
  }, []);
  return null;
}

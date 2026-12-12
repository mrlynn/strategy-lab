/** "about 7 years", "under a year"; null means it didn't happen within the history. */
export function yearsText(y: number | null, short = false): string {
  if (y == null) return short ? "not seen" : "not within the years of history here";
  if (y === 0) return "already there";
  if (y < 1) return short ? "< 1 yr" : "under a year";
  const r = Math.round(y * 2) / 2;
  const n = Number.isInteger(r) ? String(r) : r.toFixed(1);
  return short ? `${n} yrs` : `about ${n} year${r === 1 ? "" : "s"}`;
}

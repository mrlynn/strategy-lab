import { SYSTEM_FONT } from "@/fonts";

/**
 * On a phone, a wide table turns into a short stack per row instead of
 * squeezing every column into a sliver. Put it on a Table's sx, then mark cells:
 *
 * - data-label="Last close": shows "Last close:" in front of the value;
 * - data-wide: takes a line of its own (long text like "Why");
 * - data-end: pushes to the right end of its line (buttons).
 *
 * Header rows are hidden on a phone; empty cells take no room.
 */
export const phoneTableSx = {
  "@media (max-width: 599.95px)": {
    "& thead": { display: "none" },
    "& tbody tr": {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      columnGap: "12px",
      rowGap: "4px",
      py: 1.25,
      borderBottom: "1px solid var(--mui-palette-divider)",
    },
    "& tbody tr:last-of-type": { borderBottom: 0 },
    "& tbody td": {
      display: "block",
      border: 0,
      p: 0,
      width: "auto !important",
      textAlign: "left !important",
      whiteSpace: "normal !important",
    },
    "& tbody td:empty": { display: "none" },
    "& td[data-label]::before": {
      content: "attr(data-label) ': '",
      color: "text.secondary",
      fontSize: "0.85em",
      // The label in the body font, even where the value uses the figures font.
      fontFamily: SYSTEM_FONT,
      fontVariantNumeric: "normal",
    },
    "& td[data-wide]": { flexBasis: "100%" },
    "& td[data-end]": { ml: "auto" },
  },
} as const;

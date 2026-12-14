/**
 * Strategy Lab brand tokens. One place for the colors and line art of the
 * "Chart in a Flask" mark, so the logo, the page watermark, the chart
 * signature and the accent rules all come from the same drawing.
 *
 * Source of truth: apps/desktop/assets/icon.svg (viewBox 0 0 1024 1024; the
 * tile is the square 100..924).
 */
export const BRAND = {
  /** The tile. Deep ink indigo: the brand's anchor color. */
  indigo: "#343369",
  /** Indigo lifted for dark backgrounds, where the tile color would disappear. */
  indigoLight: "#8E8CE0",
  /** The flask and the market line. */
  mint: "#8BD5BA",
  /** Mint deep enough to read as a line on white. */
  mintDeep: "#3E9C7C",
  /** Mint dark enough for small text on a mint tint (WCAG AA). */
  mintInk: "#2A7259",
  /** The discovery bubble. */
  apricot: "#F2B18F",
  /** Highlight that runs along the market line while the mark is working. */
  sheen: "#E4F7EF",
} as const;

/** The flask outline (open at the neck). */
export const FLASK_PATH =
  "M422 258 C438 304 432 334 405 366 L324 452 C277 505 255 547 255 595 C255 666 306 716 377 716 H647 C718 716 769 666 769 595 C769 547 747 505 700 452 L619 366 C592 334 586 304 602 258";
/** The lip across the top of the neck. */
export const LIP_PATH = "M396 256 H628";
/** The market line inside the flask. */
export const CHART_PATH = "M344 626 L426 562 L503 600 L603 514 L671 550";
/** The bubble. */
export const BUBBLE = { cx: 548, cy: 448, r: 30 } as const;

/** Bounding box of the flask line art alone (no tile), stroke included. */
export const FLASK_BOX = { x: 226, y: 227, w: 572, h: 518 } as const;

/**
 * The brand's signature gradient: ink indigo into mint into apricot, the
 * three colors of the mark in the order the eye reads them. Light mode keeps
 * the deep indigo; dark mode lifts it so it still shows.
 */
export const brandGradient = (dir = "90deg", dark = false) =>
  `linear-gradient(${dir}, ${dark ? BRAND.indigoLight : BRAND.indigo} 0%, ${BRAND.mint} 58%, ${BRAND.apricot} 100%)`;

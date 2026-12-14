/** The system font stack: San Francisco on a Mac, Segoe UI on Windows, Roboto elsewhere. */
export const SYSTEM_FONT =
  '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", system-ui, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

export const MONO_FONT =
  'ui-monospace, "SF Mono", "JetBrains Mono", Menlo, Consolas, "Liberation Mono", monospace';

/**
 * The instrument face: Geist Mono (SIL Open Font License, bundled with the app
 * through @fontsource, so it works offline). Every price, percentage and metric
 * is set in it, so numbers read like the display on a lab instrument: each
 * digit the same width, columns that line up, and a slashed zero that can't be
 * mistaken for the letter O. The system monospace font stands in until it loads.
 */
export const FIGURE_FONT = `"Geist Mono", ${MONO_FONT}`;

/**
 * Spread into any `sx` that shows a figure: `sx={{ ...FIGURE, fontSize: 20 }}`.
 * The theme already applies it to right-aligned table cells, chart axes and
 * the `figure` Typography variant.
 */
export const FIGURE = {
  fontFamily: FIGURE_FONT,
  fontVariantNumeric: "tabular-nums slashed-zero",
  fontFeatureSettings: '"tnum", "zero"',
} as const;

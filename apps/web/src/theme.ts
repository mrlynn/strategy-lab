import type {} from "@mui/material/themeCssVarsAugmentation";
import { alpha, createTheme, type Theme } from "@mui/material/styles";
import { FIGURE, MONO_FONT } from "./fonts";

declare module "@mui/material/styles" {
  interface TypographyVariants {
    figure: React.CSSProperties;
  }
  interface TypographyVariantsOptions {
    figure?: React.CSSProperties;
  }
}
declare module "@mui/material/Typography" {
  interface TypographyPropsVariantOverrides {
    figure: true;
  }
}

/**
 * The look of the whole app, in the spirit of Apple's Human Interface
 * Guidelines: content first, quiet chrome, one accent color, generous space,
 * the system font, soft depth instead of borders, and both light and dark.
 *
 * Colors are the accessible variants of the familiar system colors, so text in
 * green, red or blue still reads at WCAG AA contrast on its background.
 */

/** The system font stack: San Francisco on a Mac, Segoe UI on Windows, Roboto elsewhere. */
export const SYSTEM_FONT =
  '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", system-ui, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

/** Width of the navigation sidebar on desktop. */
export const SIDEBAR_WIDTH = 248;

/** Longest comfortable line for a paragraph of text, now that pages are full width. */
export const PROSE_WIDTH = "80ch";

const EASE = "cubic-bezier(0.25, 0.1, 0.25, 1)";

// Portals must stay inside a full-screen monitor or the browser hides them.
const portalContainer = () =>
  typeof document === "undefined" ? null : (document.fullscreenElement ?? document.body);

export const theme = createTheme({
  cssVariables: { colorSchemeSelector: "class" },
  colorSchemes: {
    light: {
      palette: {
        primary: { main: "#0071E3", light: "#2B8CF0", dark: "#0058B0", contrastText: "#FFFFFF" },
        secondary: { main: "#8944AB" },
        success: { main: "#248A3D", light: "#34C759", dark: "#1B6B2F" },
        error: { main: "#D70015", light: "#FF3B30", dark: "#A50011" },
        warning: { main: "#B25000", light: "#FF9500", dark: "#8A3E00" },
        info: { main: "#0071A4", light: "#32ADE6", dark: "#005A83" },
        text: {
          primary: "#1D1D1F",
          secondary: "rgba(60, 60, 67, 0.74)",
          disabled: "rgba(60, 60, 67, 0.36)",
        },
        background: { default: "#F5F5F7", paper: "#FFFFFF" },
        divider: "rgba(60, 60, 67, 0.14)",
        action: {
          hover: "rgba(0, 0, 0, 0.04)",
          selected: "rgba(0, 113, 227, 0.10)",
          focus: "rgba(0, 113, 227, 0.16)",
        },
      },
    },
    dark: {
      palette: {
        primary: { main: "#0A84FF", light: "#409CFF", dark: "#0071E3", contrastText: "#FFFFFF" },
        secondary: { main: "#BF5AF2" },
        success: { main: "#30D158", light: "#5DE07D", dark: "#248A3D" },
        error: { main: "#FF453A", light: "#FF6961", dark: "#D70015" },
        warning: { main: "#FF9F0A", light: "#FFB340", dark: "#C93400" },
        info: { main: "#64D2FF", light: "#8ADDFF", dark: "#32ADE6" },
        text: {
          primary: "#F5F5F7",
          secondary: "rgba(235, 235, 245, 0.66)",
          disabled: "rgba(235, 235, 245, 0.32)",
        },
        background: { default: "#161618", paper: "#1F1F22" },
        divider: "rgba(235, 235, 245, 0.12)",
        action: {
          hover: "rgba(255, 255, 255, 0.06)",
          selected: "rgba(10, 132, 255, 0.20)",
          focus: "rgba(10, 132, 255, 0.28)",
        },
      },
    },
  },
  shape: { borderRadius: 10 },
  spacing: 8,
  typography: {
    fontFamily: SYSTEM_FONT,
    fontSize: 14,
    htmlFontSize: 16,
    // A large-title / title / headline / body scale, tightened slightly at large sizes.
    h1: {
      fontSize: "2rem",
      lineHeight: 1.15,
      fontWeight: 700,
      letterSpacing: "-0.022em",
      marginBottom: "0.375rem",
    },
    h2: { fontSize: "1.25rem", lineHeight: 1.3, fontWeight: 600, letterSpacing: "-0.012em" },
    h3: { fontSize: "1.125rem", lineHeight: 1.3, fontWeight: 600, letterSpacing: "-0.01em" },
    h4: { fontSize: "1.5rem", lineHeight: 1.2, fontWeight: 700, letterSpacing: "-0.018em" },
    h5: { fontSize: "1.25rem", lineHeight: 1.25, fontWeight: 600, letterSpacing: "-0.012em" },
    h6: { fontSize: "1.0625rem", lineHeight: 1.3, fontWeight: 600, letterSpacing: "-0.008em" },
    subtitle1: { fontSize: "1rem", lineHeight: 1.45, fontWeight: 600 },
    subtitle2: { fontSize: "0.875rem", lineHeight: 1.4, fontWeight: 600 },
    body1: { fontSize: "0.9375rem", lineHeight: 1.55, letterSpacing: "-0.003em" },
    body2: { fontSize: "0.8125rem", lineHeight: 1.5 },
    caption: { fontSize: "0.75rem", lineHeight: 1.4 },
    overline: {
      fontSize: "0.6875rem",
      lineHeight: 1.6,
      fontWeight: 600,
      letterSpacing: "0.06em",
    },
    button: { textTransform: "none", fontWeight: 500, letterSpacing: 0, fontSize: "0.875rem" },
    // A reading on an instrument: prices, percentages and metrics.
    figure: {
      ...FIGURE,
      fontSize: "1.375rem",
      lineHeight: 1.25,
      fontWeight: 500,
      letterSpacing: "-0.02em",
    },
  },
  transitions: {
    easing: {
      easeInOut: EASE,
      easeOut: "cubic-bezier(0.0, 0.0, 0.2, 1)",
      easeIn: "cubic-bezier(0.4, 0.0, 1, 1)",
      sharp: EASE,
    },
    duration: {
      shortest: 120,
      shorter: 160,
      short: 200,
      standard: 240,
      complex: 300,
      enteringScreen: 240,
      leavingScreen: 180,
    },
  },
  components: {
    MuiPopper: { defaultProps: { container: portalContainer } },
    MuiCssBaseline: {
      styleOverrides: (t: Theme) => ({
        html: {
          WebkitFontSmoothing: "antialiased",
          MozOsxFontSmoothing: "grayscale",
          textRendering: "optimizeLegibility",
        },
        body: { fontFeatureSettings: '"kern", "liga"' },
        "::selection": { backgroundColor: alpha("#0A84FF", 0.28) },
        // A clear, consistent focus ring for keyboard users.
        ":focus-visible": {
          outline: `3px solid ${alpha("#0A84FF", 0.6)}`,
          outlineOffset: 2,
        },
        "@media (prefers-reduced-motion: reduce)": {
          "*, *::before, *::after": {
            transitionDuration: "0.01ms !important",
            scrollBehavior: "auto !important",
          },
        },
        a: { color: t.vars?.palette.primary.main },
        // Chart axes read like the scale on an instrument.
        ".MuiChartsAxis-tickLabel, .MuiChartsAxis-tickLabel tspan": {
          fontFamily: FIGURE.fontFamily,
          fontFeatureSettings: FIGURE.fontFeatureSettings,
        },
      }),
    },
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        root: { backgroundImage: "none" },
        outlined: ({ theme: t }) => ({
          borderColor: t.vars!.palette.divider,
        }),
      },
    },
    MuiCard: {
      defaultProps: { variant: "outlined" },
      styleOverrides: {
        // Cards float on the page with soft depth instead of a hard outline.
        root: ({ theme: t }) => ({
          borderRadius: 16,
          border: "none",
          boxShadow: "0 1px 2px rgba(0,0,0,0.04), 0 4px 16px rgba(0,0,0,0.04)",
          ...t.applyStyles("dark", {
            boxShadow: "none",
            outline: `1px solid ${t.vars!.palette.divider}`,
            outlineOffset: -1,
          }),
        }),
      },
    },
    MuiCardContent: {
      styleOverrides: {
        root: {
          padding: 20,
          "&:last-child": { paddingBottom: 20 },
        },
      },
    },
    MuiCardHeader: {
      styleOverrides: { root: { padding: "16px 20px 0" } },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: {
          borderRadius: 980,
          paddingInline: 16,
          whiteSpace: "nowrap",
          transition: "background-color 160ms, color 160ms, border-color 160ms, transform 120ms",
          "&:active": { transform: "scale(0.98)" },
        },
        sizeSmall: { paddingInline: 12, fontSize: "0.8125rem", minHeight: 28 },
        sizeMedium: { minHeight: 36 },
        sizeLarge: { paddingInline: 22, fontSize: "0.9375rem", minHeight: 44 },
        outlined: ({ theme: t }) => ({
          borderColor: t.vars!.palette.divider,
          backgroundColor: t.vars!.palette.background.paper,
          "&:hover": { backgroundColor: t.vars!.palette.action.hover },
        }),
        text: { paddingInline: 10 },
      },
    },
    MuiIconButton: {
      styleOverrides: { root: { borderRadius: 8 } },
    },
    // Toggle groups and tabs are segmented controls: a soft track with the
    // chosen option raised on a white (or lighter) pill.
    MuiToggleButtonGroup: {
      styleOverrides: {
        root: ({ theme: t }) => ({
          padding: 2,
          gap: 2,
          borderRadius: 9,
          backgroundColor: "rgba(118, 118, 128, 0.12)",
          ...t.applyStyles("dark", { backgroundColor: "rgba(118, 118, 128, 0.24)" }),
        }),
        grouped: {
          border: 0,
          borderRadius: "7px !important",
          margin: 0,
        },
      },
    },
    MuiToggleButton: {
      styleOverrides: {
        root: ({ theme: t }) => ({
          textTransform: "none",
          fontWeight: 500,
          border: 0,
          borderRadius: 7,
          paddingInline: 12,
          lineHeight: 1.4,
          color: t.vars!.palette.text.primary,
          transition: "background-color 160ms, box-shadow 160ms",
          "&:hover": { backgroundColor: "rgba(118, 118, 128, 0.12)" },
          "&.Mui-selected, &.Mui-selected:hover": {
            color: t.vars!.palette.text.primary,
            backgroundColor: t.vars!.palette.background.paper,
            boxShadow: "0 1px 3px rgba(0,0,0,0.12), 0 0 0 0.5px rgba(0,0,0,0.04)",
          },
          ...t.applyStyles("dark", {
            "&.Mui-selected, &.Mui-selected:hover": {
              backgroundColor: "rgba(118, 118, 128, 0.5)",
              boxShadow: "0 1px 3px rgba(0,0,0,0.3)",
            },
          }),
        }),
        sizeSmall: { paddingBlock: 3, fontSize: "0.8125rem" },
        sizeMedium: { paddingBlock: 5, fontSize: "0.875rem" },
      },
    },
    MuiTabs: {
      styleOverrides: {
        root: ({ theme: t }) => ({
          minHeight: 0,
          width: "fit-content",
          maxWidth: "100%",
          padding: 2,
          borderRadius: 9,
          backgroundColor: "rgba(118, 118, 128, 0.12)",
          ...t.applyStyles("dark", { backgroundColor: "rgba(118, 118, 128, 0.24)" }),
        }),
        indicator: { display: "none" },
        list: { gap: 2 },
      },
    },
    MuiTab: {
      defaultProps: { disableRipple: true },
      styleOverrides: {
        root: ({ theme: t }) => ({
          textTransform: "none",
          fontWeight: 500,
          fontSize: "0.875rem",
          minHeight: 0,
          minWidth: 0,
          padding: "5px 14px",
          borderRadius: 7,
          color: t.vars!.palette.text.secondary,
          transition: "background-color 160ms, color 160ms",
          "&:hover": { color: t.vars!.palette.text.primary },
          "&.Mui-selected": {
            color: t.vars!.palette.text.primary,
            backgroundColor: t.vars!.palette.background.paper,
            boxShadow: "0 1px 3px rgba(0,0,0,0.12), 0 0 0 0.5px rgba(0,0,0,0.04)",
          },
          "&.Mui-focusVisible": {
            outline: `3px solid rgba(${t.vars!.palette.primary.mainChannel} / 0.5)`,
          },
          ...t.applyStyles("dark", {
            "&.Mui-selected": {
              backgroundColor: "rgba(118, 118, 128, 0.5)",
              boxShadow: "0 1px 3px rgba(0,0,0,0.3)",
            },
          }),
        }),
      },
    },
    MuiChip: {
      styleOverrides: {
        root: { borderRadius: 8, fontWeight: 500 },
        sizeSmall: { height: 22, fontSize: "0.75rem" },
        // Colored chips are tinted labels, not solid blocks.
        filled: ({ theme: t, ownerState }) => {
          const c = ownerState.color;
          if (!c || c === "default") return {};
          return {
            color: t.vars!.palette[c].dark,
            backgroundColor: `rgba(${t.vars!.palette[c].mainChannel} / 0.14)`,
            ...t.applyStyles("dark", {
              color: t.vars!.palette[c].light,
              backgroundColor: `rgba(${t.vars!.palette[c].mainChannel} / 0.2)`,
            }),
            "&.MuiChip-clickable:hover": {
              backgroundColor: `rgba(${t.vars!.palette[c].mainChannel} / 0.22)`,
            },
          };
        },
        outlined: ({ theme: t }) => ({ borderColor: t.vars!.palette.divider }),
      },
    },
    MuiTypography: {
      defaultProps: { variantMapping: { figure: "div" } },
      styleOverrides: {
        // Pages use the full window width, so cap paragraphs at a comfortable
        // reading length; tables, charts and grids still stretch. A page can
        // still set its own maxWidth in sx, which wins over this.
        root: ({ ownerState }) => {
          const tag =
            ownerState.component ??
            (ownerState.paragraph
              ? "p"
              : ownerState.variant === "body1" ||
                  ownerState.variant === "body2" ||
                  !ownerState.variant
                ? "p"
                : undefined);
          if (tag !== "p") return {};
          return {
            maxWidth: PROSE_WIDTH,
            ...(ownerState.align === "center" && { marginInline: "auto" }),
          };
        },
      },
    },
    MuiAlert: {
      styleOverrides: {
        // Tinted, borderless notes: noticeable without shouting.
        root: { borderRadius: 12, alignItems: "flex-start" },
        // Keep long notes readable on a wide window.
        message: { maxWidth: PROSE_WIDTH },
        outlined: ({ theme: t, ownerState }) => {
          const c = ownerState.severity ?? "info";
          return {
            border: "none",
            color: t.vars!.palette.text.primary,
            backgroundColor: `rgba(${t.vars!.palette[c].lightChannel} / 0.12)`,
            "& .MuiAlert-icon": { color: t.vars!.palette[c].main },
          };
        },
        standard: ({ theme: t, ownerState }) => {
          const c = ownerState.severity ?? "info";
          return {
            color: t.vars!.palette.text.primary,
            backgroundColor: `rgba(${t.vars!.palette[c].lightChannel} / 0.14)`,
            "& .MuiAlert-icon": { color: t.vars!.palette[c].main },
          };
        },
      },
    },
    // Compact fields, the height of a button, like a Mac app's.
    MuiTextField: { defaultProps: { size: "small" } },
    MuiFormControl: { defaultProps: { size: "small" } },
    MuiSelect: { defaultProps: { size: "small" } },
    MuiInputLabel: {
      styleOverrides: {
        sizeSmall: {
          "&:not(.MuiInputLabel-shrink)": { transform: "translate(12px, 8px) scale(1)" },
        },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        sizeSmall: {
          "&:not(.MuiInputBase-multiline) .MuiOutlinedInput-input": {
            paddingTop: 7.5,
            paddingBottom: 7.5,
          },
        },
        root: ({ theme: t }) => ({
          borderRadius: 10,
          backgroundColor: t.vars!.palette.background.paper,
          transition: "box-shadow 160ms",
          "& .MuiOutlinedInput-notchedOutline": { borderColor: t.vars!.palette.divider },
          "&:hover .MuiOutlinedInput-notchedOutline": {
            borderColor: t.vars!.palette.text.disabled,
          },
          "&.Mui-focused": {
            boxShadow: `0 0 0 3px rgba(${t.vars!.palette.primary.mainChannel} / 0.25)`,
          },
          "&.Mui-focused .MuiOutlinedInput-notchedOutline": {
            borderWidth: 1,
            borderColor: t.vars!.palette.primary.main,
          },
        }),
      },
    },
    MuiTableCell: {
      styleOverrides: {
        root: ({ theme: t }) => ({
          fontVariantNumeric: "tabular-nums",
          borderBottomColor: t.vars!.palette.divider,
          paddingTop: 10,
          paddingBottom: 10,
        }),
        // Numbers sit in right-aligned columns: set them in the instrument face.
        alignRight: {
          "&.MuiTableCell-body": { ...FIGURE, fontSize: "0.78125rem", letterSpacing: "-0.01em" },
        },
        head: ({ theme: t }) => ({
          fontSize: "0.75rem",
          fontWeight: 600,
          color: t.vars!.palette.text.secondary,
          whiteSpace: "nowrap",
        }),
      },
    },
    MuiTableRow: {
      styleOverrides: {
        root: {
          "&:last-child td": { borderBottom: 0 },
        },
      },
    },
    MuiTooltip: {
      defaultProps: { arrow: false, enterDelay: 300 },
      styleOverrides: {
        tooltip: ({ theme: t }) => ({
          fontSize: "0.8125rem",
          lineHeight: 1.45,
          padding: "8px 12px",
          borderRadius: 10,
          maxWidth: 340,
          color: t.vars!.palette.text.primary,
          backgroundColor: "rgba(250, 250, 252, 0.92)",
          backdropFilter: "saturate(180%) blur(20px)",
          boxShadow: "0 8px 28px rgba(0,0,0,0.16), 0 0 0 0.5px rgba(0,0,0,0.12)",
          ...t.applyStyles("dark", {
            backgroundColor: "rgba(44, 44, 48, 0.92)",
            boxShadow: "0 8px 28px rgba(0,0,0,0.5), 0 0 0 0.5px rgba(255,255,255,0.12)",
          }),
        }),
      },
    },
    MuiMenu: {
      styleOverrides: {
        paper: ({ theme: t }) => ({
          borderRadius: 12,
          marginTop: 4,
          backgroundColor: "rgba(255, 255, 255, 0.9)",
          backdropFilter: "saturate(180%) blur(20px)",
          boxShadow: "0 12px 40px rgba(0,0,0,0.14), 0 0 0 0.5px rgba(0,0,0,0.1)",
          ...t.applyStyles("dark", {
            backgroundColor: "rgba(40, 40, 44, 0.9)",
            boxShadow: "0 12px 40px rgba(0,0,0,0.5), 0 0 0 0.5px rgba(255,255,255,0.12)",
          }),
        }),
        list: { padding: 6 },
      },
    },
    MuiMenuItem: {
      styleOverrides: { root: { borderRadius: 8, minHeight: 36 } },
    },
    MuiPopover: {
      defaultProps: { container: portalContainer },
      styleOverrides: { paper: { borderRadius: 12 } },
    },
    MuiAutocomplete: {
      defaultProps: { size: "small" },
      styleOverrides: {
        paper: ({ theme: t }) => ({
          borderRadius: 12,
          marginTop: 4,
          boxShadow: "0 12px 40px rgba(0,0,0,0.14), 0 0 0 0.5px rgba(0,0,0,0.1)",
          ...t.applyStyles("dark", {
            boxShadow: "0 12px 40px rgba(0,0,0,0.5), 0 0 0 0.5px rgba(255,255,255,0.12)",
          }),
        }),
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: { borderRadius: 18 },
      },
    },
    MuiLinearProgress: {
      styleOverrides: {
        root: { borderRadius: 4, height: 6 },
        bar: { borderRadius: 4 },
      },
    },
    MuiLink: {
      defaultProps: { underline: "hover" },
    },
    MuiAccordion: {
      defaultProps: { disableGutters: true, elevation: 0 },
      styleOverrides: {
        root: ({ theme: t }) => ({
          borderRadius: 12,
          border: `1px solid ${t.vars!.palette.divider}`,
          "&::before": { display: "none" },
        }),
      },
    },
    MuiSwitch: {
      defaultProps: { disableRipple: true },
      styleOverrides: {
        // The familiar rounded on/off switch: green when on.
        root: ({ theme: t, ownerState }) => {
          const small = ownerState.size === "small";
          const w = small ? 34 : 42;
          const h = small ? 20 : 26;
          const thumb = h - 4;
          return {
            width: w,
            height: h,
            padding: 0,
            margin: 8,
            overflow: "visible",
            "& .MuiSwitch-switchBase": {
              padding: 0,
              margin: 2,
              transitionDuration: "200ms",
              "&.Mui-checked": {
                transform: `translateX(${w - h}px)`,
                color: "#fff",
                "& + .MuiSwitch-track": {
                  backgroundColor: t.vars!.palette.success.light,
                  opacity: 1,
                  border: 0,
                },
              },
              "&.Mui-focusVisible .MuiSwitch-thumb": {
                outline: `3px solid rgba(${t.vars!.palette.primary.mainChannel} / 0.5)`,
                outlineOffset: 2,
              },
              "&.Mui-disabled + .MuiSwitch-track": { opacity: 0.4 },
              "&.Mui-disabled .MuiSwitch-thumb": { opacity: 0.8 },
            },
            "& .MuiSwitch-thumb": {
              boxSizing: "border-box",
              width: thumb,
              height: thumb,
              color: "#fff",
              boxShadow: "0 2px 4px rgba(0,0,0,0.2), 0 0 0 0.5px rgba(0,0,0,0.04)",
            },
            "& .MuiSwitch-track": {
              borderRadius: h / 2,
              opacity: 1,
              backgroundColor: "rgba(120, 120, 128, 0.24)",
              transition: "background-color 200ms",
              ...t.applyStyles("dark", { backgroundColor: "rgba(120, 120, 128, 0.36)" }),
            },
          };
        },
      },
    },
    MuiDivider: {
      styleOverrides: { root: ({ theme: t }) => ({ borderColor: t.vars!.palette.divider }) },
    },
  },
});

export { MONO_FONT };

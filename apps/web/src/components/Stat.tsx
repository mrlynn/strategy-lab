import Box from "@mui/material/Box";
import { FIGURE } from "@/fonts";
import Typography from "@mui/material/Typography";
import { rollFigures, toneOf } from "@/components/brand/rollFigures";

/**
 * One number with its label above and a short note below, the same everywhere:
 * Today, What I own, play-money pots, what-ifs and the buy check. The figure
 * counts up as it comes into view (see RollingNumber).
 */
export function Stat({
  label,
  value,
  children,
  sub,
  size = "medium",
  change,
  roll = true,
}: {
  label: React.ReactNode;
  /** The number. Can also be given as children. */
  value?: React.ReactNode;
  children?: React.ReactNode;
  sub?: React.ReactNode;
  /** "large" for the headline number of a page. */
  size?: "medium" | "large";
  /** A gain or loss behind this figure: the number pulses once in mint (up) or apricot (down). */
  change?: number | null;
  /** Count the figure up when it comes into view (default). False for figures that aren't amounts. */
  roll?: boolean;
}) {
  const v = value ?? children;
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography variant="body2" component="div" sx={{ color: "text.secondary" }}>
        {label}
      </Typography>
      <Typography
        component="div"
        sx={{
          fontWeight: 600,
          fontSize: size === "large" ? "1.75rem" : "1.375rem",
          lineHeight: 1.25,
          letterSpacing: "-0.015em",
          ...FIGURE,
          mt: 0.25,
        }}
      >
        {roll ? rollFigures(v, toneOf(change)) : v}
      </Typography>
      {sub && (
        <Typography variant="caption" component="div" sx={{ color: "text.secondary", mt: 0.25 }}>
          {sub}
        </Typography>
      )}
    </Box>
  );
}

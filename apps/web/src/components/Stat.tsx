import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";

/**
 * One number with its label above and a short note below, the same everywhere:
 * Today, What I own, play-money pots, what-ifs and the buy check.
 */
export function Stat({
  label,
  value,
  children,
  sub,
  size = "medium",
}: {
  label: React.ReactNode;
  /** The number. Can also be given as children. */
  value?: React.ReactNode;
  children?: React.ReactNode;
  sub?: React.ReactNode;
  /** "large" for the headline number of a page. */
  size?: "medium" | "large";
}) {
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
          fontVariantNumeric: "tabular-nums",
          mt: 0.25,
        }}
      >
        {value ?? children}
      </Typography>
      {sub && (
        <Typography variant="caption" component="div" sx={{ color: "text.secondary", mt: 0.25 }}>
          {sub}
        </Typography>
      )}
    </Box>
  );
}

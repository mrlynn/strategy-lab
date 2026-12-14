import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { BrandRule } from "./brand/BrandRule";

/**
 * The top of every page, laid out the same way everywhere: an optional small
 * label above, the large title, one line of plain-English context, optional
 * tags under it, and the page's main actions on the right.
 */
export function PageHeader({
  title,
  eyebrow,
  subtitle,
  meta,
  actions,
}: {
  title: React.ReactNode;
  /** A short label above the title, such as "Play-money pot". */
  eyebrow?: React.ReactNode;
  subtitle?: React.ReactNode;
  /** Small tags or chips under the subtitle. */
  meta?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <Stack
      component="header"
      direction={{ xs: "column", sm: "row" }}
      sx={{ gap: 2, alignItems: { xs: "stretch", sm: "flex-start" } }}
    >
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Box sx={{ mb: 1.25 }}>
          <BrandRule />
        </Box>
        {eyebrow && (
          <Typography
            variant="overline"
            component="p"
            sx={{ color: "text.secondary", display: "block", lineHeight: 1.4, mb: 0.5 }}
          >
            {eyebrow}
          </Typography>
        )}
        <Typography variant="h1" sx={{ overflowWrap: "anywhere" }}>
          {title}
        </Typography>
        {subtitle && (
          <Typography component="div" sx={{ color: "text.secondary", maxWidth: "75ch" }}>
            {subtitle}
          </Typography>
        )}
        {meta && (
          <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap", alignItems: "center", mt: 1.25 }}>
            {meta}
          </Stack>
        )}
      </Box>
      {actions && (
        <Stack
          direction="row"
          sx={{
            gap: 1,
            flexWrap: "wrap",
            alignItems: "center",
            flexShrink: 0,
            // Line the buttons up with the title, not the bottom of the block.
            mt: { sm: eyebrow ? 4.75 : 2 },
          }}
        >
          {actions}
        </Stack>
      )}
    </Stack>
  );
}

import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { FlaskIllustration, type FlaskScene } from "@/components/brand/FlaskIllustration";

/**
 * A calm "nothing here yet" with one clear next step, drawn with the lab's
 * flask instead of a blank box.
 *
 * - `scene` picks the drawing: `empty` (a list you haven't started), `search`
 *   (nothing matched) or `brewing` (it will appear by itself soon).
 * - `compact` is for inside a card that already has a heading: the drawing sits
 *   beside the words, with no dashed frame.
 */
export function EmptyState({
  scene = "empty",
  title,
  children,
  action,
  compact = false,
}: {
  scene?: FlaskScene;
  title?: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
  compact?: boolean;
}) {
  if (compact)
    return (
      <Stack direction="row" spacing={2.25} sx={{ alignItems: "center", py: 1.5, pr: 1 }}>
        <Box sx={{ flexShrink: 0 }}>
          <FlaskIllustration scene={scene} size={64} />
        </Box>
        <Box sx={{ minWidth: 0 }}>
          {title && (
            <Typography variant="subtitle1" component="p" sx={{ fontWeight: 600 }}>
              {title}
            </Typography>
          )}
          {children && (
            <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 560 }}>
              {children}
            </Typography>
          )}
          {action && <Box sx={{ pt: 1.25 }}>{action}</Box>}
        </Box>
      </Stack>
    );

  return (
    <Stack
      spacing={1.5}
      sx={{
        alignItems: "center",
        textAlign: "center",
        py: { xs: 4.5, sm: 6 },
        px: 3,
        borderRadius: "16px",
        border: "1.5px dashed var(--mui-palette-divider)",
      }}
    >
      <Box sx={{ mb: 0.5 }}>
        <FlaskIllustration scene={scene} size={112} />
      </Box>
      {title && (
        <Typography variant="h3" component="h2" data-jump-skip>
          {title}
        </Typography>
      )}
      {children && (
        <Typography color="text.secondary" sx={{ maxWidth: 460 }}>
          {children}
        </Typography>
      )}
      {action && <Box sx={{ pt: 1 }}>{action}</Box>}
    </Stack>
  );
}

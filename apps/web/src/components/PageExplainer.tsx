import LightbulbOutlined from "@mui/icons-material/LightbulbOutlined";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";

/** The one-line "what does this page mean?" answer at the top of a beginner page. */
export function PageExplainer({ children }: { children: React.ReactNode }) {
  return (
    <Stack
      direction="row"
      spacing={1.5}
      component="aside"
      aria-label="What this page means"
      sx={{
        alignItems: "flex-start",
        px: 2,
        py: 1.5,
        borderRadius: "12px",
        bgcolor: "rgba(var(--mui-palette-primary-mainChannel) / 0.07)",
      }}
    >
      <LightbulbOutlined sx={{ mt: 0.15, fontSize: 20, color: "primary.main" }} />
      <Typography variant="body2" sx={{ color: "text.primary" }}>
        <b>What this page means: </b>
        {children}
      </Typography>
    </Stack>
  );
}

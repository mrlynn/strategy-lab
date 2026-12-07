import HelpOutline from "@mui/icons-material/HelpOutlineOutlined";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";

/** The one-line "what does this page mean?" answer at the top of a beginner page. */
export function PageExplainer({ children }: { children: React.ReactNode }) {
  return (
    <Stack
      direction="row"
      spacing={1.5}
      sx={{
        alignItems: "flex-start",
        p: 1.5,
        borderRadius: 1,
        bgcolor: "action.hover",
      }}
    >
      <HelpOutline color="primary" sx={{ mt: 0.25 }} />
      <Typography variant="body2">
        <b>What this page means: </b>
        {children}
      </Typography>
    </Stack>
  );
}

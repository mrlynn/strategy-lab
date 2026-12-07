import Alert, { type AlertColor } from "@mui/material/Alert";
import AlertTitle from "@mui/material/AlertTitle";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import type { Verdict } from "@strategy-lab/shared";

const SEVERITY: Record<Verdict["level"], AlertColor> = {
  good: "success",
  caution: "warning",
  warning: "error",
  info: "info",
};

const LABEL: Record<Verdict["level"], string> = {
  good: "Verdict: worth a closer look",
  caution: "Verdict: not convincing yet",
  warning: "Verdict: don't trust this one",
  info: "Verdict: nothing to judge",
};

/** The report's plain answer to "should I trust this?", shown first. */
export function VerdictBanner({ verdict }: { verdict: Verdict }) {
  return (
    <Alert
      severity={SEVERITY[verdict.level]}
      variant="outlined"
      sx={{ "& .MuiAlert-message": { width: "100%" } }}
    >
      <AlertTitle sx={{ fontWeight: 700 }}>{LABEL[verdict.level]}</AlertTitle>
      <Typography variant="body1" sx={{ mb: verdict.details.length ? 1 : 0 }}>
        {verdict.headline}
      </Typography>
      {verdict.details.length > 0 && (
        <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
          {verdict.details.map((d) => (
            <Typography key={d} component="li" variant="body2">
              {d}
            </Typography>
          ))}
        </Box>
      )}
    </Alert>
  );
}

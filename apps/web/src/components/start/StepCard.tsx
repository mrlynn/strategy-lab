import CheckCircle from "@mui/icons-material/CheckCircle";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";

/** One numbered step on the Start here page. */
export function StepCard({
  n,
  title,
  why,
  done,
  current,
  optional,
  children,
}: {
  n: number;
  title: string;
  why: React.ReactNode;
  done: boolean;
  current: boolean;
  optional?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Card
      variant="outlined"
      sx={{
        borderColor: current ? "primary.main" : undefined,
        borderWidth: current ? 2 : 1,
        opacity: done && !current ? 0.92 : 1,
      }}
    >
      <CardContent>
        <Stack direction="row" spacing={2} sx={{ alignItems: "flex-start" }}>
          {done ? (
            <CheckCircle color="success" sx={{ fontSize: 40 }} aria-label="Done" />
          ) : (
            <Avatar
              sx={{
                width: 40,
                height: 40,
                fontWeight: 700,
                bgcolor: current ? "primary.main" : "action.disabledBackground",
                color: current ? "primary.contrastText" : "text.secondary",
              }}
            >
              {n}
            </Avatar>
          )}
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap" }}>
              <Typography variant="h2" component="h2">
                {title}
              </Typography>
              {optional && <Chip size="small" label="Optional" variant="outlined" />}
              {current && <Chip size="small" color="primary" label="Next" />}
            </Stack>
            <Typography color="text.secondary" sx={{ mt: 0.5, mb: 2 }}>
              <b>Why:</b> {why}
            </Typography>
            {children}
          </Box>
        </Stack>
      </CardContent>
    </Card>
  );
}

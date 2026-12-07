import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { signIn } from "@/auth";

const ERRORS: Record<string, string> = {
  AccessDenied: "That GitHub account isn't allowed to use this app.",
  Configuration: "Sign-in is misconfigured. Check the AUTH_* environment variables.",
};

/** Keep only the path of a callback URL, so sign-in can never redirect off-site. */
function sameOriginPath(callbackUrl?: string): string {
  if (!callbackUrl) return "/";
  try {
    const url = new URL(callbackUrl, "http://localhost");
    return url.pathname.startsWith("/sign-in") ? "/" : url.pathname + url.search;
  } catch {
    return "/";
  }
}

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; callbackUrl?: string }>;
}) {
  const { error, callbackUrl } = await searchParams;
  const redirectTo = sameOriginPath(callbackUrl);
  return (
    <Box sx={{ minHeight: "100vh", display: "grid", placeItems: "center", p: 2 }}>
      <Card sx={{ width: "100%", maxWidth: 400 }}>
        <CardContent>
          <Stack spacing={2}>
            <Typography variant="h1">Strategy Lab</Typography>
            <Typography color="text.secondary">Sign in to continue.</Typography>
            {error && (
              <Alert severity="error">{ERRORS[error] ?? "Sign-in failed. Try again."}</Alert>
            )}
            <form
              action={async () => {
                "use server";
                await signIn("github", { redirectTo });
              }}
            >
              <Button type="submit" variant="contained" fullWidth size="large">
                Sign in with GitHub
              </Button>
            </form>
          </Stack>
        </CardContent>
      </Card>
    </Box>
  );
}

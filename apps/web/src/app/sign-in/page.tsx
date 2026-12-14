import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Divider from "@mui/material/Divider";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { AuthError } from "next-auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { signIn } from "@/auth";
import { BrandHairline } from "@/components/brand/BrandRule";
import { PageWatermark } from "@/components/brand/PageWatermark";
import { AppMark } from "@/components/nav/AppMark";
import { signInMethods } from "@/env";
import { viaPhone } from "@/lib/phone/session";

const ERRORS: Record<string, string> = {
  AccessDenied: "That account isn't allowed to use this app.",
  CredentialsSignin: "That user name and password don't match. Try again.",
  too_many_tries: "Too many wrong tries. Wait 15 minutes, then try again.",
  Configuration: "Sign-in is set up wrong. Run npm run doctor to see what's missing.",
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
  searchParams: Promise<{ error?: string; code?: string; callbackUrl?: string }>;
}) {
  const { error, code, callbackUrl } = await searchParams;
  const redirectTo = sameOriginPath(callbackUrl);
  // On a phone, sign-in is by the QR code from the computer's Settings: the
  // usual sign-in links point back at the computer, and a password box open to
  // the whole home network is a door worth keeping shut.
  const onPhone = viaPhone(await headers());
  const methods = onPhone ? [] : signInMethods();
  const message = error
    ? (ERRORS[code ?? ""] ?? ERRORS[error] ?? "Sign-in failed. Try again.")
    : null;

  async function signInWithPassword(formData: FormData) {
    "use server";
    if (viaPhone(await headers())) redirect("/sign-in");
    try {
      await signIn("password", {
        username: formData.get("username"),
        password: formData.get("password"),
        redirectTo,
      });
    } catch (err) {
      // A successful sign-in "throws" a redirect: let that through.
      if (err instanceof AuthError) {
        const params = new URLSearchParams({ error: err.type, callbackUrl: redirectTo });
        const errCode = (err as { code?: unknown }).code;
        if (typeof errCode === "string") params.set("code", errCode);
        redirect(`/sign-in?${params}`);
      }
      throw err;
    }
  }

  return (
    <Box sx={{ minHeight: "100vh", display: "grid", placeItems: "center", p: 2 }}>
      <BrandHairline />
      <PageWatermark />
      <Card sx={{ width: "100%", maxWidth: 380, position: "relative", zIndex: 1 }}>
        <CardContent sx={{ p: 4, "&:last-child": { pb: 4 } }}>
          <Stack spacing={2.5} sx={{ alignItems: "center", textAlign: "center" }}>
            <AppMark size={64} animation="intro" />
            <div>
              <Typography variant="h1">Strategy Lab</Typography>
              <Typography color="text.secondary">
                Test trading ideas with pretend money before risking real money.
              </Typography>
            </div>
            {message && <Alert severity="error">{message}</Alert>}
            {onPhone && (
              <Alert severity="info" sx={{ textAlign: "left" }}>
                To use Strategy Lab on this phone, go to your computer and open{" "}
                <b>Settings &gt; Use on your phone</b>. Press <b>Pair a phone</b> and scan the code
                with this phone&apos;s camera.
              </Alert>
            )}
            {methods.includes("password") && (
              <form action={signInWithPassword} style={{ width: "100%" }}>
                <Stack spacing={1.5}>
                  <TextField
                    name="username"
                    label="User name"
                    autoComplete="username"
                    required
                    fullWidth
                    autoFocus
                  />
                  <TextField
                    name="password"
                    label="Password"
                    type="password"
                    autoComplete="current-password"
                    required
                    fullWidth
                  />
                  <Button type="submit" variant="contained" fullWidth size="large">
                    Sign in
                  </Button>
                </Stack>
              </form>
            )}
            {methods.includes("password") && methods.length > 1 && (
              <Divider flexItem sx={{ color: "text.secondary", typography: "body2" }}>
                or
              </Divider>
            )}
            {methods.includes("google") && (
              <form
                style={{ width: "100%" }}
                action={async () => {
                  "use server";
                  await signIn("google", { redirectTo });
                }}
              >
                <Button
                  type="submit"
                  variant={methods[0] === "google" ? "contained" : "outlined"}
                  fullWidth
                  size="large"
                >
                  Sign in with Google
                </Button>
              </form>
            )}
            {methods.includes("github") && (
              <form
                style={{ width: "100%" }}
                action={async () => {
                  "use server";
                  await signIn("github", { redirectTo });
                }}
              >
                <Button
                  type="submit"
                  variant={methods[0] === "github" ? "contained" : "outlined"}
                  fullWidth
                  size="large"
                >
                  Sign in with GitHub
                </Button>
              </form>
            )}
          </Stack>
        </CardContent>
      </Card>
    </Box>
  );
}

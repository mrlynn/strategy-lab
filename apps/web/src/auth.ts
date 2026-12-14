import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import GitHub from "next-auth/providers/github";
import Google from "next-auth/providers/google";
import type { Provider } from "next-auth/providers";
import { emailList, getWebEnv, signInMethods } from "./env";
import { checkCredentials, clearFailures, recordFailure, tooManyTries } from "./lib/password";
import { phoneAccess, viaPhone } from "./lib/phone/session";

class TooManyTries extends CredentialsSignin {
  override code = "too_many_tries";
}

function clientAddress(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip") || "local";
}

/** Only the ways to sign in that are set up in .env.local are turned on. */
function providers(): Provider[] {
  const env = getWebEnv();
  const on = signInMethods(env);
  const list: Provider[] = [];
  if (on.includes("github")) list.push(GitHub);
  if (on.includes("google")) list.push(Google);
  if (on.includes("password"))
    list.push(
      Credentials({
        id: "password",
        name: "Password",
        credentials: { username: {}, password: {} },
        async authorize(credentials, request) {
          const username = typeof credentials?.username === "string" ? credentials.username : "";
          const password = typeof credentials?.password === "string" ? credentials.password : "";
          const who = clientAddress(request);
          if (tooManyTries(who)) throw new TooManyTries();
          const ok = await checkCredentials(username.slice(0, 200), password.slice(0, 1000), {
            username: env.APP_USERNAME!,
            passwordHash: env.APP_PASSWORD_HASH!,
          });
          if (!ok) {
            recordFailure(who);
            return null;
          }
          clearFailures(who);
          return { id: "password-user", name: env.APP_USERNAME! };
        },
      }),
    );
  return list;
}

export const { handlers, auth, signIn, signOut } = NextAuth(() => ({
  providers: providers(),
  // JWT sessions: no sessions collection, nothing auth-related in MongoDB.
  session: { strategy: "jwt", maxAge: 7 * 24 * 60 * 60 },
  pages: { signIn: "/sign-in", error: "/sign-in" },
  callbacks: {
    // Single-user app: only the configured account may sign in, whichever way is used.
    signIn({ account, profile }) {
      const env = getWebEnv();
      switch (account?.provider) {
        case "github": {
          const login = typeof profile?.login === "string" ? profile.login : "";
          return login.toLowerCase() === (env.ALLOWED_GITHUB_LOGIN ?? "").toLowerCase();
        }
        case "google": {
          const email = typeof profile?.email === "string" ? profile.email.toLowerCase() : "";
          return (
            profile?.email_verified === true && emailList(env.ALLOWED_GOOGLE_EMAIL).includes(email)
          );
        }
        case "password":
          // authorize() above already checked the user name and password.
          return true;
        default:
          return false;
      }
    },
    // Phone sign-ins (Settings > Use on your phone) carry a marker the session can see.
    session({ session, token }) {
      if (token.phone === true)
        (session as typeof session & { phone?: { gen: number } }).phone = {
          gen: typeof token.pairGen === "number" ? token.pairGen : -1,
        };
      return session;
    },
    // Used by the proxy: unauthenticated requests are sent to /sign-in.
    async authorized({ auth: session, request }) {
      if (!session?.user) return false;
      const phone = (session as typeof session & { phone?: { gen: number } }).phone;
      if (phone) {
        // A phone sign-in works only through the phone port, while it's on, and
        // until "Sign out every phone" is pressed.
        if (!viaPhone(request.headers)) return false;
        const access = await phoneAccess().catch(() => null);
        if (!access?.on || access.gen !== phone.gen) return false;
      }
      return true;
    },
  },
}));

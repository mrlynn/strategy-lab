import NextAuth from "next-auth";
import GitHub from "next-auth/providers/github";
import { getWebEnv } from "./env";

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [GitHub],
  // JWT sessions: no sessions collection, nothing auth-related in MongoDB.
  session: { strategy: "jwt", maxAge: 7 * 24 * 60 * 60 },
  pages: { signIn: "/sign-in", error: "/sign-in" },
  callbacks: {
    // Single-user app: only the configured GitHub login may sign in.
    signIn({ account, profile }) {
      if (account?.provider !== "github") return false;
      const login = typeof profile?.login === "string" ? profile.login : "";
      return login.toLowerCase() === getWebEnv().ALLOWED_GITHUB_LOGIN.toLowerCase();
    },
    // Used by the proxy: unauthenticated requests are sent to /sign-in.
    authorized({ auth: session }) {
      return Boolean(session?.user);
    },
  },
});

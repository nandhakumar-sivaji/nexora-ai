import NextAuth, { type NextAuthConfig } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { backend } from "@/lib/backend";
import type { AuthResult, Me } from "@/types/api";

export const ssoEnabled = Boolean(process.env.OIDC_ISSUER_URL && process.env.OIDC_CLIENT_ID);

const providers: NextAuthConfig["providers"] = [
  Credentials({
    // Our server actions log in at the API first and hand the result over here. This
    // endpoint is public, so the tokens are checked with the API before they are used.
    credentials: { access_token: {}, refresh_token: {} },
    async authorize({ access_token, refresh_token }) {
      if (typeof access_token !== "string" || typeof refresh_token !== "string") return null;
      try {
        await backend<AuthResult>("/auth/refresh", { body: { refresh_token } });
        const { user } = await backend<Me>("/auth/me", { token: access_token });
        return {
          id: user.id,
          name: user.full_name,
          email: user.email,
          refreshToken: refresh_token,
        };
      } catch {
        return null;
      }
    },
  }),
];

if (ssoEnabled) {
  providers.push({
    id: "sso",
    name: "Single sign-on",
    type: "oidc",
    issuer: process.env.OIDC_ISSUER_URL,
    clientId: process.env.OIDC_CLIENT_ID,
    clientSecret: process.env.OIDC_CLIENT_SECRET,
  });
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers,
  session: { strategy: "jwt", maxAge: 14 * 24 * 60 * 60 },
  pages: { signIn: "/login", error: "/login" },
  callbacks: {
    async jwt({ token, user, account }) {
      if (account?.type === "oidc") {
        const result = await backend<AuthResult>("/auth/oidc", {
          body: { id_token: account.id_token },
        });
        token.sub = result.user.id;
        token.refreshToken = result.refresh_token;
      } else if (user && "refreshToken" in user) {
        token.refreshToken = user.refreshToken;
      }
      return token;
    },
    // The browser can read the session, so the refresh token is never added to it.
    session: ({ session }) => session,
  },
});

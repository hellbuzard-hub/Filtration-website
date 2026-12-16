import type { NextAuthConfig } from "next-auth";

/**
 * Lightweight Auth.js config shared with `proxy.ts`. It must not import the
 * database — the proxy only needs to read the signed JWT.
 */
export const authConfig = {
  pages: { signIn: "/account/login" },
  session: { strategy: "jwt", maxAge: 60 * 60 * 8 }, // 8h sessions
  trustHost: true,
  providers: [], // added in auth.ts
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role ?? "CUSTOMER";
      }
      return session;
    },
    /** Coarse gate run by the proxy. Pages/actions re-check with requireAdmin(). */
    authorized({ auth, request: { nextUrl } }) {
      const path = nextUrl.pathname;
      if (path.startsWith("/admin") || path.startsWith("/api/admin")) {
        return auth?.user?.role === "ADMIN";
      }
      if (path.startsWith("/account") && !path.startsWith("/account/login") && !path.startsWith("/account/register")) {
        return !!auth?.user;
      }
      return true;
    },
  },
} satisfies NextAuthConfig;

import type { NextAuthConfig } from "next-auth";

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * Whether session cookies are Secure, decided once from the site's address
 * so the proxy and the server always agree. Left to itself, Auth.js picks
 * from each request's forwarded protocol, which the two can see differently:
 * on a local Worker the proxy saw https and the server http, so the proxy
 * never found the session the server had set.
 *
 * Always true, except for a local preview served over plain http on a
 * loopback address (http://localhost:8787, http://127.0.0.1:3123). A missing
 * or unreadable address counts as remote.
 */
export function secureCookiesFor(siteUrl: string | undefined): boolean {
  try {
    const url = new URL(siteUrl ?? "");
    return !(url.protocol === "http:" && LOOPBACK.has(url.hostname));
  } catch {
    return true;
  }
}

/**
 * Lightweight Auth.js config shared with `proxy.ts`. It must not import the
 * database — the proxy only needs to read the signed JWT.
 */
export const authConfig = {
  pages: { signIn: "/account/login" },
  session: { strategy: "jwt", maxAge: 60 * 60 * 8 }, // 8h sessions
  useSecureCookies: secureCookiesFor(process.env.NEXT_PUBLIC_SITE_URL),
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

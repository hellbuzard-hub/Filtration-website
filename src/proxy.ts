import NextAuth from "next-auth";
import { authConfig } from "./auth.config";

// Runs before /admin and /account routes: redirects unauthenticated or
// non-admin users using the `authorized` callback in auth.config.ts.
// Pages and server actions re-check with requireAdmin() (defence in depth).
const { auth } = NextAuth(authConfig);

export default auth;

export const config = {
  matcher: ["/admin/:path*", "/api/admin/:path*", "/account/:path*"],
};

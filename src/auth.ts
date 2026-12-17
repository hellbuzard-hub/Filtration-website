import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { authConfig } from "./auth.config";
import { db } from "@/lib/db";
import { loginSchema } from "@/lib/validation";
import { clientIp, LIMITS, rateLimit } from "@/lib/rate-limit";
import { logError } from "@/lib/log";

class RateLimited extends CredentialsSignin {
  code = "rate_limited";
}

// Compare against a real hash when the user doesn't exist so response timing
// stays uniform (prevents user enumeration). Computed once, lazily.
let dummyHash: string | undefined;
const getDummyHash = () => (dummyHash ??= bcrypt.hashSync(crypto.randomUUID(), 12));

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  logger: {
    // Failed sign-ins are expected traffic; don't dump a stack trace for each
    // (and never log the submitted credentials). Real errors still log.
    error(error) {
      if (error instanceof CredentialsSignin) return;
      logError(`[auth] ${error.name}`, error.cause ?? error);
    },
  },
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(raw, request) {
        const parsed = loginSchema.safeParse(raw);
        if (!parsed.success) return null;
        const { email, password } = parsed.data;

        const ip = clientIp(request.headers);
        const byIp = await rateLimit(`login:ip:${ip}`, LIMITS.auth);
        const byEmail = await rateLimit(`login:email:${email}`, LIMITS.auth);
        if (!byIp.ok || !byEmail.ok) throw new RateLimited();

        const user = await db().user.findUnique({ where: { email } });
        const valid = await bcrypt.compare(password, user?.passwordHash ?? getDummyHash());
        if (!user || !valid) return null;

        return { id: user.id, email: user.email, name: user.name, role: user.role };
      },
    }),
  ],
});

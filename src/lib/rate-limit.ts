import "server-only";

import { createHash } from "node:crypto";
import { db } from "./db";
import { logError } from "@/lib/log";

/**
 * Fixed-window rate limiter, counted in PostgreSQL so every server instance
 * shares the same counts (serverless hosts run several at once).
 *
 * One statement per check: it starts a new window when the old one has
 * expired, otherwise adds one, and returns the count. Keys are stored as
 * SHA-256 hashes, so the table never holds an email address or IP.
 */
export type RateLimitResult = {
  ok: boolean;
  remaining: number;
  retryAfterSeconds: number;
};

export async function rateLimit(
  key: string,
  { limit, windowMs }: { limit: number; windowMs: number },
): Promise<RateLimitResult> {
  const hashed = createHash("sha256").update(key).digest("base64url");
  try {
    const [row] = await db().$queryRaw<{ count: number; resetAt: Date }[]>`
      INSERT INTO "RateLimit" ("key", "count", "resetAt")
      VALUES (${hashed}, 1, now() + ${windowMs}::integer * interval '1 millisecond')
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE WHEN "RateLimit"."resetAt" <= now() THEN 1 ELSE "RateLimit"."count" + 1 END,
        "resetAt" = CASE WHEN "RateLimit"."resetAt" <= now() THEN EXCLUDED."resetAt" ELSE "RateLimit"."resetAt" END
      RETURNING "count", "resetAt"`;
    if (Math.random() < 0.01) await sweep();
    const ok = row.count <= limit;
    return {
      ok,
      remaining: Math.max(0, limit - row.count),
      retryAfterSeconds: ok ? 0 : Math.max(1, Math.ceil((row.resetAt.getTime() - Date.now()) / 1000)),
    };
  } catch (err) {
    // A limiter fault shouldn't take sign-in and checkout down with it.
    logError("[rate-limit] check failed, allowing the request", err);
    return { ok: true, remaining: 0, retryAfterSeconds: 0 };
  }
}

/** Drop windows that ended over an hour ago, so the table stays small. */
async function sweep() {
  await db().rateLimit.deleteMany({ where: { resetAt: { lt: new Date(Date.now() - 3_600_000) } } });
}

/** Preset policies. */
export const LIMITS = {
  auth: { limit: 5, windowMs: 60_000 }, // 5 login/register attempts per minute
  checkout: { limit: 10, windowMs: 60_000 },
  cartPrice: { limit: 60, windowMs: 60_000 },
  // Subscription changes and account edits, per user.
  accountWrite: { limit: 60, windowMs: 60_000 },
} as const;

/**
 * Client IP from proxy headers. Only trustworthy behind a proxy that overwrites
 * these headers (Vercel does). If you self-host, make sure your reverse proxy
 * sets x-real-ip / x-forwarded-for itself rather than passing client values through.
 */
export function clientIp(headers: Headers): string {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip") || "unknown";
}

import "server-only";

import { createHash } from "node:crypto";
import { db } from "./db";
import { runtimeHost, type RuntimeHost } from "@/lib/deployment";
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

/** The key for requests without a usable client address. They share one bucket. */
export const UNKNOWN_CLIENT = "unknown";

/**
 * The client address for rate limit keys, read from the headers the host's
 * own edge sets.
 *
 * - Workers: CF-Connecting-IP, which Cloudflare sets to the address that
 *   connected to it. X-Forwarded-For and X-Real-IP are ignored there, since
 *   they can carry values the client sent.
 * - Node.js: the first X-Forwarded-For entry, then X-Real-IP. Only
 *   trustworthy behind a proxy that overwrites them, as Vercel does. If you
 *   self-host, make sure your reverse proxy sets them itself rather than
 *   passing client values through.
 *
 * A missing or malformed address gets UNKNOWN_CLIENT on either host.
 */
export function clientIp(headers: Headers, host: RuntimeHost = runtimeHost()): string {
  if (host === "workers") return normalizeIp(headers.get("cf-connecting-ip")) ?? UNKNOWN_CLIENT;
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip") || UNKNOWN_CLIENT;
}

const IPV4_PART = "(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)";
const IPV4 = new RegExp(`^${IPV4_PART}(?:\\.${IPV4_PART}){3}$`);

/**
 * One IPv4 or IPv6 address, spelled one way so that "2001:DB8::1" and
 * "2001:db8:0:0:0:0:0:1" share a key. Null for anything else: a list, a
 * port, a zone index or a host name.
 */
export function normalizeIp(value: string | null): string | null {
  const ip = value?.trim() ?? "";
  if (ip.length === 0 || ip.length > 45) return null;
  if (IPV4.test(ip)) return ip;
  if (!ip.includes(":") || /[^0-9a-fA-F:.]/.test(ip)) return null;
  try {
    // The URL parser accepts only a valid IPv6 address between the brackets,
    // and writes it in its shortest lower-case form.
    return new URL(`http://[${ip}]/`).hostname.slice(1, -1);
  } catch {
    return null;
  }
}

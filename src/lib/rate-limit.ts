import "server-only";

/**
 * Fixed-window rate limiter.
 *
 * This in-memory store is per server instance — fine for local dev and a single
 * Node server. For multi-instance/serverless production, swap `store` for a
 * shared backend (e.g. Redis/Upstash) with the same interface.
 */
type Bucket = { count: number; resetAt: number };
const store = new Map<string, Bucket>();

export type RateLimitResult = {
  ok: boolean;
  remaining: number;
  retryAfterSeconds: number;
};

export function rateLimit(key: string, { limit, windowMs }: { limit: number; windowMs: number }): RateLimitResult {
  const now = Date.now();
  const bucket = store.get(key);

  if (!bucket || bucket.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    sweep(now);
    return { ok: true, remaining: limit - 1, retryAfterSeconds: 0 };
  }

  bucket.count += 1;
  const ok = bucket.count <= limit;
  return {
    ok,
    remaining: Math.max(0, limit - bucket.count),
    retryAfterSeconds: ok ? 0 : Math.ceil((bucket.resetAt - now) / 1000),
  };
}

// Occasionally drop expired buckets so the map can't grow without bound.
let lastSweep = 0;
function sweep(now: number) {
  if (now - lastSweep < 60_000) return;
  lastSweep = now;
  for (const [k, b] of store) if (b.resetAt <= now) store.delete(k);
}

/** Preset policies. */
export const LIMITS = {
  auth: { limit: 5, windowMs: 60_000 }, // 5 login/register attempts per minute
  checkout: { limit: 10, windowMs: 60_000 },
  // Subscription changes and account edits, per user.
  accountWrite: { limit: 60, windowMs: 60_000 },
  // Service requests from visitors, per IP and per email.
  serviceRequest: { limit: 5, windowMs: 10 * 60_000 },
} as const;

/**
 * Client IP from proxy headers. Only trustworthy behind a proxy that overwrites
 * these headers (Vercel does). If you self-host, make sure your reverse proxy
 * sets x-real-ip / x-forwarded-for itself rather than passing client values through.
 */
export function clientIp(headers: Headers): string {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip") || "unknown";
}

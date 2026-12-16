import "server-only";
import { NextResponse } from "next/server";
import type { z } from "zod";
import { clientIp, rateLimit, type RateLimitResult } from "./rate-limit";

/** JSON error with no internal details (stack traces/DB errors stay in server logs). */
export function jsonError(status: number, error: string, extra?: Record<string, unknown>, headers?: HeadersInit) {
  return NextResponse.json({ error, ...extra }, { status, headers });
}

export function tooManyRequests(rl: RateLimitResult) {
  return jsonError(429, "Too many requests. Please wait a moment and try again.", undefined, {
    "Retry-After": String(rl.retryAfterSeconds),
  });
}

/**
 * CSRF defence for cookie-authenticated JSON endpoints: browsers always send
 * Origin on cross-site POSTs, so require it to match the host we're serving.
 */
export function isSameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** Read a small JSON body (size-capped) and validate it with zod. */
export async function readJson<S extends z.ZodType>(
  req: Request,
  schema: S,
  maxBytes = 16_384,
): Promise<{ ok: true; data: z.infer<S> } | { ok: false; response: NextResponse }> {
  if (!req.headers.get("content-type")?.includes("application/json")) {
    return { ok: false, response: jsonError(415, "Expected application/json") };
  }
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > maxBytes) return { ok: false, response: jsonError(413, "Request too large") };
  const text = await req.text();
  if (text.length > maxBytes) return { ok: false, response: jsonError(413, "Request too large") };

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, response: jsonError(400, "Malformed JSON") };
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      response: jsonError(400, "Invalid request", {
        issues: parsed.error.issues.slice(0, 5).map((i) => ({ path: i.path.join("."), message: i.message })),
      }),
    };
  }
  return { ok: true, data: parsed.data };
}

export function limitByIp(req: Request, bucket: string, policy: { limit: number; windowMs: number }) {
  return rateLimit(`${bucket}:${clientIp(req.headers)}`, policy);
}

/**
 * Post-sign-in destinations are always reduced to a same-origin relative path,
 * which rules out open redirects (`//evil.com`, `https://evil.com`, `/\evil.com`).
 * Absolute URLs (Auth.js's proxy sends e.g. `http://host/admin`) keep only
 * their path, query and hash.
 */
export function safeCallbackUrl(raw: unknown, fallback = "/account"): string {
  if (typeof raw !== "string" || raw.length > 300) return fallback;
  if (/[\u0000-\u001F\u007F\\]/.test(raw)) return fallback;

  let path = raw;
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) {
    if (!/^https?:\/\//i.test(raw)) return fallback; // javascript:, data:, …
    try {
      const u = new URL(raw);
      path = `${u.pathname}${u.search}${u.hash}`;
    } catch {
      return fallback;
    }
  }
  if (!path.startsWith("/") || path.startsWith("//")) return fallback;
  // Don't bounce back to the auth pages themselves.
  if (path.startsWith("/account/login") || path.startsWith("/account/register")) return fallback;
  return path;
}

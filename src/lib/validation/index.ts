// zod schemas shared by client forms and server handlers.
// The server ALWAYS re-validates — client validation is for UX only.
import { z } from "zod";
// ─────────── primitives ───────────

/**
 * A path on this site such as `/products/x-1.svg`. Rejects `//host/...`
 * (protocol-relative, i.e. another origin), `..` segments, schemes and
 * anything outside a conservative character set.
 */
export const isSameOriginPath = (s: string) => /^\/(?!\/)[\w\-./]+$/.test(s) && !s.includes("..");

/** cuid-style ids produced by Prisma @default(cuid()). */
export const idSchema = z
  .string()
  .min(20)
  .max(40)
  .regex(/^[a-z0-9]+$/i, "Invalid id");

export const slugSchema = z
  .string()
  .min(2)
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Lowercase letters, numbers and dashes only");

/**
 * Free-text that will be rendered back to users. React escapes on output, but we
 * also strip control chars and angle brackets so stored data is inert anywhere
 * else it might be rendered (emails, CSV exports, admin tooling).
 */
export const safeText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((s) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F<>]/g, ""));

// ─────────── auth ───────────

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email().max(254));

export const passwordSchema = z
  .string()
  .min(10, "At least 10 characters")
  .max(128)
  .regex(/[a-z]/i, "Include a letter")
  .regex(/[0-9]/, "Include a number");

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
});

export const registerSchema = z.object({
  name: safeText(80).pipe(z.string().min(1, "Name is required")),
  email: emailSchema,
  password: passwordSchema,
});

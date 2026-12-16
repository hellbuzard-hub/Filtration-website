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

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));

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

// ─────────── locations and subscriptions ───────────

export const US_STATES = [
  "AL",
  "AK",
  "AZ",
  "AR",
  "CA",
  "CO",
  "CT",
  "DE",
  "DC",
  "FL",
  "GA",
  "HI",
  "ID",
  "IL",
  "IN",
  "IA",
  "KS",
  "KY",
  "LA",
  "ME",
  "MD",
  "MA",
  "MI",
  "MN",
  "MS",
  "MO",
  "MT",
  "NE",
  "NV",
  "NH",
  "NJ",
  "NM",
  "NY",
  "NC",
  "ND",
  "OH",
  "OK",
  "OR",
  "PA",
  "RI",
  "SC",
  "SD",
  "TN",
  "TX",
  "UT",
  "VT",
  "VA",
  "WA",
  "WV",
  "WI",
  "WY",
] as const;

const required = (max: number, label: string) => safeText(max).pipe(z.string().min(1, `${label} is required`));
const optional = (max: number) => safeText(max).transform((s) => s || undefined);

export const locationSchema = z.object({
  name: required(60, "Name"),
  kind: z.enum(["HOME", "BUSINESS"]),
  line1: required(120, "Street address"),
  line2: optional(120),
  city: required(60, "City"),
  region: z.enum(US_STATES, { error: "Choose a state" }),
  postalCode: z
    .string()
    .trim()
    .regex(/^\d{5}(-\d{4})?$/, "Enter a 5-digit ZIP code"),
  poNumber: optional(40),
});

/** yyyy-mm-dd, a real date, not in the future and at most 5 years back. */
export const pastDaySchema = (today: string) =>
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a date")
    .refine(
      (s) => !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s),
      "Enter a real date",
    )
    .refine((s) => s <= today, "That date is in the future")
    .refine((s) => s >= `${Number(today.slice(0, 4)) - 5}${today.slice(4)}`, "Use a date in the last 5 years");

export const newSubscriptionSchema = (today: string) =>
  z.object({
    locationId: idSchema,
    variantId: idSchema,
    label: required(60, "Where it's installed"),
    quantity: z.coerce.number().int("Whole numbers only").min(1).max(500),
    intervalDays: z.coerce.number().int(),
    installedOn: pastDaySchema(today),
    plan: z.enum(["value", "good", "best", "industrial"]),
  });

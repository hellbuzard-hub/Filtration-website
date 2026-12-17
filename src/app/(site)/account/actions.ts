"use server";

import { headers } from "next/headers";
import { AuthError } from "next-auth";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { signIn, signOut } from "@/auth";
import { db } from "@/lib/db";
import { clientIp, LIMITS, rateLimit } from "@/lib/rate-limit";
import { loginSchema, registerSchema } from "@/lib/validation";
import { safeCallbackUrl } from "@/lib/safe-redirect";

export type AuthFormState = {
  error?: string;
  fieldErrors?: Partial<Record<"name" | "email" | "password", string[]>>;
  /** Echoed back so the form keeps what the user typed (never the password). */
  values?: { name?: string; email?: string };
};

const str = (v: FormDataEntryValue | null) => (typeof v === "string" ? v : "");

export async function loginAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const raw = { email: str(formData.get("email")), password: str(formData.get("password")) };
  const values = { email: raw.email.slice(0, 254) };
  const parsed = loginSchema.safeParse(raw);
  if (!parsed.success) {
    return { error: "Enter a valid email and password.", values };
  }

  try {
    // Rate limiting (per IP and per email) happens inside authorize().
    await signIn("credentials", {
      ...parsed.data,
      redirectTo: safeCallbackUrl(formData.get("callbackUrl")),
    });
  } catch (error) {
    if (error instanceof AuthError) {
      const rateLimited = "code" in error && error.code === "rate_limited";
      return {
        error: rateLimited
          ? "Too many sign-in attempts. Please wait a minute and try again."
          : "That email and password don't match an account.",
        values,
      };
    }
    throw error; // NEXT_REDIRECT on success
  }
  return {};
}

export async function registerAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const raw = {
    name: str(formData.get("name")),
    email: str(formData.get("email")),
    password: str(formData.get("password")),
  };
  const values = { name: raw.name.slice(0, 80), email: raw.email.slice(0, 254) };

  const ip = clientIp(await headers());
  if (!(await rateLimit(`register:ip:${ip}`, LIMITS.auth)).ok) {
    return { error: "Too many attempts. Please wait a minute and try again.", values };
  }

  const parsed = registerSchema.safeParse(raw);
  if (!parsed.success) {
    return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  }
  const { name, email, password } = parsed.data;

  const passwordHash = await bcrypt.hash(password, 12);
  try {
    // Role is never taken from input: every self-registered account is a CUSTOMER.
    await db().user.create({ data: { name, email, passwordHash, role: "CUSTOMER" } });
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") {
      return { error: "We couldn't create that account. If you already have one, sign in instead.", values };
    }
    throw e;
  }

  try {
    await signIn("credentials", {
      email,
      password,
      redirectTo: safeCallbackUrl(formData.get("callbackUrl")),
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return { error: "Account created. Sign in to continue.", values };
    }
    throw error;
  }
  return {};
}

export async function signOutAction() {
  await signOut({ redirectTo: "/" });
}

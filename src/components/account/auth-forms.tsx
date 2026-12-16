"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { loginSchema, registerSchema } from "@/lib/validation";
import { loginAction, registerAction, type AuthFormState } from "@/app/(site)/account/actions";

const input =
  "mt-1 h-11 w-full rounded-field border border-line bg-white px-3 text-housing focus:border-clearwater focus:outline-2 focus:outline-clearwater/30 aria-[invalid=true]:border-alert";

function Field({
  label,
  name,
  type = "text",
  autoComplete,
  defaultValue,
  errors,
  hint,
}: {
  label: string;
  name: string;
  type?: string;
  autoComplete?: string;
  defaultValue?: string;
  errors?: string[];
  hint?: string;
}) {
  const id = `f-${name}`;
  return (
    <div>
      <label htmlFor={id} className="text-sm font-semibold text-housing">
        {label}
      </label>
      <input
        id={id}
        name={name}
        type={type}
        autoComplete={autoComplete}
        defaultValue={defaultValue}
        required
        maxLength={type === "password" ? 128 : 254}
        aria-invalid={errors?.length ? true : undefined}
        aria-describedby={errors?.length ? `${id}-err` : hint ? `${id}-hint` : undefined}
        className={input}
      />
      {errors?.length ? (
        <p id={`${id}-err`} className="mt-1 text-sm text-alert">
          {errors[0]}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1 text-sm text-housing-500">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function FormError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="rounded-field border border-alert/40 bg-alert/5 px-4 py-3 text-sm font-medium text-alert"
    >
      {message}
    </p>
  );
}

export function LoginForm({ callbackUrl }: { callbackUrl: string }) {
  const [state, action, pending] = useActionState<AuthFormState, FormData>(loginAction, {});
  const [clientError, setClientError] = useState<string>();

  return (
    <form
      action={action}
      noValidate
      onSubmit={(e) => {
        // Client-side zod check for fast feedback; the server re-validates.
        const fd = new FormData(e.currentTarget);
        const ok = loginSchema.safeParse({ email: fd.get("email"), password: fd.get("password") }).success;
        setClientError(ok ? undefined : "Enter a valid email and password.");
        if (!ok) e.preventDefault();
      }}
      className="space-y-4"
    >
      <input type="hidden" name="callbackUrl" value={callbackUrl} />
      <FormError message={clientError ?? state.error} />
      <Field label="Email" name="email" type="email" autoComplete="email" defaultValue={state.values?.email} />
      <Field label="Password" name="password" type="password" autoComplete="current-password" />
      <button type="submit" disabled={pending} className="btn w-full btn-primary">
        {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
        Sign in
      </button>
      <p className="text-center text-sm text-housing-500">
        New here?{" "}
        <Link
          href={`/account/register?callbackUrl=${encodeURIComponent(callbackUrl)}`}
          className="font-semibold text-clearwater-600 underline-offset-2 hover:underline"
        >
          Create an account
        </Link>
      </p>
    </form>
  );
}

type RegisterErrors = AuthFormState["fieldErrors"];

export function RegisterForm({ callbackUrl }: { callbackUrl: string }) {
  const [state, action, pending] = useActionState<AuthFormState, FormData>(registerAction, {});
  const [clientErrors, setClientErrors] = useState<RegisterErrors>();
  const errors = clientErrors ?? state.fieldErrors;

  return (
    <form
      action={action}
      noValidate
      onSubmit={(e) => {
        const fd = new FormData(e.currentTarget);
        const r = registerSchema.safeParse({
          name: fd.get("name"),
          email: fd.get("email"),
          password: fd.get("password"),
        });
        if (r.success) return setClientErrors(undefined);
        e.preventDefault();
        const fe: RegisterErrors = {};
        for (const issue of r.error.issues) {
          const k = issue.path[0] as "name" | "email" | "password";
          (fe[k] ??= []).push(issue.message);
        }
        setClientErrors(fe);
      }}
      className="space-y-4"
    >
      <input type="hidden" name="callbackUrl" value={callbackUrl} />
      <FormError message={state.error} />
      <Field label="Name" name="name" autoComplete="name" defaultValue={state.values?.name} errors={errors?.name} />
      <Field
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        defaultValue={state.values?.email}
        errors={errors?.email}
      />
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete="new-password"
        errors={errors?.password}
        hint="At least 10 characters, with a letter and a number."
      />
      <button type="submit" disabled={pending} className="btn w-full btn-primary">
        {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
        Create account
      </button>
      <p className="text-center text-sm text-housing-500">
        Already have an account?{" "}
        <Link
          href={`/account/login?callbackUrl=${encodeURIComponent(callbackUrl)}`}
          className="font-semibold text-clearwater-600 underline-offset-2 hover:underline"
        >
          Sign in
        </Link>
      </p>
    </form>
  );
}

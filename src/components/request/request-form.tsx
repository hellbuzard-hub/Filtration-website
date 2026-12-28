"use client";

import { useActionState, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { COMMON_SERVICES, FACILITY_TYPES, FLOW_UNITS, REQUEST_SERVICES, RESPONSE_LEVELS } from "@/lib/requests";
import { requestServiceAction, type RequestFormState } from "@/app/(site)/request/actions";

const control =
  "mt-1 w-full rounded-field border border-line bg-white px-3 text-housing focus:border-clearwater focus:outline-2 focus:outline-clearwater/30 aria-[invalid=true]:border-alert";
const input = `${control} h-11`;
const check = "mt-1 size-4 shrink-0 accent-clearwater-600";

/** The ids and ARIA attributes that tie a control to its error or hint. */
function described(name: string, errors?: string[], hint?: string) {
  const id = `f-${name}`;
  return {
    id,
    name,
    "aria-invalid": errors?.length ? true : undefined,
    "aria-describedby": errors?.length ? `${id}-err` : hint ? `${id}-hint` : undefined,
  };
}

function Note({ name, errors, hint }: { name: string; errors?: string[]; hint?: string }) {
  if (errors?.length) {
    return (
      <p id={`f-${name}-err`} className="mt-1 text-sm text-alert">
        {errors[0]}
      </p>
    );
  }
  return hint ? (
    <p id={`f-${name}-hint`} className="mt-1 text-sm text-housing-500">
      {hint}
    </p>
  ) : null;
}

function Field({
  label,
  name,
  type = "text",
  autoComplete,
  inputMode,
  maxLength,
  required,
  defaultValue,
  errors,
  hint,
}: {
  label: string;
  name: string;
  type?: string;
  autoComplete?: string;
  inputMode?: "numeric" | "decimal";
  maxLength: number;
  required?: boolean;
  defaultValue?: string;
  errors?: string[];
  hint?: string;
}) {
  return (
    <div>
      <label htmlFor={`f-${name}`} className="text-sm font-semibold text-housing">
        {label}
      </label>
      <input
        {...described(name, errors, hint)}
        type={type}
        autoComplete={autoComplete}
        inputMode={inputMode}
        maxLength={maxLength}
        required={required}
        defaultValue={defaultValue}
        className={input}
      />
      <Note name={name} errors={errors} hint={hint} />
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="rounded-panel border border-line bg-white p-5 sm:p-6">
      <legend className="sr-only">{title}</legend>
      <h2 aria-hidden className="text-xl font-bold">
        {title}
      </h2>
      <div className="mt-4 space-y-4">{children}</div>
    </fieldset>
  );
}

export function RequestForm({ facilityType, services }: { facilityType?: string; services?: string[] }) {
  const [state, action, pending] = useActionState<RequestFormState, FormData>(requestServiceAction, {});
  const formRef = useRef<HTMLFormElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const alertRef = useRef<HTMLParagraphElement>(null);
  const [dismissed, setDismissed] = useState(0);
  const sent = state.success && state.attempt !== dismissed ? state.success : undefined;

  useEffect(() => {
    if (!state.attempt) return;
    if (state.success) return panelRef.current?.focus();
    const invalid = formRef.current?.querySelector<HTMLElement>("[aria-invalid='true']");
    (invalid ?? alertRef.current)?.focus();
  }, [state]);

  // Next keeps a page you leave. Coming back after sending should show an empty form.
  useLayoutEffect(() => {
    if (!state.success) return;
    return () => setDismissed(state.attempt ?? 0);
  }, [state]);

  if (sent) {
    return (
      <div ref={panelRef} role="status" tabIndex={-1} className="rounded-panel border border-line bg-white p-6">
        <h2 className="text-2xl font-bold font-plate">We have your request</h2>
        <p className="mt-3 leading-relaxed">
          One of the owners will read it and reply by email to{" "}
          <span className="font-semibold break-all">{sent.email}</span>.
        </p>
        {sent.outsideArea && (
          <p className="mt-3 leading-relaxed">
            The ZIP code you gave is outside the area we visit. We will reply either way.
          </p>
        )}
        <p className="mt-3 leading-relaxed text-housing-500">Nothing is booked or charged yet.</p>
        <Link href="/services" className="mt-5 btn btn-outline">
          Back to services
        </Link>
      </div>
    );
  }

  const errors = state.success ? undefined : state.fieldErrors;
  const values = state.success ? undefined : state.values;
  const chosen = values?.services ?? services ?? [];
  // The short list, plus any service the visitor came from. Two with the same name are shown once.
  const offered = REQUEST_SERVICES.filter(
    (s) => COMMON_SERVICES.includes(s) || services?.includes(s.id) || chosen.includes(s.id),
  ).filter((s, i, all) => all.findIndex((o) => o.label === s.label) === i);
  const level = values?.responseLevel || "SCHEDULED";

  return (
    // A new key on each reply redraws the fields, so selects and boxes keep what was sent.
    <form key={state.attempt ?? 0} ref={formRef} action={action} noValidate className="space-y-6">
      {!state.success && state.error && (
        <p
          ref={alertRef}
          role="alert"
          tabIndex={-1}
          className="rounded-field border border-alert/40 bg-alert/5 px-4 py-3 text-sm font-medium text-alert"
        >
          {state.error}
        </p>
      )}

      <Section title="About the place">
        <div>
          <label htmlFor="f-facilityType" className="text-sm font-semibold text-housing">
            Kind of place
          </label>
          <select
            {...described("facilityType", errors?.facilityType)}
            required
            defaultValue={values?.facilityType ?? facilityType ?? ""}
            className={input}
          >
            <option value="">Choose one</option>
            {FACILITY_TYPES.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
          <Note name="facilityType" errors={errors?.facilityType} />
        </div>
        <Field
          label="ZIP code"
          name="postalCode"
          autoComplete="postal-code"
          inputMode="numeric"
          maxLength={10}
          required
          defaultValue={values?.postalCode}
          errors={errors?.postalCode}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Square feet (optional)"
            name="squareFeet"
            inputMode="numeric"
            maxLength={20}
            defaultValue={values?.squareFeet}
            errors={errors?.squareFeet}
            hint="Fill this in if you know it."
          />
          <Field
            label="Number of doors or filters (optional)"
            name="filterCount"
            inputMode="numeric"
            maxLength={20}
            defaultValue={values?.filterCount}
            errors={errors?.filterCount}
          />
          <Field
            label="Flow rate (optional)"
            name="flowRate"
            inputMode="decimal"
            maxLength={20}
            defaultValue={values?.flowRate}
            errors={errors?.flowRate}
            hint="Fill this in if you know it."
          />
          <div>
            <label htmlFor="f-flowUnit" className="text-sm font-semibold text-housing">
              Flow rate unit
            </label>
            <select
              {...described("flowUnit", errors?.flowUnit)}
              defaultValue={values?.flowUnit ?? ""}
              className={input}
            >
              <option value="">Choose a unit</option>
              {FLOW_UNITS.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.label}
                </option>
              ))}
            </select>
            <Note name="flowUnit" errors={errors?.flowUnit} />
          </div>
        </div>
      </Section>

      <Section title="What you need">
        <fieldset aria-describedby={errors?.services ? "f-services-err" : "f-services-hint"}>
          <legend className="text-sm font-semibold text-housing">Services</legend>
          <Note name="services" errors={errors?.services} hint="Choose at least one." />
          <div className="mt-2 space-y-2">
            {offered.map((s) => (
              <label key={s.id} className="flex gap-3">
                <input
                  type="checkbox"
                  name="services"
                  value={s.id}
                  defaultChecked={chosen.includes(s.id)}
                  aria-invalid={errors?.services ? true : undefined}
                  aria-describedby={errors?.services ? "f-services-err" : undefined}
                  className={check}
                />
                <span>
                  {s.label}
                  {s.hint && <span className="block text-sm text-housing-500">{s.hint}</span>}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset aria-describedby={errors?.responseLevel ? "f-responseLevel-err" : undefined}>
          <legend className="text-sm font-semibold text-housing">Response time</legend>
          <Note name="responseLevel" errors={errors?.responseLevel} />
          <div className="mt-2 space-y-2">
            {RESPONSE_LEVELS.map((r: { id: string; label: string; hint?: string }) => (
              <div key={r.id} className="flex gap-3">
                <input
                  type="radio"
                  id={`f-response-${r.id}`}
                  name="responseLevel"
                  value={r.id}
                  required
                  defaultChecked={level === r.id}
                  aria-describedby={r.hint ? `f-response-${r.id}-hint` : undefined}
                  className={check}
                />
                <div>
                  <label htmlFor={`f-response-${r.id}`}>{r.label}</label>
                  {r.hint && (
                    <p id={`f-response-${r.id}-hint`} className="text-sm text-housing-500">
                      {r.hint}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </fieldset>

        <div>
          <label htmlFor="f-message" className="text-sm font-semibold text-housing">
            Message (optional)
          </label>
          <textarea
            {...described("message", errors?.message, "hint")}
            rows={5}
            maxLength={2000}
            defaultValue={values?.message}
            className={`${control} py-2`}
          />
          <Note
            name="message"
            errors={errors?.message}
            hint="Up to 2,000 characters. Please leave out payment details and passwords."
          />
        </div>
      </Section>

      <Section title="How to reach you">
        <Field
          label="Name"
          name="name"
          autoComplete="name"
          maxLength={80}
          required
          defaultValue={values?.name}
          errors={errors?.name}
        />
        <Field
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          maxLength={254}
          required
          defaultValue={values?.email}
          errors={errors?.email}
        />
        <Field
          label="Phone (optional)"
          name="phone"
          type="tel"
          autoComplete="tel"
          maxLength={40}
          defaultValue={values?.phone}
          errors={errors?.phone}
        />
        <Field
          label="Organization (optional)"
          name="organization"
          autoComplete="organization"
          maxLength={120}
          defaultValue={values?.organization}
          errors={errors?.organization}
        />
      </Section>

      {/* Honeypot: off screen, out of the tab order and hidden from screen readers. */}
      <div aria-hidden="true" className="absolute -left-[9999px]">
        <label>
          Leave this empty
          <input type="text" name="referral_code" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <div>
        <button type="submit" disabled={pending} className="btn w-full btn-primary sm:w-auto">
          {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
          Send request
        </button>
        <p className="mt-3 text-sm text-housing-500">
          We use these details only to answer your request. See our{" "}
          <Link href="/privacy" className="font-semibold underline">
            privacy notice
          </Link>
          .
        </p>
      </div>
    </form>
  );
}

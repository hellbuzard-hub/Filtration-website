"use client";

import { useActionState, useState } from "react";
import { Loader2 } from "lucide-react";
import { createLocation, type LocationFormState } from "@/app/(site)/account/locations/actions";
import { inServiceArea, SERVICE_AREA_TEXT } from "@/lib/service-area";
import type { FilterChoice } from "@/lib/subscriptions/add-filter";
import { US_STATES } from "@/lib/validation";

const input =
  "mt-1 h-11 w-full rounded-field border border-line bg-white px-3 text-housing focus:border-clearwater focus:outline-2 focus:outline-clearwater/30 aria-[invalid=true]:border-alert";

function Field({
  label,
  name,
  state,
  optional,
  className,
  ...rest
}: {
  label: string;
  name: string;
  state: LocationFormState;
  optional?: boolean;
  className?: string;
} & React.InputHTMLAttributes<HTMLInputElement>) {
  const errors = state.fieldErrors?.[name as keyof NonNullable<LocationFormState["fieldErrors"]>];
  const id = `loc-${name}`;
  return (
    <div className={className}>
      <label htmlFor={id} className="text-sm font-semibold">
        {label} {optional && <span className="font-normal text-housing-500">(optional)</span>}
      </label>
      <input
        id={id}
        name={name}
        defaultValue={state.values?.[name]}
        required={!optional}
        aria-invalid={errors?.length ? true : undefined}
        aria-describedby={errors?.length ? `${id}-err` : undefined}
        className={input}
        {...rest}
      />
      {errors?.length ? (
        <p id={`${id}-err`} className="mt-1 text-sm text-alert">
          {errors[0]}
        </p>
      ) : null}
    </div>
  );
}

/** With a `choice`, the customer is on the way to adding a filter and goes on to it after saving. */
export function LocationForm({ choice }: { choice?: FilterChoice }) {
  const [state, action, pending] = useActionState<LocationFormState, FormData>(createLocation, {});
  const [kind, setKind] = useState(state.values?.kind ?? "HOME");
  const [zip, setZip] = useState(state.values?.postalCode ?? "");
  const zipComplete = /^\d{5}/.test(zip.trim());
  const regionErr = state.fieldErrors?.region;

  return (
    <form action={action} className="space-y-5" key={JSON.stringify(state.values ?? {})}>
      {state.error && (
        <p
          role="alert"
          className="rounded-field border border-alert/40 bg-alert/5 px-4 py-3 text-sm font-medium text-alert"
        >
          {state.error}
        </p>
      )}
      {choice && <input type="hidden" name="next" value="filter" />}
      {choice?.sku && <input type="hidden" name="sku" value={choice.sku} />}
      {choice?.plan && <input type="hidden" name="plan" value={choice.plan} />}
      <fieldset>
        <legend className="text-sm font-semibold">Type</legend>
        <div className="mt-1 grid grid-cols-2 gap-2">
          {(["HOME", "BUSINESS"] as const).map((k) => (
            <label
              key={k}
              className={`flex h-11 cursor-pointer items-center justify-center rounded-field border text-sm font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-clearwater ${
                kind === k ? "border-housing bg-housing text-white" : "border-line bg-white"
              }`}
            >
              <input
                type="radio"
                name="kind"
                value={k}
                checked={kind === k}
                onChange={() => setKind(k)}
                className="sr-only"
              />
              {k === "HOME" ? "Home" : "Business"}
            </label>
          ))}
        </div>
      </fieldset>
      <Field
        label="Name"
        name="name"
        state={state}
        maxLength={60}
        placeholder={kind === "HOME" ? "Home" : "Main office"}
      />
      <Field label="Street address" name="line1" state={state} maxLength={120} autoComplete="address-line1" />
      <Field
        label="Apartment, suite or dock"
        name="line2"
        state={state}
        optional
        maxLength={120}
        autoComplete="address-line2"
      />
      <div className="grid gap-4 sm:grid-cols-[1fr_7rem_8rem]">
        <Field label="City" name="city" state={state} maxLength={60} autoComplete="address-level2" />
        <div>
          <label htmlFor="loc-region" className="text-sm font-semibold">
            State
          </label>
          <select
            id="loc-region"
            name="region"
            defaultValue={state.values?.region || "OH"}
            autoComplete="address-level1"
            aria-invalid={regionErr?.length ? true : undefined}
            className={input}
          >
            {US_STATES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
        <Field
          label="ZIP code"
          name="postalCode"
          state={state}
          inputMode="numeric"
          maxLength={10}
          autoComplete="postal-code"
          onChange={(e) => setZip(e.currentTarget.value)}
        />
      </div>
      <p role="status" aria-live="polite" className="text-sm text-housing-500">
        {zipComplete &&
          (inServiceArea(zip)
            ? kind === "BUSINESS"
              ? "We visit this ZIP code. Business sites use Industrial service or a written quote."
              : "We visit this ZIP code. Essential, Signature and Reserve are offered here."
            : `We don't visit this ZIP code yet. Visits are offered ${SERVICE_AREA_TEXT}.`)}
      </p>
      {kind === "BUSINESS" && (
        <Field label="Purchase order number" name="poNumber" state={state} optional maxLength={40} />
      )}
      <button type="submit" disabled={pending} className="btn w-full btn-primary">
        {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
        Save location
      </button>
    </form>
  );
}

"use client";

import { useEffect, useId, useReducer, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { Building2, CalendarClock, Factory, House, Pause, Play, SkipForward, Truck, Wrench, X } from "lucide-react";
import { PleatMeter } from "@/components/brand/pleat-cartridge";
import { formatCents } from "@/lib/money";
import {
  applyAction,
  daysBetween,
  dueOn,
  INTERVAL_OPTIONS,
  intervalLabel,
  intervalText,
  lifeUsed,
  MAX_QUANTITY,
  setIndustrialService,
  shipmentsWithin,
  status,
  upcomingShipments,
  type HubAction,
  type Location,
  type Shipment,
  type SubscribedFilter,
} from "@/lib/subscriptions/schedule";
import {
  deliveryCharge,
  industrialServiceAvailable,
  INDUSTRIAL_SERVICE,
  planAllowed,
  planById,
  PLANS,
  visitCharge,
  type PlanId,
} from "@/lib/subscriptions/plans";
import { SERVICE_AREA_TEXT } from "@/lib/service-area";
import type {
  CancelActionResult,
  HubActionResult,
  ServiceActionResult,
} from "@/app/(site)/account/subscriptions/actions";
import type { BillingStatus } from "@/lib/data/billing";
import { cardLabel } from "@/lib/payments/card-label";

const dateFmt = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
const dateFmtYear = new Intl.DateTimeFormat("en-US", {
  month: "long",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});
const fmt = (iso: string, today: string) =>
  (iso.slice(0, 4) === today.slice(0, 4) ? dateFmt : dateFmtYear).format(new Date(`${iso}T00:00:00Z`));

/** A filter's price when nothing else comes with it. */
const charge = (f: SubscribedFilter, plan: PlanId = f.plan) => deliveryCharge(f.unitPriceCents, f.quantity, plan);
/** What a shipment is charged: filters that come together share one visit fee. */
const shipmentTotal = (s: Shipment) => visitCharge(s.items.map(({ filter }) => filter)).totalCents;

/** What the next delivery is called on each plan. */
const NEXT_LABEL: Record<PlanId, string> = {
  value: "Next shipment",
  good: "Next delivery",
  best: "Next visit",
  industrial: "Next service visit",
};
const SEND_LABEL: Record<PlanId, string> = {
  value: "Ship now",
  good: "Deliver now",
  best: "Book a visit now",
  industrial: "Request a visit now",
};

/** Counts cancellations, so focus moves to the notice after each one. */
type State = { locations: Location[]; notices: Record<string, string>; cancels: number };

function describe(before: SubscribedFilter, after: SubscribedFilter, action: HubAction, today: string): string {
  if (before === after) return "No change.";
  switch (action.type) {
    case "skip": {
      const late = daysBetween(dueOn(after), after.nextShipOn!);
      const next = `${NEXT_LABEL[after.plan]} ${fmt(after.nextShipOn!, today)}`;
      return late > 0 ? `Skipped. ${next}, ${late} days after this filter is due.` : `Skipped. ${next}.`;
    }
    case "shipNow":
      // Only what the site does: the filter is now due. No tracking email or text message is sent yet.
      return `Requested. Your ${NEXT_LABEL[after.plan].toLowerCase()} is now due today.`;
    case "setInterval":
      return `Now ${intervalText(after.intervalDays)}. ${NEXT_LABEL[after.plan]} ${fmt(after.nextShipOn ?? today, today)}.`;
    case "pause":
      return "Paused. Nothing will be sent until you resume.";
    case "resume":
      return `Resumed. ${NEXT_LABEL[after.plan]} ${fmt(after.nextShipOn!, today)}.`;
    case "setQuantity":
      return `Quantity set to ${after.quantity}. ${formatCents(charge(after).totalCents)} per delivery.`;
    case "setPlan": {
      const plan = planById(after.plan);
      return `Switched to ${plan.name}, ${plan.method.toLowerCase()}. ${formatCents(charge(after).totalCents)} per delivery from the next one.`;
    }
  }
}

type ServiceChange = { locationId: string; on: boolean };
/** The filter to cancel, by id and the label the customer confirmed. */
type CancelTarget = { id: string; label: string };
type Change =
  | { kind: "filter"; action: HubAction; result?: HubActionResult }
  | { kind: "service"; change: ServiceChange; result?: ServiceActionResult }
  | { kind: "cancel"; target: CancelTarget; locationId: string; result?: CancelActionResult };

export function SubscriptionHub({
  initial,
  initialLocationId,
  today,
  persist,
  persistService,
  persistCancel,
  billing,
}: {
  initial: Location[];
  initialLocationId?: string;
  today: string;
  /** Card on file and failed charges. Only for signed-in customers. */
  billing?: BillingStatus;
  /** Saves a change on the server. Without it (the sample preview) changes stay in the page. */
  persist?: (action: HubAction) => Promise<HubActionResult>;
  /** Starts or ends Industrial service on the server. */
  persistService?: (change: ServiceChange) => Promise<ServiceActionResult>;
  /** Cancels a filter on the server. */
  persistCancel?: (target: CancelTarget) => Promise<CancelActionResult>;
}) {
  const [state, apply] = useReducer(
    (s: State, change: Change): State => {
      if (change.kind === "cancel") {
        const { target, result } = change;
        if (result && !result.ok) return { ...s, notices: { ...s.notices, [target.id]: result.error } };
        const locations = s.locations.map((loc) =>
          loc.id !== change.locationId ? loc : { ...loc, filters: loc.filters.filter((f) => f.id !== target.id) },
        );
        const notice = `${target.label} cancelled. Nothing more is scheduled for it.`;
        return {
          locations,
          notices: { ...s.notices, [`cancel:${change.locationId}`]: notice },
          cancels: s.cancels + 1,
        };
      }
      if (change.kind === "service") {
        const key = `service:${change.change.locationId}`;
        const { result } = change;
        if (result && !result.ok) return { ...s, notices: { ...s.notices, [key]: result.error } };
        const locations = s.locations.map((loc) =>
          loc.id !== change.change.locationId
            ? loc
            : result
              ? result.location
              : setIndustrialService(loc, change.change.on),
        );
        const notice = change.change.on
          ? `Industrial service started. Every filter here is now replaced by a technician.${result ? " Each month is billed to your card on file." : ""}`
          : "Industrial service ended. Filters here moved to Value; choose Good or Best per filter.";
        return { ...s, locations, notices: { ...s.notices, [key]: notice } };
      }
      const { action, result } = change;
      if (result && !result.ok) return { ...s, notices: { ...s.notices, [action.id]: result.error } };
      let notice = "";
      const locations = s.locations.map((loc) => ({
        ...loc,
        filters: loc.filters.map((f) => {
          if (f.id !== action.id) return f;
          const next = result
            ? result.filter
            : applyAction(f, action, today, { handService: loc.handService, industrial: loc.industrialService });
          notice = describe(f, next, action, today);
          return next;
        }),
      }));
      return { ...s, locations, notices: { ...s.notices, [action.id]: notice } };
    },
    { locations: initial, notices: {}, cancels: 0 },
  );
  const [pending, startTransition] = useTransition();
  const failed = "That change didn't save. Check your connection and try again.";
  const dispatch = (action: HubAction) => {
    if (!persist) return apply({ kind: "filter", action });
    startTransition(async () => {
      const result = await persist(action).catch((): HubActionResult => ({ ok: false, error: failed }));
      apply({ kind: "filter", action, result });
    });
  };
  const cancel = (target: CancelTarget, locationId: string) => {
    if (!persistCancel) return apply({ kind: "cancel", target, locationId });
    startTransition(async () => {
      const result = await persistCancel(target).catch((): CancelActionResult => ({ ok: false, error: failed }));
      apply({ kind: "cancel", target, locationId, result });
    });
  };
  // The cancelled card is gone, so focus moves to the notice that says so.
  const cancelNotice = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (state.cancels > 0) cancelNotice.current?.focus();
  }, [state.cancels]);
  const toggleService = (change: ServiceChange) => {
    if (!persistService) return apply({ kind: "service", change });
    startTransition(async () => {
      const result = await persistService(change).catch((): ServiceActionResult => ({ ok: false, error: failed }));
      apply({ kind: "service", change, result });
    });
  };
  const [activeId, setActiveId] = useState(initialLocationId ?? initial[0]?.id);
  const active = state.locations.find((l) => l.id === activeId) ?? state.locations[0];

  if (!active) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <h1 className="text-3xl font-bold font-plate">Your filters</h1>
        <p className="mt-3 text-housing-500">
          Add the home or site your filters are at, then add each filter to start getting replacements on schedule.
        </p>
        <Link href="/account/locations/new" className="mt-6 btn btn-primary">
          Add a location
        </Link>
      </div>
    );
  }

  const all = state.locations.flatMap((l) => l.filters);
  const shipments = upcomingShipments(state.locations);
  // Every delivery in the window, so a monthly filter counts three times.
  const next90 =
    shipmentsWithin(state.locations, today, 90).reduce((n, s) => n + shipmentTotal(s), 0) +
    state.locations.filter((l) => l.industrialService).length * INDUSTRIAL_SERVICE.monthlyCents * 3;
  const industrialSites = state.locations.filter((l) => l.industrialService);
  const needsAttention = all.filter((f) => ["overdue", "due-soon"].includes(status(f, today))).length;

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold font-plate sm:text-4xl">Your filters</h1>
          <p className="mt-2 text-housing-500">
            {all.length} filters at {state.locations.length} locations.{" "}
            {needsAttention > 0 ? `${needsAttention} due within two weeks.` : "Nothing due in the next two weeks."}
          </p>
        </div>
      </div>

      {persist ? (
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href="/account/subscriptions/new" className="btn text-sm btn-primary">
            Add a filter
          </Link>
          <Link href="/account/locations/new" className="btn text-sm btn-outline">
            Add a location
          </Link>
          <Link href="/account" className="btn text-sm btn-outline">
            Account
          </Link>
        </div>
      ) : (
        <p
          role="note"
          className="mt-6 rounded-panel border border-dashed border-housing-500/50 bg-white px-4 py-3 text-sm text-housing-700"
        >
          This is a sample with made-up filters. Changes you make here aren&apos;t saved.{" "}
          <Link href="/account/register" className="font-semibold text-clearwater-600 underline underline-offset-2">
            Create an account
          </Link>{" "}
          to set up your own.
        </p>
      )}

      {billing && <BillingNotice billing={billing} hasFilters={all.length > 0} />}

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_20rem]">
        <section aria-label="Filters by location">
          <div role="tablist" aria-label="Locations" className="flex gap-2 overflow-x-auto border-b border-line">
            {state.locations.map((loc) => {
              const selected = loc.id === active.id;
              const Icon = loc.kind === "home" ? House : Building2;
              return (
                <button
                  key={loc.id}
                  role="tab"
                  id={`tab-${loc.id}`}
                  aria-selected={selected}
                  aria-controls={`panel-${loc.id}`}
                  onClick={() => setActiveId(loc.id)}
                  className={`-mb-px flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-semibold ${
                    selected
                      ? "border-clearwater text-housing"
                      : "border-transparent text-housing-500 hover:text-housing"
                  }`}
                >
                  <Icon className="size-4" aria-hidden />
                  {loc.name}
                  <span className="rounded-full bg-media-deep px-2 text-xs">{loc.filters.length}</span>
                </button>
              );
            })}
          </div>

          <div role="tabpanel" id={`panel-${active.id}`} aria-labelledby={`tab-${active.id}`} className="pt-5">
            <p className="text-sm text-housing-500">{active.address}</p>
            {active.poNumber && <p className="text-sm text-housing-500">Purchase order {active.poNumber}</p>}
            {!active.handService && (
              <p className="mt-2 text-sm text-housing-500">
                Hand delivery and replacement are offered {SERVICE_AREA_TEXT}. Filters here ship on the Value plan.
              </p>
            )}
            {active.kind === "business" && (
              <IndustrialServicePanel
                location={active}
                busy={pending}
                notice={state.notices[`service:${active.id}`]}
                onToggle={(on) => toggleService({ locationId: active.id, on })}
              />
            )}
            {state.notices[`cancel:${active.id}`] && (
              <p
                ref={cancelNotice}
                tabIndex={-1}
                role="status"
                data-testid="cancel-notice"
                className="mt-4 scroll-mt-24 rounded-field bg-media-deep px-3 py-2.5 text-sm text-housing"
              >
                {state.notices[`cancel:${active.id}`]}
              </p>
            )}
            {active.filters.length === 0 && (
              <p className="mt-4 text-housing-500">
                No filters here yet.{" "}
                <Link
                  href="/account/subscriptions/new"
                  className="font-semibold text-clearwater-600 underline underline-offset-2"
                >
                  Add a filter
                </Link>
              </p>
            )}
            <ul className="mt-4 space-y-4">
              {active.filters.map((f) => (
                <FilterCard
                  key={f.id}
                  filter={f}
                  business={active.kind === "business"}
                  handService={active.handService}
                  industrial={!!active.industrialService}
                  busy={pending}
                  today={today}
                  notice={state.notices[f.id]}
                  dispatch={dispatch}
                  onCancel={() => cancel({ id: f.id, label: f.label }, active.id)}
                />
              ))}
            </ul>
          </div>
        </section>

        <aside className="space-y-6">
          <section aria-labelledby="upcoming-title" className="rounded-panel border border-line bg-white p-5">
            <h2 id="upcoming-title" className="flex items-center gap-2 font-semibold">
              <Truck className="size-4 text-clearwater" aria-hidden /> Upcoming deliveries
            </h2>
            {shipments.length === 0 ? (
              <p className="mt-3 text-sm text-housing-500">
                Nothing scheduled. Resume a filter to plan its next delivery.
              </p>
            ) : (
              <ol className="mt-4 space-y-4 border-l-2 border-line pl-4">
                {shipments.slice(0, 6).map((s) => {
                  const loc = state.locations.find((l) => l.id === s.locationId)!;
                  return (
                    <li key={`${s.date}-${s.locationId}`} className="relative">
                      <span
                        className="absolute top-1.5 -left-[1.4rem] size-2.5 rounded-full bg-clearwater ring-4 ring-white"
                        aria-hidden
                      />
                      <p className="text-sm font-semibold">
                        {s.date === today ? "Today" : fmt(s.date, today)}{" "}
                        <span className="font-normal text-housing-500">to {loc.name}</span>
                      </p>
                      <ul className="mt-1 text-sm text-housing-500">
                        {s.items.map(({ filter }) => (
                          <li key={filter.id}>
                            {filter.quantity > 1 ? `${filter.quantity} × ` : ""}
                            {filter.label}
                            {filter.plan !== "value" && (
                              <span className="text-sediment-700">, {planById(filter.plan).method.toLowerCase()}</span>
                            )}
                          </li>
                        ))}
                      </ul>
                      <p className="mt-1 text-sm tabular-nums">{formatCents(shipmentTotal(s))}</p>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          <section aria-labelledby="billing-title" className="rounded-panel border border-line bg-white p-5 text-sm">
            <h2 id="billing-title" className="font-semibold">
              Billing
            </h2>
            <p className="mt-2 text-housing-500">
              Each delivery is charged when it ships or the visit is done. Card details are handled by Stripe and never
              stored by Filtronix.
            </p>
            {all.some((f) => planById(f.plan).visitFeeCents > 0) && (
              <p className="mt-2 text-housing-500">
                Good and Best filters due at the same location on the same day share one visit fee, so together they
                cost less than the prices below.
              </p>
            )}
            {billing && (
              <p className="mt-2" data-testid="hub-card">
                {billing.card ? `Charged to ${cardLabel(billing.card)}. ` : "No card on file yet. "}
                <Link
                  href="/account#payment"
                  className="font-semibold text-clearwater-600 underline underline-offset-2"
                >
                  {billing.card ? "Change card" : "Add a card"}
                </Link>
              </p>
            )}
            <table className="mt-4 w-full text-left">
              <caption className="sr-only">
                Charge per delivery for each active filter, and monthly site service
              </caption>
              <thead className="text-xs text-housing-500">
                <tr>
                  <th scope="col" className="pb-2 font-medium">
                    Filter
                  </th>
                  <th scope="col" className="pb-2 font-medium">
                    Plan
                  </th>
                  <th scope="col" className="pb-2 text-right font-medium">
                    Per delivery
                  </th>
                </tr>
              </thead>
              <tbody>
                {industrialSites.map((l) => (
                  <tr key={l.id} className="border-t border-line align-top">
                    <th scope="row" className="py-2 pr-2 font-normal">
                      {l.name}, site service
                    </th>
                    <td className="py-2 pr-2">Industrial</td>
                    <td className="py-2 text-right tabular-nums">{formatCents(INDUSTRIAL_SERVICE.monthlyCents)}/mo</td>
                  </tr>
                ))}
                {all
                  .filter((f) => !f.paused)
                  .map((f) => (
                    <tr key={f.id} className="border-t border-line align-top">
                      <th scope="row" className="py-2 pr-2 font-normal">
                        {f.label}
                      </th>
                      <td className="py-2 pr-2">{planById(f.plan).name}</td>
                      <td className="py-2 text-right tabular-nums">{formatCents(charge(f).totalCents)}</td>
                    </tr>
                  ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-housing">
                  <th scope="row" colSpan={2} className="pt-2 font-semibold">
                    Due in the next 90 days
                  </th>
                  <td className="pt-2 text-right font-semibold tabular-nums">{formatCents(next90)}</td>
                </tr>
              </tfoot>
            </table>
            <button type="button" className="mt-4 btn w-full btn-outline" disabled>
              Manage payment method
            </button>
          </section>
        </aside>
      </div>
    </div>
  );
}

function FilterCard({
  filter: f,
  business,
  handService,
  industrial,
  busy,
  today,
  notice,
  dispatch,
  onCancel,
}: {
  filter: SubscribedFilter;
  business: boolean;
  handService: boolean;
  industrial: boolean;
  busy: boolean;
  today: string;
  notice?: string;
  dispatch: (a: HubAction) => void;
  onCancel: () => void;
}) {
  // Unique radio names: Next.js keeps a hidden copy of the page mounted, and
  // two mounted radio groups with one name break React's radio handling.
  const uid = useId();
  const st = status(f, today);
  const due = dueOn(f);
  const left = daysBetween(today, due);
  const statusText =
    st === "paused"
      ? "Paused"
      : st === "overdue"
        ? `Overdue by ${-left} day${left === -1 ? "" : "s"}`
        : `Replace by ${fmt(due, today)}, ${left} day${left === 1 ? "" : "s"} left`;
  const urgent = st === "overdue" || st === "due-soon";
  const intervalId = `interval-${f.id}`;
  const [confirming, setConfirming] = useState(false);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const keepButton = useRef<HTMLButtonElement>(null);
  // Opening the question puts focus on the safe answer.
  useEffect(() => {
    if (confirming) keepButton.current?.focus();
  }, [confirming]);
  const keep = () => {
    setConfirming(false);
    cancelButton.current?.focus();
  };

  return (
    <li
      className={`rounded-panel border bg-white p-5 ${urgent ? "border-sediment" : "border-line"} ${f.paused ? "opacity-80" : ""}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <h3 className="font-semibold">{f.label}</h3>
          <p className="mt-0.5 text-sm text-housing-500">
            {f.product}. Part {f.sku}
          </p>
        </div>
        <p
          className={`text-sm font-semibold ${urgent ? "text-sediment-700" : f.paused ? "text-housing-500" : "text-housing"}`}
        >
          {statusText}
        </p>
      </div>

      <div className="mt-4">
        <PleatMeter used={lifeUsed(f, today)} due={urgent} />
        <p className="sr-only">{Math.round(lifeUsed(f, today) * 100)}% of service life used</p>
      </div>

      <div className="mt-4 grid gap-4 text-sm sm:grid-cols-3">
        <div>
          <label htmlFor={intervalId} className="block text-housing-500">
            Schedule
          </label>
          <select
            id={intervalId}
            value={f.intervalDays}
            onChange={(e) => dispatch({ type: "setInterval", id: f.id, intervalDays: Number(e.target.value) })}
            className="mt-1 h-9 w-full rounded-field border border-line bg-white px-2 font-medium"
          >
            {INTERVAL_OPTIONS.map((d) => (
              <option key={d} value={d}>
                {intervalLabel(d)}
                {d === f.ratedDays ? " (rated)" : ""}
              </option>
            ))}
          </select>
        </div>
        <div>
          <p className="text-housing-500">{NEXT_LABEL[f.plan]}</p>
          <p className="mt-1 flex h-9 items-center gap-1.5 font-medium">
            <CalendarClock className="size-4 text-housing-500" aria-hidden />
            {f.nextShipOn ? (f.nextShipOn === today ? "Today" : fmt(f.nextShipOn, today)) : "Not scheduled"}
          </p>
        </div>
        <div>
          {business ? (
            <>
              <label htmlFor={`qty-${f.id}`} className="block text-housing-500">
                Quantity per delivery
              </label>
              <input
                id={`qty-${f.id}`}
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX_QUANTITY}
                defaultValue={f.quantity}
                onBlur={(e) => dispatch({ type: "setQuantity", id: f.id, quantity: Number(e.target.value) })}
                className="mt-1 h-9 w-28 rounded-field border border-line px-2 font-medium tabular-nums"
              />
            </>
          ) : (
            <>
              <p className="text-housing-500">Per delivery</p>
              <p className="mt-1 flex h-9 items-center font-medium tabular-nums">
                {formatCents(charge(f).totalCents)}
                {f.plan === "value" ? (
                  <s className="ml-2 font-normal text-housing-500">{formatCents(f.unitPriceCents * f.quantity)}</s>
                ) : (
                  <span className="ml-2 text-xs font-normal text-housing-500">
                    {formatCents(charge(f).filtersCents)} filter + {formatCents(charge(f).serviceCents)}{" "}
                    {f.plan === "best" ? "visit" : "delivery"}
                  </span>
                )}
              </p>
            </>
          )}
        </div>
      </div>

      {industrial ? (
        <p className="mt-5 flex items-start gap-2 rounded-field bg-media-deep px-3 py-2.5 text-sm">
          <Factory className="mt-0.5 size-4 shrink-0 text-clearwater-600" aria-hidden />
          <span>
            <span className="font-semibold">Covered by Industrial service.</span> {planById("industrial").summary}
          </span>
        </p>
      ) : (
        <fieldset className="mt-5">
          <legend className="text-sm text-housing-500">Plan</legend>
          <div className="mt-1.5 grid gap-2 sm:grid-cols-3">
            {PLANS.map((p, i) => {
              const c = charge(f, p.id);
              const checked = f.plan === p.id;
              const allowed = planAllowed(p.id, { handService });
              const Icon = p.id === "value" ? Truck : p.id === "good" ? House : Wrench;
              return (
                <label
                  key={p.id}
                  className={`relative flex flex-col rounded-field border px-3 py-2.5 text-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-clearwater ${
                    checked
                      ? "border-housing bg-housing text-white"
                      : allowed
                        ? "cursor-pointer border-line bg-white hover:border-housing-500"
                        : "cursor-not-allowed border-dashed border-line bg-media text-housing-500"
                  }`}
                >
                  <input
                    type="radio"
                    name={`plan-${uid}-${f.id}`}
                    value={p.id}
                    checked={checked}
                    disabled={!allowed || busy}
                    onChange={() => dispatch({ type: "setPlan", id: f.id, plan: p.id })}
                    className="sr-only"
                  />
                  <span className="flex items-center gap-2 font-semibold">
                    {/* Rising pleat bars mark the step up from Value to Best. */}
                    <span className="flex h-3.5 items-end gap-[2px]" aria-hidden>
                      {[0, 1, 2].map((b) => (
                        <span
                          key={b}
                          className={`w-[3px] rounded-full ${b <= i ? (checked ? "bg-clearwater-100" : "bg-clearwater") : checked ? "bg-white/25" : "bg-line"}`}
                          style={{ height: `${(b + 1) * 33}%` }}
                        />
                      ))}
                    </span>
                    {p.name}
                  </span>
                  <span
                    className={`mt-0.5 flex items-center gap-1.5 ${checked ? "text-white/80" : "text-housing-500"}`}
                  >
                    <Icon className="size-3.5" aria-hidden />
                    {p.method}
                  </span>
                  {!allowed ? (
                    <span className="mt-1.5">Not offered at this address</span>
                  ) : (
                    <span className="mt-1.5 font-medium tabular-nums">
                      {formatCents(c.totalCents)}
                      {c.serviceCents > 0 && (
                        <span className={`font-normal ${checked ? "text-white/70" : "text-housing-500"}`}>
                          {" "}
                          incl. {formatCents(c.serviceCents)} {p.id === "best" ? "visit" : "delivery"}
                        </span>
                      )}
                    </span>
                  )}
                </label>
              );
            })}
          </div>
          <p className="mt-2 text-sm text-housing-500">{planById(f.plan).summary}</p>
        </fieldset>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
        {f.paused ? (
          <button
            type="button"
            disabled={busy}
            className="btn min-h-9 text-sm btn-primary"
            onClick={() => dispatch({ type: "resume", id: f.id })}
          >
            <Play className="size-4" aria-hidden /> Resume
          </button>
        ) : (
          <>
            <button
              type="button"
              className="btn min-h-9 text-sm btn-primary"
              disabled={busy || f.nextShipOn === today}
              onClick={() => dispatch({ type: "shipNow", id: f.id })}
            >
              {f.plan === "best" || f.plan === "industrial" ? (
                <Wrench className="size-4" aria-hidden />
              ) : (
                <Truck className="size-4" aria-hidden />
              )}
              {SEND_LABEL[f.plan]}
            </button>
            <button
              type="button"
              disabled={busy}
              className="btn min-h-9 text-sm btn-outline"
              onClick={() => dispatch({ type: "skip", id: f.id })}
            >
              <SkipForward className="size-4" aria-hidden /> Skip next
            </button>
            <button
              type="button"
              disabled={busy}
              className="btn min-h-9 text-sm btn-outline"
              onClick={() => dispatch({ type: "pause", id: f.id })}
            >
              <Pause className="size-4" aria-hidden /> Pause
            </button>
          </>
        )}
        <button
          ref={cancelButton}
          type="button"
          disabled={busy}
          aria-expanded={confirming}
          aria-controls={`cancel-${f.id}`}
          className="btn min-h-9 text-sm btn-outline text-alert"
          onClick={() => setConfirming(true)}
        >
          <X className="size-4" aria-hidden /> Cancel filter
        </button>
        <p role="status" aria-live="polite" className="ml-auto text-sm text-clearwater-600">
          {notice}
        </p>
      </div>

      {confirming && (
        <div
          id={`cancel-${f.id}`}
          role="group"
          aria-labelledby={`cancel-title-${f.id}`}
          data-testid="cancel-confirm"
          onKeyDown={(e) => e.key === "Escape" && keep()}
          className="mt-4 rounded-field border border-alert/40 p-4 text-sm"
        >
          <p id={`cancel-title-${f.id}`} className="font-semibold">
            Cancel {f.label}?
          </p>
          <p className="mt-0.5 text-housing-500">
            {f.product}. Part {f.sku}
          </p>
          <p className="mt-2 max-w-[65ch]">
            Nothing more will be scheduled or charged for this filter. Orders already paid, and a charge already under
            way, aren&apos;t changed. Your other filters stay as they are.
            {industrial && " Industrial service at this site continues and is still billed monthly."} To get this filter
            again later, add it as a new filter.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button ref={keepButton} type="button" className="btn min-h-9 text-sm btn-outline" onClick={keep}>
              Keep filter
            </button>
            <button
              type="button"
              disabled={busy}
              className="btn min-h-9 bg-alert text-sm text-white hover:bg-alert/90"
              onClick={onCancel}
            >
              Cancel this filter
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

function IndustrialServicePanel({
  location,
  busy,
  notice,
  onToggle,
}: {
  location: Location;
  busy: boolean;
  notice?: string;
  onToggle: (on: boolean) => void;
}) {
  const on = !!location.industrialService;
  const available = industrialServiceAvailable(location);
  return (
    <section
      aria-labelledby={`svc-${location.id}`}
      className={`mt-4 rounded-panel border p-5 text-sm ${on ? "border-housing bg-housing text-white" : "border-line bg-white"}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-[56ch]">
          <h2 id={`svc-${location.id}`} className="flex items-center gap-2 text-base font-semibold">
            <Factory className={`size-5 ${on ? "text-clearwater-100" : "text-clearwater"}`} aria-hidden />
            <span>Industrial service{on && <span className="font-normal"> is on at this site</span>}</span>
          </h2>
          <p className={`mt-1 ${on ? "text-white/80" : "text-housing-500"}`}>
            {formatCents(INDUSTRIAL_SERVICE.monthlyCents)} a month for this site. Our technicians handle every filter
            here, air, water and kitchen, on one schedule.
          </p>
        </div>
        {available || on ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => onToggle(!on)}
            className={`btn min-h-9 text-sm ${on ? "border border-white/40 text-white hover:bg-white/10" : "btn-primary"}`}
          >
            {on ? "End industrial service" : "Start industrial service"}
          </button>
        ) : null}
      </div>
      <ul className={`mt-3 grid gap-x-6 gap-y-1 sm:grid-cols-2 ${on ? "text-white/90" : ""}`}>
        {INDUSTRIAL_SERVICE.includes.map((item) => (
          <li key={item} className="flex gap-2">
            <span aria-hidden className={on ? "text-clearwater-100" : "text-clearwater"}>
              •
            </span>
            {item}
          </li>
        ))}
      </ul>
      {!available && !on && (
        <p className="mt-3 text-housing-500">Industrial service is offered at business sites {SERVICE_AREA_TEXT}.</p>
      )}
      <p role="status" aria-live="polite" className={`mt-2 ${on ? "text-clearwater-100" : "text-clearwater-600"}`}>
        {notice}
      </p>
    </section>
  );
}

/** Asks for a card when one is needed, and lists charges that didn't go through. */
function BillingNotice({ billing, hasFilters }: { billing: BillingStatus; hasFilters: boolean }) {
  if (billing.failed.length > 0) {
    return (
      <section
        role="alert"
        aria-labelledby="payment-alert-title"
        className="mt-6 rounded-panel border border-alert/50 bg-white p-5"
        data-testid="billing-failed"
      >
        <h2 id="payment-alert-title" className="font-semibold text-alert">
          {billing.failed.length === 1 ? "A payment didn't go through" : "Some payments didn't go through"}
        </h2>
        <ul className="mt-2 space-y-1 text-sm">
          {billing.failed.map((f) => (
            <li key={f.id}>
              Order {f.number}
              {f.place ? ` for ${f.place}` : ""}, {formatCents(f.totalCents)}. {f.message}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-sm text-housing-500">
          Nothing is sent until it&apos;s paid. {billing.card ? `Card on file: ${cardLabel(billing.card)}.` : ""}
        </p>
        <Link href="/account#payment" className="mt-4 btn text-sm btn-primary">
          {billing.card ? "Update card" : "Add a card"}
        </Link>
      </section>
    );
  }
  if (!billing.card && hasFilters) {
    return (
      <section className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-panel border border-sediment/40 bg-sediment-100 p-5">
        <p className="max-w-[60ch] text-sm text-sediment-700">
          Add a card so we can send your filters when they&apos;re due. Each shipment is charged when it leaves.
        </p>
        <Link href="/account#payment" className="btn text-sm btn-primary">
          Add a card
        </Link>
      </section>
    );
  }
  return null;
}

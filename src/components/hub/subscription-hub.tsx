"use client";

import { useId, useReducer, useState, useTransition } from "react";
import Link from "next/link";
import { Building2, CalendarClock, Factory, House, Pause, Play, SkipForward, Wrench } from "lucide-react";
import { PleatMeter } from "@/components/brand/pleat-cartridge";
import { formatCents } from "@/lib/money";
import {
  applyAction,
  daysBetween,
  dueOn,
  dueWithin,
  INTERVAL_OPTIONS,
  intervalLabel,
  intervalText,
  lifeUsed,
  MAX_QUANTITY,
  nextCharge,
  setIndustrialService,
  status,
  upcomingVisits,
  type HubAction,
  type Location,
  type SubscribedFilter,
} from "@/lib/subscriptions/schedule";
import {
  industrialServiceAvailable,
  INDUSTRIAL_SERVICE,
  planAllowed,
  planById,
  PLANS,
  type PlanId,
} from "@/lib/subscriptions/plans";
import { dayCharge, INDUSTRIAL_TIERS, SETUP_FEE_CENTS, visitName } from "@/lib/subscriptions/visits";
import { addFilterUrl } from "@/lib/subscriptions/add-filter";
import { OutsideArea } from "@/components/layout/outside-area";
import { SERVICE_AREA_TEXT } from "@/lib/service-area";
import { SUPPORT_EMAIL } from "@/lib/contact";
import type { HubActionResult, ServiceActionResult } from "@/app/(site)/account/subscriptions/actions";

const dateFmt = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
const dateFmtYear = new Intl.DateTimeFormat("en-US", {
  month: "long",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});
const fmt = (iso: string, today: string) =>
  (iso.slice(0, 4) === today.slice(0, 4) ? dateFmt : dateFmtYear).format(new Date(`${iso}T00:00:00Z`));

/** What the next visit is called on each plan. */
const NEXT_LABEL: Record<PlanId, string> = {
  value: "Next visit",
  good: "Next visit",
  best: "Next visit",
  industrial: "Next service visit",
};
/** The button only marks the filter due today. Nobody is told. */
const SEND_LABEL = "Mark as due now";

type State = {
  /** The list as the server last sent it. */
  from: Location[];
  locations: Location[];
  notices: Record<string, string>;
};

function describe(
  loc: Location,
  before: SubscribedFilter,
  after: SubscribedFilter,
  action: HubAction,
  today: string,
): string {
  if (before === after) return "No change.";
  switch (action.type) {
    case "skip": {
      const late = daysBetween(dueOn(after), after.nextShipOn!);
      const next = `${NEXT_LABEL[after.plan]} ${fmt(after.nextShipOn!, today)}`;
      return late > 0 ? `Skipped. ${next}, ${late} days after this filter is due.` : `Skipped. ${next}.`;
    }
    case "shipNow":
      // Only what the site does: the filter is now due. No email or text message is sent.
      return `Marked as due today. To have us come early, email ${SUPPORT_EMAIL}.`;
    case "setInterval":
      return `Now ${intervalText(after.intervalDays)}. ${NEXT_LABEL[after.plan]} ${fmt(after.nextShipOn ?? today, today)}.`;
    case "pause":
      return "Paused. No visits until you resume.";
    case "resume":
      return `Resumed. ${NEXT_LABEL[after.plan]} ${fmt(after.nextShipOn!, today)}.`;
    case "setQuantity":
      return `Quantity set to ${after.quantity}.`;
    case "setPlan":
      return `Switched to ${nextCharge(loc, after).name}. ${NEXT_LABEL[after.plan]} ${after.nextShipOn ? fmt(after.nextShipOn, today) : "not scheduled"}.`;
  }
}

type ServiceChange = { locationId: string; on: boolean };
type Change =
  | { kind: "load"; locations: Location[] }
  | { kind: "filter"; action: HubAction; result?: HubActionResult }
  | { kind: "service"; change: ServiceChange; result?: ServiceActionResult };

export function SubscriptionHub({
  initial,
  initialLocationId,
  today,
  persist,
  persistService,
}: {
  initial: Location[];
  initialLocationId?: string;
  today: string;
  /** Saves a change on the server. Without it (the sample preview) changes stay in the page. */
  persist?: (action: HubAction) => Promise<HubActionResult>;
  /** Starts or ends Industrial service on the server. */
  persistService?: (change: ServiceChange) => Promise<ServiceActionResult>;
}) {
  const [state, apply] = useReducer(
    (s: State, change: Change): State => {
      if (change.kind === "load") return { from: change.locations, locations: change.locations, notices: {} };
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
          ? `Industrial service chosen for this site. Email ${SUPPORT_EMAIL} to agree the first visit.`
          : "Industrial service ended. Nothing more is scheduled or charged here until you choose Essential, Signature or Reserve for a filter.";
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
          notice = describe(loc, f, next, action, today);
          return next;
        }),
      }));
      return { ...s, locations, notices: { ...s.notices, [action.id]: notice } };
    },
    { from: initial, locations: initial, notices: {} },
  );
  // Next.js keeps this page in memory between visits, so start over when the server sends a new list:
  // a filter was added, or someone else signed in on the same computer.
  if (state.from !== initial) apply({ kind: "load", locations: initial });
  const [pending, startTransition] = useTransition();
  const failed = "That change didn't save. Check your connection and try again.";
  const dispatch = (action: HubAction) => {
    if (!persist) return apply({ kind: "filter", action });
    startTransition(async () => {
      const result = await persist(action).catch((): HubActionResult => ({ ok: false, error: failed }));
      apply({ kind: "filter", action, result });
    });
  };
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

  // Arrow keys move between location tabs, as screen readers announce for tabs.
  const onTabKey = (e: React.KeyboardEvent<HTMLButtonElement>, i: number) => {
    const last = state.locations.length - 1;
    const to = { ArrowRight: i === last ? 0 : i + 1, ArrowLeft: i === 0 ? last : i - 1, Home: 0, End: last }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    setActiveId(state.locations[to].id);
    (e.currentTarget.parentElement?.children[to] as HTMLElement).focus();
  };

  const all = state.locations.flatMap((l) => l.filters);
  const visits = upcomingVisits(state.locations);
  // Every visit in the window, with everything due on one day priced as one visit.
  const next90 = dueWithin(state.locations, today, 90);
  const needsAttention = all.filter((f) => ["overdue", "due-soon"].includes(status(f, today))).length;

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold font-plate sm:text-4xl">Your filters</h1>
          <p className="mt-2 text-housing-500">
            {all.length} {all.length === 1 ? "filter" : "filters"} at {state.locations.length}{" "}
            {state.locations.length === 1 ? "location" : "locations"}.{" "}
            {needsAttention > 0 ? `${needsAttention} due within two weeks.` : "Nothing due in the next two weeks."}
          </p>
        </div>
      </div>

      {persist ? (
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href={addFilterUrl({ location: active.id })} className="btn text-sm btn-primary">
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
          This is a sample. The places, addresses and filters are made up. Changes you make here aren&apos;t saved.{" "}
          <Link href="/account/register" className="font-semibold text-clearwater-600 underline underline-offset-2">
            Create an account
          </Link>{" "}
          to set up your own.
        </p>
      )}

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_20rem]">
        <section aria-label="Filters by location" className="min-w-0">
          <div role="tablist" aria-label="Locations" className="flex gap-2 overflow-x-auto border-b border-line">
            {state.locations.map((loc, i) => {
              const selected = loc.id === active.id;
              const Icon = loc.kind === "home" ? House : Building2;
              return (
                <button
                  key={loc.id}
                  role="tab"
                  id={`tab-${loc.id}`}
                  aria-selected={selected}
                  aria-controls={selected ? `panel-${loc.id}` : undefined}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setActiveId(loc.id)}
                  onKeyDown={(e) => onTabKey(e, i)}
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
              <div className="mt-3 rounded-panel border border-line bg-white p-5">
                <p className="text-sm">We only visit addresses {SERVICE_AREA_TEXT}, so no visits are planned here.</p>
                <OutsideArea className="mt-3" />
              </div>
            )}
            {active.kind === "business" && (
              <IndustrialServicePanel
                location={active}
                busy={pending}
                notice={state.notices[`service:${active.id}`]}
                onToggle={(on) => toggleService({ locationId: active.id, on })}
              />
            )}
            {active.filters.length === 0 && (
              <p className="mt-4 text-housing-500">
                No filters here yet.{" "}
                <Link
                  href={addFilterUrl({ location: active.id })}
                  className="font-semibold text-clearwater-600 underline underline-offset-2"
                >
                  Add a filter
                </Link>
              </p>
            )}
            <h2 className="sr-only">Filters at {active.name}</h2>
            <ul className="mt-4 space-y-4">
              {active.filters.map((f) => (
                <FilterCard
                  key={f.id}
                  filter={f}
                  location={active}
                  business={active.kind === "business"}
                  handService={active.handService}
                  industrial={!!active.industrialService}
                  busy={pending}
                  today={today}
                  notice={state.notices[f.id]}
                  dispatch={dispatch}
                />
              ))}
            </ul>
          </div>
        </section>

        <aside className="space-y-6">
          <section aria-labelledby="upcoming-title" className="rounded-panel border border-line bg-white p-5">
            <h2 id="upcoming-title" className="flex items-center gap-2 font-semibold">
              <Wrench className="size-4 text-clearwater" aria-hidden /> Planned visits
            </h2>
            <p className="mt-1 text-sm text-housing-500">We agree each day with you by email first.</p>
            {visits.length === 0 ? (
              <p className="mt-3 text-sm text-housing-500">
                Nothing scheduled. Choose a plan or resume a filter to plan its next visit.
              </p>
            ) : (
              <ol className="mt-4 space-y-4 border-l-2 border-line pl-4">
                {visits.slice(0, 6).map((s) => {
                  const loc = state.locations.find((l) => l.id === s.locationId)!;
                  const total = dayCharge(s.items.map(({ filter }) => filter));
                  const nameOn = (plan: PlanId) =>
                    visitName(
                      s.items.map(({ filter }) => filter).filter((f) => f.plan === plan),
                      plan,
                    );
                  return (
                    <li key={`${s.date}-${s.locationId}`} className="relative">
                      <span
                        className="absolute top-1.5 -left-[1.4rem] size-2.5 rounded-full bg-clearwater ring-4 ring-white"
                        aria-hidden
                      />
                      <p className="text-sm font-semibold">
                        {s.date === today ? "Due now" : fmt(s.date, today)}{" "}
                        <span className="font-normal text-housing-500">at {loc.name}</span>
                      </p>
                      <ul className="mt-1 text-sm text-housing-500">
                        {s.items.map(({ filter }) => (
                          <li key={filter.id}>
                            {filter.quantity > 1 ? `${filter.quantity} × ` : ""}
                            {filter.label}
                            <span className="text-sediment-700">, {nameOn(filter.plan)} visit</span>
                          </li>
                        ))}
                      </ul>
                      <p className="mt-1 text-sm tabular-nums">{formatCents(total)}</p>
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
              We don&apos;t collect cards on this site. Each visit is billed after it&apos;s done, plus sales tax. A
              home&apos;s first Essential, Signature or Reserve visit adds a one-time {formatCents(SETUP_FEE_CENTS)}{" "}
              setup fee, not shown in these totals.
            </p>
            <table className="mt-4 w-full text-left">
              <caption className="sr-only">
                Next charge for each active filter. Filters on one visit share one charge.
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
                    Next charge
                  </th>
                </tr>
              </thead>
              <tbody>
                {state.locations
                  .flatMap((l) => l.filters.filter((f) => !f.paused && f.plan !== "value").map((f) => ({ l, f })))
                  .map(({ l, f }) => (
                    <tr key={f.id} className="border-t border-line align-top">
                      <th scope="row" className="py-2 pr-2 font-normal">
                        {f.label}
                      </th>
                      <td className="py-2 pr-2">{nextCharge(l, f).name}</td>
                      <td className="py-2 text-right tabular-nums">
                        {formatCents(nextCharge(l, f).totalCents)}
                        {nextCharge(l, f).filters > f.quantity && (
                          <span className="block text-xs text-housing-500">shared visit</span>
                        )}
                      </td>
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
          </section>
        </aside>
      </div>
    </div>
  );
}

function FilterCard({
  filter: f,
  location,
  business,
  handService,
  industrial,
  busy,
  today,
  notice,
  dispatch,
}: {
  filter: SubscribedFilter;
  location: Location;
  business: boolean;
  handService: boolean;
  industrial: boolean;
  busy: boolean;
  today: string;
  notice?: string;
  dispatch: (a: HubAction) => void;
}) {
  // Unique radio names: Next.js keeps a hidden copy of the page mounted, and
  // two mounted radio groups with one name break React's radio handling.
  const uid = useId();
  // What's being typed in the quantity box. Otherwise it shows the saved number.
  const [typed, setTyped] = useState<string>();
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
  const noPlan = f.plan === "value";
  const intervalId = `interval-${f.id}`;

  return (
    <li
      className={`rounded-panel border p-5 ${urgent ? "border-sediment" : "border-line"} ${f.paused ? "bg-media" : "bg-white"}`}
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
                {d === f.ratedDays ? " (suggested)" : ""}
              </option>
            ))}
          </select>
        </div>
        <div>
          <p className="text-housing-500">{NEXT_LABEL[f.plan]}</p>
          <p className="mt-1 flex h-9 items-center gap-1.5 font-medium">
            <CalendarClock className="size-4 text-housing-500" aria-hidden />
            {f.nextShipOn && !noPlan
              ? f.nextShipOn === today
                ? "Due now"
                : fmt(f.nextShipOn, today)
              : "Not scheduled"}
          </p>
        </div>
        <div>
          {business ? (
            <>
              <label htmlFor={`qty-${f.id}`} className="block text-housing-500">
                Quantity per visit
              </label>
              <input
                id={`qty-${f.id}`}
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX_QUANTITY}
                value={typed ?? f.quantity}
                onChange={(e) => setTyped(e.target.value)}
                onBlur={() => {
                  const quantity = Number(typed ?? f.quantity);
                  setTyped(undefined);
                  if (quantity !== f.quantity) dispatch({ type: "setQuantity", id: f.id, quantity });
                }}
                className="mt-1 h-9 w-28 rounded-field border border-line px-2 font-medium tabular-nums"
              />
            </>
          ) : (
            <>
              <p className="text-housing-500">Per visit</p>
              <p className="mt-1 flex h-9 items-center font-medium tabular-nums">
                {noPlan ? "No charge" : formatCents(nextCharge(location, f).totalCents)}
                {f.plan !== "value" && (
                  <span className="ml-2 text-xs font-normal text-housing-500">
                    covers {nextCharge(location, f).filters} filter{nextCharge(location, f).filters === 1 ? "" : "s"}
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
      ) : !handService ? (
        <p className="mt-5 text-sm text-housing-500">
          {planById("value").summary} Plans aren&apos;t offered at this address.
        </p>
      ) : (
        <fieldset className="mt-5">
          <legend className="text-sm text-housing-500">Plan</legend>
          <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
            {PLANS.map((p, i) => {
              const c = nextCharge(location, f, p.id);
              const checked = f.plan === p.id;
              const allowed = planAllowed(p.id, { handService });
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
                    {/* Rising pleat bars mark the step up from Signature to Reserve. */}
                    <span className="flex h-3.5 items-end gap-[2px]" aria-hidden>
                      {[0, 1].map((b) => (
                        <span
                          key={b}
                          className={`w-[3px] rounded-full ${b <= i ? (checked ? "bg-clearwater-100" : "bg-clearwater") : checked ? "bg-white/25" : "bg-line"}`}
                          style={{ height: `${(b + 1) * 50}%` }}
                        />
                      ))}
                    </span>
                    {c.name}
                  </span>
                  <span
                    className={`mt-0.5 flex items-center gap-1.5 ${checked ? "text-white/80" : "text-housing-500"}`}
                  >
                    <Wrench className="size-3.5" aria-hidden />
                    {p.method}
                  </span>
                  {!allowed ? (
                    <span className="mt-1.5">Not offered at this address</span>
                  ) : (
                    <span className="mt-1.5 font-medium tabular-nums">
                      {formatCents(c.totalCents)}
                      <span className={`font-normal ${checked ? "text-white/70" : "text-housing-500"}`}>
                        {" per visit"}
                      </span>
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
        {noPlan ? null : f.paused ? (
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
              <Wrench className="size-4" aria-hidden />
              {SEND_LABEL}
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
        <p role="status" aria-live="polite" className="ml-auto text-sm text-clearwater-600">
          {notice}
        </p>
      </div>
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
            {INDUSTRIAL_TIERS.map((t) => `${formatCents(t.visitCents)} a visit for up to ${t.upTo} air filters`).join(
              ", ",
            )}
            . One visit every three months.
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

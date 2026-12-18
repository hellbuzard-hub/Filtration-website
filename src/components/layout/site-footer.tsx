import Link from "next/link";
import { SUPPORT_EMAIL } from "@/lib/contact";
import { Logo } from "@/components/brand/logo";

const COLUMNS = [
  {
    title: "Air",
    links: [
      ["Furnace and AC filters", "/shop/air#hvac"],
      ["Commercial HVAC", "/shop/air#hvac"],
      ["Air purifier filters", "/shop/air#purifier"],
    ],
  },
  {
    title: "Water",
    links: [
      ["Refrigerator filters", "/shop/water#fridge"],
      ["Whole-house sediment and carbon", "/shop/water#whole-house"],
      ["Reverse osmosis kits", "/shop/water#reverse-osmosis"],
      ["Commercial food service", "/shop/water#foodservice"],
    ],
  },
  {
    title: "Industrial",
    links: [
      ["Hydraulic filters", "/shop/industrial#hydraulic"],
      ["Oil filters", "/shop/industrial#oil"],
      ["Dust collection", "/shop/industrial#dust"],
      ["Industrial service", "/#industrial-service"],
    ],
  },
  {
    title: "Your filters",
    links: [
      ["Subscription hub", "/account/subscriptions"],
      ["Find my filter", "/find"],
      ["How subscriptions work", "/#subscriptions"],
      ["Plans", "/#plans"],
      ["Customer support", "/support"],
    ],
  },
] as const;

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-white">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-2 lg:grid-cols-[1.3fr_repeat(4,1fr)]">
        <div className="max-w-xs">
          <Logo />
          <p className="mt-4 text-sm font-semibold">Quality without compromise.</p>
          <p className="mt-2 text-sm leading-6 text-housing-500">
            The right filter. At the right time. Without hassle.
          </p>
          <a href={`mailto:${SUPPORT_EMAIL}`} className="mt-3 inline-block max-w-full text-sm font-semibold underline">
            <span className="break-all">{SUPPORT_EMAIL}</span>
          </a>
        </div>
        {COLUMNS.map((c) => (
          <div key={c.title}>
            <h2 className="text-sm font-semibold">{c.title}</h2>
            <ul className="mt-3 space-y-2 text-sm text-housing-500">
              {c.links.map(([label, href]) => (
                <li key={label}>
                  <Link href={href} className="hover:text-housing">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-line">
        <p className="mx-auto max-w-7xl px-4 py-5 text-xs text-housing-500 sm:px-6">© {2026} Filtronix</p>
      </div>
    </footer>
  );
}

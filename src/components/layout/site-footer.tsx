import Link from "next/link";
import { Logo } from "@/components/brand/logo";

const COLUMNS = [
  {
    title: "Air",
    links: [
      ["Furnace and AC filters", "/#air"],
      ["Commercial HVAC", "/#air"],
      ["Air purifier filters", "/#air"],
    ],
  },
  {
    title: "Water",
    links: [
      ["Refrigerator filters", "/#water"],
      ["Whole-house sediment and carbon", "/#water"],
      ["Reverse osmosis kits", "/#water"],
      ["Commercial food service", "/#foodservice"],
    ],
  },
  {
    title: "Industrial",
    links: [
      ["Hydraulic filters", "/#industrial"],
      ["Oil filters", "/#industrial"],
      ["Dust collection", "/#industrial"],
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
    ],
  },
] as const;

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-white">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-2 lg:grid-cols-[1.3fr_repeat(4,1fr)]">
        <div className="max-w-xs">
          <Logo />
          <p className="mt-4 text-sm leading-6 text-housing-500">
            Air, water and industrial filtration for homes, kitchens and plants, delivered on the schedule your equipment needs.
          </p>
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
        <p className="mx-auto max-w-7xl px-4 py-5 text-xs text-housing-500 sm:px-6">© {2026} PureFlow Filtration</p>
      </div>
    </footer>
  );
}

import Link from "next/link";
import { Logo } from "@/components/brand/logo";

const COLUMNS = [
  { title: "Homes", links: [["Refrigerator filters", "/#homes"], ["Under-sink and RO", "/#homes"], ["Whole-house", "/#homes"], ["Furnace and AC filters", "/#homes"]] },
  { title: "Business", links: [["Commercial water", "/#business"], ["Industrial cartridges", "/#business"], ["HVAC panels and pockets", "/#business"], ["Multi-site accounts", "/#business"]] },
  { title: "Your filters", links: [["Subscription hub", "/account/subscriptions"], ["Find my filter", "/find"], ["How subscriptions work", "/#subscriptions"], ["Plans: Value, Good, Best", "/#plans"]] },
] as const;

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-white">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.3fr_repeat(3,1fr)]">
        <div className="max-w-xs">
          <Logo />
          <p className="mt-4 text-sm leading-6 text-housing-500">
            Water and air filters for homes and facilities, delivered on the schedule your equipment needs.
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
        <p className="mx-auto max-w-7xl px-4 py-5 text-xs text-housing-500 sm:px-6">
          © {2026} PureFlow Filtration
        </p>
      </div>
    </footer>
  );
}

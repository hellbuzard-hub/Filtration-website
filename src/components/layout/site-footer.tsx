import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { BRAND, TAGLINE } from "@/lib/brand";
import { SUPPORT_EMAIL } from "@/lib/contact";
import { SERVICE_AREA_TEXT } from "@/lib/service-area";

const COLUMNS = [
  {
    title: "Services",
    links: [
      ["Homes", "/services#homes"],
      ["Hotels and restaurants", "/services#hospitality"],
      ["Industrial sites", "/services#industrial"],
      ["Pricing", "/pricing"],
      ["Request service", "/request"],
    ],
  },
  {
    title: "Filters",
    links: [
      ["Air", "/shop/air"],
      ["Water", "/shop/water"],
      ["Kitchen and ice", "/shop/water#foodservice"],
      ["Industrial", "/shop/industrial"],
      ["Find my filter", "/find"],
    ],
  },
  {
    title: "Your account",
    links: [
      ["My filters", "/account/subscriptions"],
      ["How service works", "/#subscriptions"],
      ["Customer support", "/support"],
      ["Privacy", "/privacy"],
    ],
  },
] as const;

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-white pb-safe-nav">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-2 lg:grid-cols-[1.6fr_repeat(3,1fr)]">
        <div className="max-w-xs">
          <Logo />
          <p className="mt-4 text-sm font-semibold">Quality without compromise.</p>
          <p className="mt-2 text-sm leading-6 text-housing-500">{TAGLINE}</p>
          <p className="mt-2 text-sm leading-6 text-housing-500">We visit addresses {SERVICE_AREA_TEXT}.</p>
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
        <p className="mx-auto max-w-7xl px-4 py-5 text-xs text-housing-500 sm:px-6">
          © {2026} {BRAND}
        </p>
      </div>
    </footer>
  );
}

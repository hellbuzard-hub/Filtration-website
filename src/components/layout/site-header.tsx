import Link from "next/link";
import { Search } from "lucide-react";
import { Logo } from "@/components/brand/logo";

const NAV = [
  { href: "/services", label: "Services" },
  { href: "/services#hospitality", label: "Hotels and restaurants" },
  { href: "/pricing", label: "Pricing" },
  { href: "/shop", label: "Filters" },
  { href: "/support", label: "Support" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-media/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-4 sm:px-6">
        <Logo />
        <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className="rounded-field px-3 py-2 text-sm font-medium text-housing-700 hover:bg-media-deep"
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <Link
            href="/find"
            aria-label="Find my filter"
            className="btn hidden min-h-10 px-3 text-sm btn-outline sm:inline-flex"
          >
            <Search className="size-4" aria-hidden />
          </Link>
          <Link href="/account/subscriptions" className="btn hidden min-h-10 text-sm btn-outline md:inline-flex">
            My filters
          </Link>
          <Link href="/request" className="btn min-h-10 px-3 text-sm whitespace-nowrap btn-primary sm:px-5">
            Request service
          </Link>
        </div>
      </div>
    </header>
  );
}

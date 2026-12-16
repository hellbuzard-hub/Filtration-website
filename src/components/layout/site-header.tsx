import Link from "next/link";
import { Search, User } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { CartButton } from "@/components/cart/cart-button";

const NAV = [
  { href: "/shop/air", label: "Air" },
  { href: "/shop/water", label: "Water" },
  { href: "/shop/industrial", label: "Industrial" },
  { href: "/shop/water#foodservice", label: "Food service" },
  { href: "/#plans", label: "Subscriptions" },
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
          <Link href="/find" className="btn hidden min-h-10 text-sm btn-outline sm:inline-flex">
            <Search className="size-4" aria-hidden /> Find my filter
          </Link>
          <Link href="/account/subscriptions" className="btn hidden min-h-10 text-sm btn-ink md:inline-flex">
            <User className="size-4" aria-hidden /> My filters
          </Link>
          <CartButton />
        </div>
      </div>
    </header>
  );
}

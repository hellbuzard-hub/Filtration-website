"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ConciergeBell, House, RefreshCcw, Search, Tag } from "lucide-react";

const ITEMS = [
  { href: "/", label: "Home", icon: House, match: (p: string) => p === "/" },
  { href: "/services", label: "Services", icon: ConciergeBell, match: (p: string) => p.startsWith("/services") },
  { href: "/pricing", label: "Pricing", icon: Tag, match: (p: string) => p.startsWith("/pricing") },
  {
    href: "/shop",
    label: "Filters",
    icon: Search,
    match: (p: string) => ["/shop", "/products", "/find"].some((x) => p.startsWith(x)),
  },
  {
    href: "/account/subscriptions",
    label: "My filters",
    icon: RefreshCcw,
    match: (p: string) => p.startsWith("/account"),
  },
];

export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Quick"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="grid grid-cols-5">
        {ITEMS.map(({ href, label, icon: Icon, match }) => {
          const active = match(pathname);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex flex-col items-center gap-1 py-2.5 text-[0.7rem] font-medium ${active ? "text-clearwater-600" : "text-housing-500"}`}
              >
                <Icon className="size-5" aria-hidden />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

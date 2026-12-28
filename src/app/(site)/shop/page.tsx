import type { Metadata } from "next";
import Link from "next/link";
import { FindForm } from "@/components/layout/find-form";
import { DIVISIONS } from "@/lib/catalog/divisions";

export const metadata: Metadata = {
  title: "Filters",
  description: "Air, water and industrial filters, installed on a schedule around Dayton and Springfield, Ohio.",
  alternates: { canonical: "/shop" },
};

export default function ShopPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-bold font-plate sm:text-4xl">Filters</h1>
      <div className="mt-6 max-w-xl">
        <FindForm size="md" />
      </div>
      <div className="mt-8 grid gap-6 md:grid-cols-3">
        {DIVISIONS.map((d) => (
          <section
            key={d.id}
            aria-labelledby={`${d.id}-title`}
            className="rounded-panel border border-line bg-white p-6"
          >
            <h2 id={`${d.id}-title`} className="text-2xl font-bold font-plate">
              <Link href={`/shop/${d.id}`} className="hover:underline">
                {d.name}
              </Link>
            </h2>
            <p className="mt-1 text-housing-500">{d.summary}</p>
            <ul className="mt-4 space-y-1.5">
              {d.categories.map((c) => (
                <li key={c.id}>
                  <Link
                    href={`/shop/${d.id}#${c.anchor}`}
                    className="text-housing-700 hover:text-clearwater-600 hover:underline"
                  >
                    {c.name}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

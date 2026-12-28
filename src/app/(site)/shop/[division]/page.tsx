import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DIVISION_ICON } from "@/components/layout/division-icon";
import { FindForm } from "@/components/layout/find-form";
import { ProductCard } from "@/components/product/product-card";
import { getDivisionProducts } from "@/lib/data/catalog";
import { DIVISION_IDS, DIVISIONS, divisionById, isDivisionId, type DivisionId } from "@/lib/catalog/divisions";
import { formatCents } from "@/lib/money";
import { INDUSTRIAL_TIERS } from "@/lib/subscriptions/visits";

export function generateStaticParams() {
  return DIVISION_IDS.map((division) => ({ division }));
}

export async function generateMetadata({ params }: PageProps<"/shop/[division]">): Promise<Metadata> {
  const { division } = await params;
  if (!isDivisionId(division)) return { title: "Not found" };
  const d = divisionById(division);
  return { title: `${d.name} filters`, description: d.intro, alternates: { canonical: `/shop/${division}` } };
}

export default async function DivisionPage({ params }: PageProps<"/shop/[division]">) {
  const { division } = await params;
  if (!isDivisionId(division)) notFound();
  const d = divisionById(division);
  const products = await getDivisionProducts(division);
  const Icon = DIVISION_ICON[division];

  return (
    <>
      <section className="border-b border-line bg-white">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 md:py-14">
          <nav aria-label="Divisions" className="flex gap-1 text-sm">
            {DIVISIONS.map((x) => (
              <Link
                key={x.id}
                href={`/shop/${x.id}`}
                aria-current={x.id === division ? "page" : undefined}
                className={`rounded-field px-3 py-1.5 font-medium ${x.id === division ? "bg-housing text-white" : "text-housing-700 hover:bg-media-deep"}`}
              >
                {x.name}
              </Link>
            ))}
          </nav>
          <h1 className="mt-6 flex items-center gap-3 text-3xl font-bold font-plate sm:text-4xl">
            <Icon className="size-8 text-clearwater" aria-hidden /> {d.name} filters
          </h1>
          <p className="mt-3 max-w-[64ch] text-lg leading-relaxed text-housing-700">{d.intro}</p>
          {division === "air" && (
            <div className="mt-6 max-w-xl">
              <p className="mb-2 text-sm font-medium">Know your size? Type it as printed on the frame, like 16x25x1.</p>
              <FindForm size="md" />
            </div>
          )}
          <ul className="mt-6 flex flex-wrap gap-2 text-sm">
            {d.categories.map((c) => (
              <li key={c.id}>
                <a
                  href={`#${c.anchor}`}
                  className="inline-block rounded-field border border-line px-3 py-1.5 hover:border-housing-500"
                >
                  {c.name}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-14 px-4 py-12 sm:px-6">
        {d.categories.map((c) => {
          const list = products.filter((p) => p.category === c.id);
          if (list.length === 0) return null;
          return (
            <section key={c.id} id={c.anchor} aria-labelledby={`${c.anchor}-title`} className="scroll-mt-6">
              <h2 id={`${c.anchor}-title`} className="text-2xl font-bold font-plate">
                {c.name}
              </h2>
              <p className="mt-2 max-w-[64ch] text-housing-700">{c.blurb}</p>
              <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {list.map((p) => (
                  <li key={p.slug}>
                    <ProductCard product={p} />
                  </li>
                ))}
              </ul>
              {c.id === "FOODSERVICE" && <ServiceNote division={division} />}
            </section>
          );
        })}
        {division === "industrial" && <ServiceNote division={division} />}
      </div>
    </>
  );
}

function ServiceNote({ division }: { division: DivisionId }) {
  return (
    <aside className="mt-8 flex flex-col gap-4 rounded-panel bg-housing p-6 text-white sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="text-lg font-bold font-plate">
          {division === "industrial" ? "Let us change your air filters" : "Kitchen filters swapped for you"}
        </p>
        <p className="mt-1 max-w-[60ch] text-white/80">
          Industrial service starts at {formatCents(INDUSTRIAL_TIERS[0].visitCents)} a visit, every three months, with
          air filters and labor included.
          {division !== "industrial" && " Kitchen and water filters are added at the prices above."} Around Dayton and
          Springfield.
        </p>
      </div>
      <Link href="/#industrial-service" className="btn shrink-0 btn-primary">
        See Industrial service
      </Link>
    </aside>
  );
}

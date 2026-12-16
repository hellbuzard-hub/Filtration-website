import type { Metadata } from "next";
import { Suspense } from "react";
import { z } from "zod";
import { FindForm } from "@/components/layout/find-form";
import { safeText } from "@/lib/validation";

export const metadata: Metadata = { title: "Find my filter", robots: { index: false } };

const querySchema = z.object({ q: safeText(80).optional().catch(undefined) });

export default function FindPage({ searchParams }: PageProps<"/find">) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <h1 className="font-plate text-3xl font-bold">Find my filter</h1>
      <Suspense fallback={<div className="mt-6 h-13 rounded-field bg-white" />}>
        <Results searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Results({ searchParams }: Pick<PageProps<"/find">, "searchParams">) {
  const { q } = querySchema.parse(await searchParams);
  return (
    <>
      <div className="mt-6">
        <FindForm defaultValue={q} size="md" />
      </div>
      <p className="mt-6 text-housing-500">
        {q ? (
          <>
            Matching for <span className="font-semibold text-housing">{q}</span> starts working once the filter catalog is
            loaded. Until then, nothing is searched.
          </>
        ) : (
          "Enter a fridge model, a filter size such as 20 × 25 × 1, or a part number from the old cartridge."
        )}
      </p>
    </>
  );
}

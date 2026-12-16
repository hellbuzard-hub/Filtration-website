import Link from "next/link";
import { FindForm } from "@/components/layout/find-form";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-20 sm:px-6">
      <h1 className="text-3xl font-bold font-plate">This page doesn&apos;t exist</h1>
      <p className="mt-3 text-housing-500">Search for your filter instead, or go back to the home page.</p>
      <div className="mt-8">
        <FindForm size="md" />
      </div>
      <Link href="/" className="mt-6 inline-block font-semibold text-clearwater-600 hover:underline">
        Go to the home page
      </Link>
    </div>
  );
}

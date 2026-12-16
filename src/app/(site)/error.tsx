"use client";

export default function SiteError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-2xl px-4 py-20 sm:px-6">
      <h1 className="font-plate text-3xl font-bold">This page didn&apos;t load</h1>
      <p className="mt-3 text-housing-500">Something failed on our side. Try again; if it keeps happening, come back in a few minutes.</p>
      <button type="button" onClick={reset} className="btn btn-primary mt-8">
        Try again
      </button>
    </div>
  );
}

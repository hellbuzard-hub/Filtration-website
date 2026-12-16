import type { ReactNode } from "react";

export function AuthShell({
  title,
  subtitle,
  wide,
  children,
}: {
  title: string;
  subtitle: string;
  /** For longer forms with side-by-side fields. */
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="bg-pleats">
      <div className={`mx-auto flex flex-col px-4 py-12 sm:py-20 ${wide ? "max-w-2xl" : "max-w-md"}`}>
        <div className="rounded-panel border border-line bg-white p-6 shadow-lift sm:p-8">
          <h1 className="font-plate text-2xl font-bold">{title}</h1>
          <p className="mt-1 text-housing-500">{subtitle}</p>
          <div className="mt-6">{children}</div>
        </div>
      </div>
    </div>
  );
}

export function FormSkeleton() {
  return (
    <div className="space-y-4" aria-hidden>
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-11 animate-pulse rounded-field bg-media-deep" />
      ))}
    </div>
  );
}

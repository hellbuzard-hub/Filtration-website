import type { Metadata } from "next";
import Link from "next/link";
import { SUPPORT_EMAIL } from "@/lib/contact";

export const metadata: Metadata = {
  title: "Customer support",
  description: "Get help with filter selection, in-person sales and Filtronix subscriptions.",
  alternates: { canonical: "/support" },
};

const topics = [
  {
    title: "Find a replacement",
    detail: "Use the part number on the old filter, your appliance model or the dimensions printed on the frame.",
    href: "/find",
    action: "Find my filter",
  },
  {
    title: "In-person sales and service",
    detail: "Tell us your ZIP code and filter type to ask about a purchase or an installation visit.",
    href: `mailto:${SUPPORT_EMAIL}`,
    action: "Email Filtronix",
  },
  {
    title: "Change a visit",
    detail: "Choose a location and filter to skip a visit, pause visits or change the interval.",
    href: "/account/subscriptions",
    action: "Manage my filters",
  },
] as const;

export default function SupportPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-bold font-plate sm:text-4xl">Customer support</h1>
      <div className="mt-8 grid gap-6 md:grid-cols-3">
        {topics.map(({ title, detail, href, action }) => (
          <section key={href} className="flex flex-col rounded-panel border border-line bg-white p-6">
            <h2 className="text-xl font-bold">{title}</h2>
            <p className="mt-2 mb-6 leading-relaxed text-housing-500">{detail}</p>
            <Link href={href} className="mt-auto self-start font-semibold underline">
              {action}
            </Link>
          </section>
        ))}
      </div>
      <section className="mt-10 max-w-2xl border-t border-line pt-8">
        <h2 className="text-xl font-bold">Visits, billing and subscription help</h2>
        <p className="mt-2 leading-relaxed text-housing-500">
          Tell us the address and which filter it&apos;s about. A photo of the filter&apos;s label can help us identify
          it. Please leave out passwords, payment details and banking information.
        </p>
        <a href={`mailto:${SUPPORT_EMAIL}`} className="mt-4 inline-block max-w-full font-semibold underline">
          <span className="break-all">{SUPPORT_EMAIL}</span>
        </a>
      </section>
    </div>
  );
}

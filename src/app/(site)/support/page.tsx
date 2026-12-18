import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { SHIPPING_TEXT } from "@/lib/cart/shipping";

export const metadata: Metadata = {
  title: "Customer support",
  description: "Find a replacement filter, check an order, or manage upcoming Filtronix deliveries.",
};

const topics = [
  {
    title: "Find a replacement",
    detail: "Use the part number on the old filter, your appliance model or the dimensions printed on the frame.",
    href: "/find",
    action: "Find my filter",
  },
  {
    title: "Check an order",
    detail: "Sign in to see orders placed with your account. For a guest purchase, keep your order number handy.",
    href: "/account/orders",
    action: "View my orders",
  },
  {
    title: "Change a delivery",
    detail:
      "Choose a location and filter to skip a shipment, pause deliveries, change the replacement interval or cancel the filter.",
    href: "/account/subscriptions",
    action: "Manage my filters",
  },
] as const;

export default function SupportPage() {
  // Only a verified public contact address belongs in SUPPORT_EMAIL. Never use a login or admin fallback.
  const inbox = z.email().safeParse(process.env.SUPPORT_EMAIL?.trim());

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
      <section className="mt-10 max-w-2xl" aria-labelledby="cancel-title">
        <h2 id="cancel-title" className="text-xl font-bold">
          Cancel a filter
        </h2>
        <ol className="mt-2 list-decimal space-y-1 pl-5 leading-relaxed text-housing-500">
          <li>
            Sign in and open{" "}
            <Link href="/account/subscriptions" className="font-semibold text-housing underline">
              My filters
            </Link>
            .
          </li>
          <li>Choose the location, then select Cancel filter on the filter you no longer need.</li>
          <li>Check the filter&apos;s name and part number, then select Cancel this filter.</li>
        </ol>
        <p className="mt-2 leading-relaxed text-housing-500">
          Nothing more is scheduled or charged for a cancelled filter. Orders already paid, and a charge already under
          way, aren&apos;t changed, and your other filters stay as they are. At a site with Industrial service,
          cancelling a filter doesn&apos;t end the site&apos;s service. To stop deliveries for a while instead, select
          Pause.
        </p>
      </section>
      <section className="mt-10 max-w-2xl">
        <h2 className="text-xl font-bold">Standard shipping</h2>
        <p className="mt-2 leading-relaxed text-housing-500">{SHIPPING_TEXT}</p>
        <p className="mt-2 leading-relaxed text-housing-500">
          Local hand delivery and installation have separate fees. Check your plan in My filters before making changes.
        </p>
      </section>
      {inbox.success && (
        <section className="mt-10 max-w-2xl border-t border-line pt-8">
          <h2 className="text-xl font-bold">Orders, returns and subscription help</h2>
          <p className="mt-2 leading-relaxed text-housing-500">
            Include your order number if you have one. A photo can help us identify a damaged filter. Please leave out
            passwords, payment details and banking information.
          </p>
          <a href={`mailto:${inbox.data}`} className="mt-4 inline-block max-w-full font-semibold underline">
            <span className="break-all">{inbox.data}</span>
          </a>
        </section>
      )}
    </div>
  );
}

import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { SUPPORT_EMAIL } from "@/lib/contact";

export const metadata: Metadata = {
  title: "Privacy",
  description: `What ${BRAND} keeps when you request service or open an account, why, and how to have it deleted.`,
  alternates: { canonical: "/privacy" },
};

const SECTIONS = [
  {
    title: "When you request service",
    body: [
      "We keep what you type in the form: your name, email address, phone number and organization if you give them, the kind of place, its ZIP code and size, and what you need.",
      "We use it to answer you and to prepare a quote. The owners read it. We don't add you to a mailing list.",
    ],
  },
  {
    title: "When you open an account",
    body: [
      "We keep your name and email address, the addresses you add, whether each is a home or a business, a purchase order number if you give one, and the filters, plans and dates you save there. Your password is stored only in scrambled form, so we can't read it.",
      "We use it to plan and carry out your visits.",
    ],
  },
  {
    title: "What the website does by itself",
    body: [
      "Signing in sets cookies that keep you signed in and protect the sign-in form. There are no advertising or tracking cookies and no visitor statistics.",
      "To stop abuse, the website briefly counts how many times a form is sent from one internet address, email address or account.",
    ],
  },
  {
    title: "Who else handles it",
    body: [
      "The companies that host our website and database store this information for us. We don't sell it, and we don't give it to anyone for their own marketing.",
      "Some pages link to other companies. Their own privacy notices apply once you are there.",
    ],
  },
  {
    title: "Payment details",
    body: ["This website doesn't ask for card or bank details. Please don't send them in a form or an email."],
  },
];

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 md:py-16">
      <h1 className="text-4xl font-plate sm:text-6xl">Privacy</h1>
      <p className="mt-5 max-w-[60ch] text-lg leading-relaxed text-housing-700">
        What we keep, why we keep it, and how to have it deleted.
      </p>
      <div className="mt-12 max-w-[68ch] space-y-10">
        {SECTIONS.map((s) => (
          <section key={s.title}>
            <h2 className="text-2xl font-plate">{s.title}</h2>
            {s.body.map((p) => (
              <p key={p} className="mt-3 leading-relaxed text-housing-700">
                {p}
              </p>
            ))}
          </section>
        ))}
        <section>
          <h2 className="text-2xl font-plate">See, correct or delete it</h2>
          <p className="mt-3 leading-relaxed text-housing-700">
            Write to{" "}
            <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold break-all underline">
              {SUPPORT_EMAIL}
            </a>{" "}
            from the address you used. We will send you what we have, correct it, or delete it. We may keep records we
            need for taxes or by law.
          </p>
        </section>
        <p className="text-sm text-housing-500">Last updated December 28, 2026.</p>
      </div>
    </div>
  );
}

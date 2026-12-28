import type { Metadata } from "next";
import { Logo } from "@/components/brand/logo";
import PageNotFound from "./(site)/not-found";

export const metadata: Metadata = { title: "Page not found" };

/**
 * Addresses that match no page at all, which are outside the (site) layout.
 * Next.js sends this along with every page, so it leaves out the full header and footer.
 */
export default function NotFound() {
  return (
    <>
      <header className="border-b border-line">
        <div className="mx-auto flex h-16 max-w-7xl items-center px-4 sm:px-6">
          <Logo />
        </div>
      </header>
      <main className="flex-1">
        <PageNotFound />
      </main>
    </>
  );
}

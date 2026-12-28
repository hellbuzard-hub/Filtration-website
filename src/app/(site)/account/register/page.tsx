import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell, FormSkeleton } from "@/components/account/auth-shell";
import { RegisterForm } from "@/components/account/auth-forms";
import { OpeningNote } from "@/components/layout/opening-note";
import { skipIfSignedIn } from "@/lib/auth-guards";
import { safeCallbackUrl } from "@/lib/safe-redirect";

export const metadata: Metadata = { title: "Create account", robots: { index: false } };

export default function RegisterPage({ searchParams }: PageProps<"/account/register">) {
  return (
    <AuthShell
      title="Create your account"
      subtitle="Save your filters by home or site and get replacements on schedule."
    >
      <OpeningNote className="mb-5" />
      <Suspense fallback={<FormSkeleton />}>
        <Form searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}

async function Form({ searchParams }: Pick<PageProps<"/account/register">, "searchParams">) {
  const callbackUrl = safeCallbackUrl((await searchParams).callbackUrl);
  await skipIfSignedIn(callbackUrl);
  return <RegisterForm callbackUrl={callbackUrl} />;
}

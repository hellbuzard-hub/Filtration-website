import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell, FormSkeleton } from "@/components/account/auth-shell";
import { LoginForm } from "@/components/account/auth-forms";
import { skipIfSignedIn } from "@/lib/auth-guards";
import { safeCallbackUrl } from "@/lib/safe-redirect";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default function LoginPage({ searchParams }: PageProps<"/account/login">) {
  return (
    <AuthShell title="Sign in" subtitle="See your filters, change plans and manage visits.">
      <Suspense fallback={<FormSkeleton />}>
        <Form searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}

async function Form({ searchParams }: Pick<PageProps<"/account/login">, "searchParams">) {
  const callbackUrl = safeCallbackUrl((await searchParams).callbackUrl);
  await skipIfSignedIn(callbackUrl);
  return <LoginForm callbackUrl={callbackUrl} />;
}

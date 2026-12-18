import Link from "next/link";

export default function Forbidden() {
  return (
    <main className="mx-auto flex max-w-md flex-1 flex-col items-start justify-center px-4 py-24">
      <h1 className="text-2xl font-bold font-plate">This page is for Filtronix staff</h1>
      <p className="mt-2 text-housing-500">Your account doesn&apos;t have access to it.</p>
      <Link href="/" className="mt-8 btn btn-primary">
        Back to the store
      </Link>
    </main>
  );
}

import Link from "next/link";

export function Logo() {
  return (
    <Link href="/" className="filtronix-logo" aria-label="Filtronix home">
      <span className="sr-only">Filtronix</span>
    </Link>
  );
}

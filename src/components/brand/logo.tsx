import Link from "next/link";

/** Cartridge in cross-section: four clean pleats and one loaded one. */
export function LogoMark({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect x="2" y="5" width="28" height="22" rx="4" fill="#0e2a33" />
      {[8, 13, 18, 23].map((x) => (
        <rect key={x} x={x} y="9" width="2.4" height="14" rx="1.2" fill="#3fbcb6" />
      ))}
      <rect x="23" y="9" width="2.4" height="14" rx="1.2" fill="#b8892e" />
    </svg>
  );
}

export function Logo({ inverted = false }: { inverted?: boolean }) {
  return (
    <Link href="/" className="flex items-center gap-2.5" aria-label="PureFlow Filtration home">
      <LogoMark />
      <span className={`leading-none ${inverted ? "text-white" : "text-housing"}`}>
        <span className="block text-[1.05rem] font-bold font-plate">PureFlow</span>
        <span className={`block text-[0.7rem] ${inverted ? "text-white/60" : "text-housing-500"}`}>Filtration</span>
      </span>
    </Link>
  );
}

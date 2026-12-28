import { OPENING_NOTE } from "@/lib/brand";

/** Says when visits start. Set OPENING_NOTE to null and it leaves every page. */
export function OpeningNote({ className = "" }: { className?: string }) {
  if (!OPENING_NOTE) return null;
  return <p className={`max-w-[60ch] text-sm leading-relaxed text-housing-500 ${className}`}>{OPENING_NOTE}</p>;
}

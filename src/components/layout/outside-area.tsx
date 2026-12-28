import { BRAND } from "@/lib/brand";
import { SHIPS_TO_HOMES } from "@/lib/outside-area";

/** Where to buy when we can't visit: makers that ship, bought from them directly. */
export function OutsideArea({ className = "" }: { className?: string }) {
  return (
    <div className={`text-sm text-housing-500 ${className}`} data-testid="outside-area">
      <p>
        <span className="font-semibold text-housing">Outside our area?</span> We only visit addresses near Dayton and
        Springfield. These companies ship filters, and you&apos;d buy from them directly, not from {BRAND}:
      </p>
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
        {SHIPS_TO_HOMES.map((s) => (
          <li key={s.href}>
            <a
              href={s.href}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-clearwater-600 underline underline-offset-2"
            >
              {s.name}
            </a>
            , {s.sells}
          </li>
        ))}
      </ul>
    </div>
  );
}

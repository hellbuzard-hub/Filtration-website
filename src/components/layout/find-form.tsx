import { Search } from "lucide-react";

/** Plain GET form so it works before JavaScript loads; /find validates `q`. */
export function FindForm({ defaultValue, size = "lg" }: { defaultValue?: string; size?: "lg" | "md" }) {
  return (
    <form action="/find" method="get" role="search" className="flex flex-col gap-2 sm:flex-row">
      <label className="relative flex-1">
        <span className="sr-only">Appliance model, filter size or part number</span>
        <Search
          className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-housing-500"
          aria-hidden
        />
        <input
          name="q"
          type="search"
          required
          maxLength={80}
          defaultValue={defaultValue}
          placeholder="Fridge model, filter size or part number"
          className={`w-full rounded-field border border-line bg-white pr-3 pl-11 text-housing placeholder:text-housing-500/80 focus:border-clearwater focus:outline-none ${size === "lg" ? "h-13 text-base" : "h-11 text-sm"}`}
        />
      </label>
      <button type="submit" className={`btn btn-primary ${size === "lg" ? "h-13" : ""}`}>
        Find my filter
      </button>
    </form>
  );
}

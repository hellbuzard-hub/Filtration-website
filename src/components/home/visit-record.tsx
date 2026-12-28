"use client";

import { useState } from "react";
import { PleatCartridge } from "@/components/brand/pleat-cartridge";

/** Made-up visits, one for each kind of place, to show what a written record says. */
const RECORDS = [
  {
    id: "home",
    tab: "Home",
    place: "Example home on Reserve, two filters",
    date: "March 7",
    rows: [
      { where: "Hallway return", what: "20 × 25 × 1, MERV 11", result: "Changed" },
      { where: "Upstairs return", what: "16 × 25 × 1, MERV 11", result: "Changed" },
    ],
    closing: "Old filters taken away. Next visit June 5.",
  },
  {
    id: "hotel",
    tab: "Hotel",
    place: "Example hotel, second floor",
    date: "March 7",
    rows: [
      { where: "Rooms 201 to 212", what: "One filter a room", result: "12 changed" },
      { where: "Room 213", what: "Guest in the room", result: "Next visit" },
    ],
    closing: "Old filters taken away. Next visit June 5.",
  },
  {
    id: "plant",
    tab: "Plant",
    place: "Example plant, main building",
    date: "March 7",
    rows: [
      { where: "Air handler 1", what: "24 × 24 × 2, MERV 8", result: "6 changed" },
      { where: "Office air handler", what: "20 × 20 × 2, MERV 8", result: "2 changed" },
    ],
    closing: "Old filters taken away. Next visit June 5.",
  },
] as const;

export function VisitRecord() {
  const [id, setId] = useState<(typeof RECORDS)[number]["id"]>("hotel");
  const r = RECORDS.find((x) => x.id === id)!;
  return (
    <figure>
      <div role="group" aria-label="Show an example record for" className="flex gap-1">
        {RECORDS.map((x) => (
          <button
            key={x.id}
            type="button"
            aria-pressed={x.id === id}
            onClick={() => setId(x.id)}
            className={`min-h-11 rounded-t-panel px-4 text-sm font-semibold sm:px-5 ${
              x.id === id ? "bg-white text-housing" : "text-housing-500 hover:text-housing"
            }`}
          >
            {x.tab}
          </button>
        ))}
      </div>
      <div className="drop-shadow-[0_10px_18px_rgb(2_34_79/0.16)]">
        <div className="rounded-tr-panel bg-white pleat-edge" aria-live="polite">
          <div className="px-5 pt-6 pb-7 sm:px-8 sm:pt-7">
            <div className="flex items-baseline justify-between gap-4">
              <p className="font-display text-2xl">Visit record</p>
              <p className="text-sm font-semibold">{r.date}</p>
            </div>
            <p className="mt-1 text-sm text-housing-500">{r.place}</p>
            {/* The key restarts the change-out when another record is chosen. */}
            <PleatCartridge key={r.id} used={0.82} renew className="mt-4 h-28 w-full sm:h-36" />
            <dl className="mt-4">
              {r.rows.map((row) => (
                <div key={row.where} className="flex items-baseline justify-between gap-4 border-t border-line py-3">
                  <dt>
                    <span className="block font-semibold">{row.where}</span>
                    <span className="text-sm text-housing-500">{row.what}</span>
                  </dt>
                  <dd className="shrink-0 text-right text-sm font-semibold text-clearwater-600">{row.result}</dd>
                </div>
              ))}
            </dl>
            <p className="border-t border-line pt-3 text-sm text-housing-500">{r.closing}</p>
          </div>
        </div>
      </div>
      <figcaption className="mt-3 text-sm text-housing-500">
        An example. Home Reserve, every hotel plan and every industrial visit come with a written record.
      </figcaption>
    </figure>
  );
}

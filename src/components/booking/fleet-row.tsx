"use client";

import Image from "next/image";

type Vehicle = { name: string; image: string; imageAlt: string; capacity: string; idealFor: string };

/**
 * The recommended vehicles as one row that scrolls sideways (phones and computers alike).
 * Tapping a vehicle marks it as the customer's preference; tapping it again clears it.
 */
export function FleetRow({ title, hint, selectedLabel, vehicles, selected, onSelect }: {
  title: string;
  hint: string;
  selectedLabel: string;
  vehicles: Vehicle[];
  selected: string;
  onSelect: (name: string) => void;
}) {
  return (
    <section aria-labelledby="fleet-row-heading" className="space-y-3">
      <div>
        <h2 id="fleet-row-heading" className="text-lg font-bold text-blue-950">{title}</h2>
        <p className="text-xs text-slate-500">{hint}</p>
      </div>
      <div className="-mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-2 [scrollbar-width:thin]">
        {vehicles.map((vehicle) => {
          const chosen = selected === vehicle.name;
          return (
            <button key={vehicle.name} type="button" aria-pressed={chosen} onClick={() => onSelect(chosen ? "" : vehicle.name)}
              className={`w-56 shrink-0 snap-start overflow-hidden rounded-xl border-2 bg-white text-left shadow-2xs transition sm:w-60 ${chosen ? "border-amber-400 ring-2 ring-amber-200" : "border-slate-200 hover:border-blue-950"}`}>
              <span className="relative block h-28 bg-blue-950">
                <Image src={vehicle.image} alt={vehicle.imageAlt} fill className="object-cover" sizes="240px" />
                <span className="absolute bottom-1.5 left-2 rounded bg-blue-950/80 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">{vehicle.capacity}</span>
                {chosen && <span className="absolute top-1.5 right-2 rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-bold text-blue-950">✓ {selectedLabel}</span>}
              </span>
              <span className="block p-3">
                <span className="block text-sm font-bold text-blue-950">{vehicle.name}</span>
                <span className="mt-1 line-clamp-2 block text-xs text-slate-500">{vehicle.idealFor}</span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

import Link from "next/link";
import type { DepartureRow } from "@/features/admin/dashboard-data";
import { formatIstDate, formatIstDateTime } from "@/features/bookings/format";

export function DepartureTable({ departures }: { departures: DepartureRow[] }) {
  if (departures.length === 0) return <p className="px-5 py-4 text-sm text-slate-500">No departures.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[48rem] text-left text-sm">
        <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th scope="col" className="px-4 py-2 font-semibold">Departure</th>
            <th scope="col" className="px-4 py-2 font-semibold">Tour</th>
            <th scope="col" className="px-4 py-2 font-semibold">Status</th>
            <th scope="col" className="px-4 py-2 text-right font-semibold">Seats</th>
            <th scope="col" className="px-4 py-2 text-right font-semibold">Confirmed</th>
            <th scope="col" className="px-4 py-2 text-right font-semibold">Held (unpaid)</th>
            <th scope="col" className="px-4 py-2 text-right font-semibold">Free</th>
            <th scope="col" className="px-4 py-2 font-semibold"><span className="sr-only">Bookings</span></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {departures.map((departure) => (
            <tr key={departure.id} className="hover:bg-slate-50">
              <td className="px-4 py-2 font-semibold">{formatIstDateTime(departure.departureAt)}
                {departure.returnAt && <span className="block text-xs font-normal text-slate-500">returns {formatIstDate(departure.returnAt)}</span>}
              </td>
              <td className="px-4 py-2">
                {departure.packageTitle ?? "—"}
                {departure.customerDate && <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-900">Customer&apos;s own date</span>}
              </td>
              <td className="px-4 py-2 text-xs">{departure.status.toLowerCase()}{departure.isBookable ? "" : " · not bookable"}</td>
              <td className="px-4 py-2 text-right">{departure.totalSeats ?? "—"}</td>
              <td className="px-4 py-2 text-right">{departure.confirmedSeats}</td>
              <td className="px-4 py-2 text-right">{departure.heldSeats}</td>
              <td className={`px-4 py-2 text-right font-semibold ${departure.freeSeats === 0 ? "text-red-700" : ""}`}>{departure.freeSeats ?? "—"}</td>
              <td className="px-4 py-2 text-right">
                <Link href={`/admin/bookings?departure=${departure.id}`} className="text-xs text-blue-900 hover:underline">Bookings</Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

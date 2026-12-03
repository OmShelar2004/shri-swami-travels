import Link from "next/link";
import type { BookingRow } from "@/features/admin/dashboard-data";
import { formatInr, formatIstDate, formatIstDateTime } from "@/features/bookings/format";
import { BookingStatusPill } from "./booking-status-pill";

export function BookingTable({ bookings, now }: { bookings: BookingRow[]; now: Date }) {
  if (bookings.length === 0) return <p className="px-5 py-4 text-sm text-slate-500">No bookings found.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[56rem] text-left text-sm">
        <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th scope="col" className="px-4 py-2 font-semibold">Reference</th>
            <th scope="col" className="px-4 py-2 font-semibold">Customer</th>
            <th scope="col" className="px-4 py-2 font-semibold">Trip</th>
            <th scope="col" className="px-4 py-2 text-right font-semibold">Seats</th>
            <th scope="col" className="px-4 py-2 text-right font-semibold">Total</th>
            <th scope="col" className="px-4 py-2 text-right font-semibold">Paid</th>
            <th scope="col" className="px-4 py-2 font-semibold">Status</th>
            <th scope="col" className="px-4 py-2 font-semibold">Booked</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {bookings.map((booking) => (
            <tr key={booking.reference} className="hover:bg-slate-50">
              <td className="px-4 py-2 font-semibold">
                <Link href={`/admin/bookings/${booking.reference}`} className="text-blue-900 hover:underline">{booking.reference}</Link>
              </td>
              <td className="px-4 py-2">{booking.customerName}<span className="block text-xs text-slate-500">{booking.mobileNumber}</span></td>
              <td className="px-4 py-2">{booking.packageTitle ?? "—"}<span className="block text-xs text-slate-500">{formatIstDate(booking.departureAt)}</span></td>
              <td className="px-4 py-2 text-right">{booking.travellerCount}</td>
              <td className="px-4 py-2 text-right">{formatInr(booking.totalAmountPaise)}</td>
              <td className="px-4 py-2 text-right">{formatInr(booking.amountPaidPaise)}</td>
              <td className="px-4 py-2"><BookingStatusPill status={booking.status} holdExpiresAt={booking.holdExpiresAt} now={now} /></td>
              <td className="px-4 py-2 text-xs text-slate-600">{formatIstDateTime(booking.createdAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

import { bookingStatusLabels, displayBookingStatus } from "@/features/admin/dashboard-model";

const styles: Record<string, string> = {
  PENDING_PAYMENT: "bg-amber-100 text-amber-900",
  HOLD_LAPSED: "bg-slate-200 text-slate-700",
  CONFIRMED: "bg-green-100 text-green-900",
  BALANCE_PENDING: "bg-blue-100 text-blue-900",
  COMPLETED: "bg-green-100 text-green-900",
  CANCELLATION_REQUESTED: "bg-red-100 text-red-900",
  REFUND_PENDING: "bg-red-100 text-red-900",
};

export function BookingStatusPill({ status, holdExpiresAt, now }: { status: string; holdExpiresAt: string | null; now: Date }) {
  const shown = displayBookingStatus(status, holdExpiresAt, now);
  return (
    <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold ${styles[shown] ?? "bg-slate-200 text-slate-700"}`}>
      {bookingStatusLabels[shown] ?? shown}
    </span>
  );
}

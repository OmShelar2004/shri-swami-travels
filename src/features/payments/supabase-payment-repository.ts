import type { SupabaseClient } from "@supabase/supabase-js";
import { expireStaleBookings } from "@/features/bookings/expire-stale-bookings";
import type { BookingStatus } from "@/features/bookings/booking-status";
import type { PaymentPlan } from "@/features/bookings/pricing";
import { PaymentError } from "./payment-errors";
import type { PaymentKind, PaymentRepository, RecordPaymentResult, StoredPayment } from "./payment-service";

const UNIQUE_VIOLATION = "23505";

type PaymentRow = { booking_id: string; payment_kind: PaymentKind; provider_order_id: string; amount_paise: number; status: string };

function toStoredPayment(row: PaymentRow): StoredPayment {
  return {
    bookingId: row.booking_id,
    kind: row.payment_kind,
    orderId: row.provider_order_id,
    amountPaise: Number(row.amount_paise),
    status: row.status,
  };
}

/**
 * Server-only. Never import into client components.
 *
 * @param admin    Service-role client: payments, webhook events and record_razorpay_payment.
 * @param customer Session client: bookings are read through Row Level Security *and* an
 *                 explicit customer_id filter, so a customer can only pay for their own booking.
 */
export function createSupabasePaymentRepository(clients: { admin: SupabaseClient; customer: SupabaseClient }): PaymentRepository {
  const { admin, customer } = clients;

  return {
    async expireStaleBookings() {
      await expireStaleBookings(admin);
    },

    async findBookingForPayment(customerId, reference) {
      const { data, error } = await customer
        .from("bookings")
        .select("id, booking_code, status, payment_plan, amount_paid_paise, initial_amount_due_paise, balance_amount_due_paise, hold_expires_at, package_snapshot, full_name, email, mobile_number")
        .eq("customer_id", customerId)
        .eq("booking_code", reference)
        .maybeSingle();
      if (error) throw new PaymentError("PAYMENTS_UNAVAILABLE");
      if (!data) return null;
      return {
        id: data.id,
        reference: data.booking_code,
        status: data.status as BookingStatus,
        paymentPlan: data.payment_plan as PaymentPlan,
        amountPaidPaise: Number(data.amount_paid_paise),
        initialAmountDuePaise: Number(data.initial_amount_due_paise),
        balanceAmountDuePaise: Number(data.balance_amount_due_paise),
        holdExpiresAt: data.hold_expires_at ? new Date(data.hold_expires_at) : null,
        packageTitle: (data.package_snapshot as { title?: string } | null)?.title ?? null,
        contact: { fullName: data.full_name, email: data.email, mobileNumber: data.mobile_number },
      };
    },

    async findOpenPayment(bookingId, kind) {
      const { data, error } = await admin
        .from("payments")
        .select("booking_id, payment_kind, provider_order_id, amount_paise, status")
        .eq("booking_id", bookingId)
        .eq("payment_kind", kind)
        .in("status", ["CREATED", "PENDING"])
        .maybeSingle();
      if (error) throw new PaymentError("PAYMENTS_UNAVAILABLE");
      return data ? toStoredPayment(data as PaymentRow) : null;
    },

    async insertPayment({ bookingId, kind, orderId, amountPaise }) {
      const { error } = await admin.from("payments").insert({
        booking_id: bookingId,
        provider: "RAZORPAY",
        provider_order_id: orderId,
        amount_paise: amountPaise,
        currency: "INR",
        status: "CREATED",
        payment_kind: kind,
      });
      if (error?.code === UNIQUE_VIOLATION) return false;
      if (error) throw new PaymentError("PAYMENTS_UNAVAILABLE");
      return true;
    },

    async findPaymentByOrderId(orderId) {
      const { data, error } = await admin
        .from("payments")
        .select("booking_id, payment_kind, provider_order_id, amount_paise, status")
        .eq("provider_order_id", orderId)
        .maybeSingle();
      if (error) throw new PaymentError("PAYMENTS_UNAVAILABLE");
      return data ? toStoredPayment(data as PaymentRow) : null;
    },

    async recordPayment(input) {
      const { data, error } = await admin.rpc("record_razorpay_payment", {
        p_provider_order_id: input.orderId,
        p_provider_payment_id: input.paymentId,
        p_amount_paise: input.amountPaise,
        p_currency: input.currency,
        p_payload: input.payload,
        p_source: input.source,
      });
      if (error) throw new PaymentError("PAYMENTS_UNAVAILABLE");
      const row = (Array.isArray(data) ? data[0] : data) as
        | { result_code: RecordPaymentResult["code"]; result_booking_code: string | null; result_status: BookingStatus | null }
        | undefined;
      if (!row) throw new PaymentError("PAYMENTS_UNAVAILABLE");
      return { code: row.result_code, bookingReference: row.result_booking_code, status: row.result_status };
    },

    async saveWebhookEvent({ eventId, eventType, payload }) {
      const { error } = await admin
        .from("payment_webhook_events")
        .insert({ provider: "RAZORPAY", provider_event_id: eventId, event_type: eventType, payload });
      if (!error) return false;
      if (error.code !== UNIQUE_VIOLATION) throw new PaymentError("PAYMENTS_UNAVAILABLE");
      const { data, error: readError } = await admin
        .from("payment_webhook_events")
        .select("processed_at")
        .eq("provider_event_id", eventId)
        .maybeSingle();
      if (readError) throw new PaymentError("PAYMENTS_UNAVAILABLE");
      return Boolean(data?.processed_at);
    },

    async markWebhookEvent(eventId, result) {
      const { error } = await admin
        .from("payment_webhook_events")
        .update({ processed_at: result.processed ? new Date().toISOString() : null, processing_error: result.error })
        .eq("provider_event_id", eventId);
      if (error) throw new PaymentError("PAYMENTS_UNAVAILABLE");
    },
  };
}

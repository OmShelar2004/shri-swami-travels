import type { SupabaseClient } from "@supabase/supabase-js";
import { getSiteContent } from "@/i18n/server";
import { isLanguage, type Language } from "@/i18n/language";
import type { BookingEmailKind } from "./booking-email";
import type { BookingEmailRepository } from "./booking-email-service";

function databaseError(code: string) {
  return Object.assign(new Error("booking email database request failed"), { code });
}

/** The tour's name on the website in this language, or the name saved with the booking. */
async function tourName(snapshot: { title?: string; slug?: string } | null, language: Language) {
  const { packages, packageName } = await getSiteContent(language);
  const tour = packages.find((item) => item.slug === snapshot?.slug);
  return tour?.name ?? (snapshot?.title ? packageName(snapshot.title) : null);
}

/** Server-only. Needs the service-role client: Razorpay's webhook has no signed-in customer. */
export function createSupabaseBookingEmailRepository(admin: SupabaseClient): BookingEmailRepository {
  return {
    async claimEmail(reference) {
      const { data, error } = await admin.rpc("claim_booking_email", { p_booking_code: reference });
      if (error) throw databaseError(error.code || "CLAIM_FAILED");
      const row = (Array.isArray(data) ? data[0] : data) as
        | { email_id: string; email_kind: BookingEmailKind; email_attempt: number }
        | undefined;
      return row ? { id: row.email_id, kind: row.email_kind, attempt: row.email_attempt } : null;
    },

    async findBookingForEmail(reference) {
      const { data, error } = await admin
        .from("bookings")
        .select("booking_code, language, full_name, email, package_snapshot, departure_snapshot, pickup_location, amount_paid_paise, outstanding_amount_paise, balance_due_at, booking_travellers(full_name)")
        .eq("booking_code", reference)
        .maybeSingle();
      if (error) throw databaseError(error.code || "READ_FAILED");
      if (!data) return null;
      const language = isLanguage(data.language) ? data.language : "en";
      return {
        reference: data.booking_code,
        language,
        contactName: data.full_name,
        email: data.email,
        tourName: await tourName(data.package_snapshot as { title?: string; slug?: string } | null, language),
        departureAt: (data.departure_snapshot as { departureAt?: string } | null)?.departureAt ?? null,
        pickupLocation: data.pickup_location,
        travellerNames: (data.booking_travellers as { full_name: string }[]).map((traveller) => traveller.full_name),
        amountPaidPaise: Number(data.amount_paid_paise),
        outstandingAmountPaise: Number(data.outstanding_amount_paise),
        balanceDueAt: data.balance_due_at,
      };
    },

    async finishEmail(claimed, failure) {
      const { error } = await admin
        .from("booking_emails")
        .update({ status: failure ? "FAILED" : "SENT", sent_at: failure ? null : new Date().toISOString(), last_error: failure })
        .eq("id", claimed.id)
        // Only the attempt that claimed the email may record its result.
        .eq("attempts", claimed.attempt);
      if (error) throw databaseError(error.code || "UPDATE_FAILED");
    },
  };
}

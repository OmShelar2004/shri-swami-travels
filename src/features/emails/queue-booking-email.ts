import { after } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Language } from "@/i18n/language";
import { sendBookingEmail } from "./booking-email-service";
import { getEmailConfig } from "./email-config";
import { createSmtpSender } from "./smtp-sender";
import { createSupabaseBookingEmailRepository } from "./supabase-booking-email-repository";

/** Sends the booking's confirmation after the response, so paying never waits for email. */
export function queueBookingEmail(admin: SupabaseClient, reference: string) {
  const config = getEmailConfig();
  if (!config) {
    console.warn("Booking email not sent: email settings are missing.");
    return;
  }
  after(async () => {
    await sendBookingEmail({ repository: createSupabaseBookingEmailRepository(admin), send: createSmtpSender(config), reference });
  });
}

/** Remembers the language the customer is paying in, for emails sent when they are not here. */
export function rememberBookingLanguage(admin: SupabaseClient, reference: string, language: Language) {
  after(async () => {
    const { error } = await admin.from("bookings").update({ language }).eq("booking_code", reference);
    if (error) console.warn("Could not save the booking language; its emails will be in English.");
  });
}

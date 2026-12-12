import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { enquiryRequestSchema } from "@/features/enquiries/enquiry-schema";
import { siteConfig } from "@/config/site";
import { takeRateLimitToken } from "@/lib/rate-limit";

const serviceLabels = {
  tour: "Tour Package",
  vehicle: "Vehicle Rental",
  general: "General Trip",
} as const;

function json(body: object, status: number, headers?: HeadersInit) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store", ...headers },
  });
}

function hasAllowedOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;

  const requestOrigin = new URL(request.url).origin;
  return origin === requestOrigin || origin === siteConfig.siteUrl;
}

export async function POST(request: Request) {
  if (!hasAllowedOrigin(request)) {
    return json({ error: "This request was rejected." }, 403);
  }

  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return json({ error: "Please submit the enquiry form again." }, 415);
  }

  const rateLimit = await takeRateLimitToken("enquiry", request);
  if (!rateLimit.allowed) {
    return json(
      { error: "Too many enquiries were sent. Please wait a few minutes or contact us on WhatsApp." },
      429,
      { "Retry-After": String(rateLimit.retryAfterSeconds) },
    );
  }

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 12_000) {
    return json({ error: "Your enquiry is too large. Please shorten the details and try again." }, 413);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Please submit the enquiry form again." }, 400);
  }

  const parsed = enquiryRequestSchema.safeParse(body);
  if (!parsed.success) {
    return json({ error: "Please check your name and mobile number, then try again." }, 400);
  }

  const enquiry = parsed.data;
  // Quietly accept automated form submissions caught by the honeypot without storing them.
  if (enquiry.website) {
    return json({ ok: true }, 201);
  }

  const message = [
    `Service: ${serviceLabels[enquiry.serviceType]}`,
    enquiry.selection && `Preferred option: ${enquiry.selection}`,
    enquiry.travelDate && `Approximate travel date: ${enquiry.travelDate}`,
    enquiry.travellers && `Travellers / seats: ${enquiry.travellers}`,
    enquiry.notes && `Details: ${enquiry.notes}`,
  ].filter(Boolean).join("\n");

  try {
    const { error } = await createSupabaseAdminClient()
      .from("customer_enquiries")
      .insert({
        full_name: enquiry.fullName,
        mobile_number: enquiry.phone,
        message,
      });

    if (error) {
      return json({ error: "We could not save your enquiry. Please call or message us on WhatsApp instead." }, 503);
    }
  } catch {
    return json({ error: "Enquiries are temporarily unavailable. Please call or message us on WhatsApp instead." }, 503);
  }

  return json({ ok: true }, 201);
}

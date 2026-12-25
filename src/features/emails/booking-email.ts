import { siteConfig } from "@/config/site";
import { formatInr, formatIstDate } from "@/features/bookings/format";
import type { Language } from "@/i18n/language";
import { bookingEmailMessages } from "@/i18n/messages/booking-email";

export type BookingEmailKind = "ADVANCE_RECEIVED" | "CONFIRMED";

export type BookingForEmail = {
  reference: string;
  language: Language;
  contactName: string;
  email: string;
  /** Tour name in the customer's language. */
  tourName: string | null;
  departureAt: string | null;
  pickupLocation: string | null;
  travellerNames: string[];
  amountPaidPaise: number;
  outstandingAmountPaise: number;
  balanceDueAt: string | null;
};

function escapeHtml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** Builds the email in the customer's language, as HTML and as plain text. */
export function renderBookingEmail(kind: BookingEmailKind, booking: BookingForEmail) {
  const m = bookingEmailMessages[booking.language];
  const words = kind === "CONFIRMED" ? m.confirmed : m.advance;
  const balanceDue = kind === "ADVANCE_RECEIVED" && booking.outstandingAmountPaise > 0;
  const ticketUrl = `${siteConfig.siteUrl}/account/bookings/${booking.reference}`;

  const rows: [string, string][] = [
    [m.reference, booking.reference],
    [m.tour, booking.tourName ?? m.tourFallback],
    [m.departureDate, formatIstDate(booking.departureAt, booking.language)],
    [m.travellers, booking.travellerNames.join(", ")],
    ...(booking.pickupLocation ? [[m.pickup, booking.pickupLocation] as [string, string]] : []),
    [m.amountPaid, formatInr(booking.amountPaidPaise)],
    ...(balanceDue ? [[m.balanceDue, formatInr(booking.outstandingAmountPaise)] as [string, string]] : []),
    ...(balanceDue && booking.balanceDueAt ? [[m.payBy, formatIstDate(booking.balanceDueAt, booking.language)] as [string, string]] : []),
  ];
  const greeting = m.greeting(booking.contactName);
  const button = balanceDue ? m.viewAndPay : m.viewTicket;
  const help = m.help(siteConfig.primaryContactNumber);
  const subject = words.subject(booking.reference);

  const text = [
    greeting,
    words.intro,
    rows.map(([label, value]) => `${label}: ${value}`).join("\n"),
    `${button}: ${ticketUrl}`,
    m.nextStep,
    help,
    siteConfig.name,
  ].join("\n\n");

  // Email apps ignore stylesheets, so the layout uses tables and inline styles.
  const cell = "padding:10px 0;border-bottom:1px solid #e2e8f0;font-size:14px;line-height:1.5;vertical-align:top";
  const html = `<!doctype html>
<html lang="${booking.language}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:Arial,'Noto Sans Devanagari',sans-serif;color:#0f172a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px;overflow:hidden">
<tr><td style="background:#172554;padding:18px 24px;color:#ffffff;font-size:18px;font-weight:bold">${escapeHtml(siteConfig.name)}</td></tr>
<tr><td style="padding:24px">
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.35;color:#172554">${escapeHtml(words.title)}</h1>
<p style="margin:0 0 8px;font-size:15px;line-height:1.6">${escapeHtml(greeting)}</p>
<p style="margin:0 0 16px;font-size:15px;line-height:1.6">${escapeHtml(words.intro)}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
${rows.map(([label, value]) => `<tr><td width="40%" style="${cell};color:#475569;padding-right:12px">${escapeHtml(label)}</td><td style="${cell};font-weight:bold;word-break:break-word">${escapeHtml(value)}</td></tr>`).join("\n")}
</table>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0"><tr><td style="background:#fbbf24;border-radius:8px"><a href="${escapeHtml(ticketUrl)}" style="display:inline-block;padding:13px 22px;font-size:15px;font-weight:bold;color:#172554;text-decoration:none">${escapeHtml(button)}</a></td></tr></table>
<p style="margin:0 0 8px;font-size:14px;line-height:1.6">${escapeHtml(m.nextStep)}</p>
<p style="margin:0;font-size:14px;line-height:1.6">${escapeHtml(help)}</p>
</td></tr></table>
</td></tr></table>
</body>
</html>`;

  return { subject, text, html };
}

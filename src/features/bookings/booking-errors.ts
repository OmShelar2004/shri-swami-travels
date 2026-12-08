const bookingErrors = {
  UNAUTHENTICATED: { status: 401, message: "Please sign in to continue." },
  INVALID_REQUEST: { status: 400, message: "Please check the booking details and try again." },
  DEPARTURE_NOT_FOUND: { status: 404, message: "This departure could not be found." },
  DEPARTURE_NOT_BOOKABLE: { status: 409, message: "This departure is not open for booking." },
  BOOKING_CLOSED: { status: 409, message: "Bookings for this departure have closed." },
  PRICING_UNAVAILABLE: { status: 409, message: "Pricing for this selection is not available yet. Please contact us." },
  ADVANCE_NOT_AVAILABLE: {
    status: 422,
    message: "This departure is too close for an advance payment, so full payment is required.",
  },
  PAYMENT_PLAN_NOT_AVAILABLE: { status: 422, message: "This payment option is not available for this departure." },
  POLICY_UNAVAILABLE: {
    status: 409,
    message: "Online booking for this date is not open yet because our booking terms are being finalised. Please send an enquiry or call us.",
  },
  POLICY_NOT_ACCEPTED: { status: 422, message: "Please read and accept the booking terms to continue." },
  POLICY_CHANGED: { status: 409, message: "Our booking terms were just updated. Please review and accept the new terms." },
  CANCELLATION_NOT_AVAILABLE: {
    status: 409,
    message: "This booking cannot be cancelled online. Please call or message us on WhatsApp.",
  },
  CANCELLATION_ALREADY_REQUESTED: { status: 409, message: "A cancellation request for this booking is already being handled." },
  INVALID_TRAVEL_DATE: { status: 422, message: "Please choose a travel date further ahead. Bookings need a few days' notice." },
  TOO_MANY_TRAVELLERS: { status: 422, message: "That is more travellers than we can book online for this tour. Please call us for large groups." },
  INVALID_PAYMENT_AMOUNT: { status: 422, message: "Please enter an amount between the advance and the full price." },
  INSUFFICIENT_SEATS: { status: 409, message: "Not enough seats are available for this departure." },
  QUOTE_STALE: { status: 409, message: "The price or departure details have just changed. Please review and try again." },
  IDEMPOTENCY_CONFLICT: { status: 409, message: "This booking request was already used. Please start a new booking." },
  SEAT_HOLD_EXPIRED: { status: 409, message: "Your seat hold has expired. Please start a new booking." },
  TOO_MANY_PENDING_BOOKINGS: {
    status: 429,
    message: "You already have 3 unpaid bookings. Please pay for or wait for one to expire before booking again.",
  },
  BOOKING_RATE_LIMITED: { status: 429, message: "Too many booking attempts. Please wait a few minutes and try again." },
  BOOKING_NOT_FOUND: { status: 404, message: "Booking not found." },
  ONLINE_BOOKING_DISABLED: {
    status: 503,
    message: "Online booking is not open yet. Please send an enquiry or call us to book.",
  },
  UNAVAILABLE: { status: 503, message: "Bookings are temporarily unavailable. Please call or message us on WhatsApp." },
} as const;

export type BookingErrorCode = keyof typeof bookingErrors;

export class BookingError extends Error {
  readonly code: BookingErrorCode;
  readonly status: number;

  constructor(code: BookingErrorCode) {
    super(bookingErrors[code].message);
    this.name = "BookingError";
    this.code = code;
    this.status = bookingErrors[code].status;
  }
}

/** Maps exceptions raised by the database booking/inventory functions to safe API errors. */
export function bookingErrorFromDatabaseMessage(message: string | undefined): BookingError {
  const text = message ?? "";
  const match = /SST_([A-Z_]+)/.exec(text);
  if (match && match[1] in bookingErrors) return new BookingError(match[1] as BookingErrorCode);
  if (text.includes("insufficient seats")) return new BookingError("INSUFFICIENT_SEATS");
  if (text.includes("departure is not bookable")) return new BookingError("DEPARTURE_NOT_BOOKABLE");
  if (text.includes("booking cutoff has passed")) return new BookingError("BOOKING_CLOSED");
  return new BookingError("UNAVAILABLE");
}

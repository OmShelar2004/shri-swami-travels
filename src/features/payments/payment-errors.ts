const paymentErrors = {
  UNAUTHENTICATED: { status: 401, message: "Please sign in to continue." },
  INVALID_REQUEST: { status: 400, message: "Please check the payment details and try again." },
  BOOKING_NOT_FOUND: { status: 404, message: "Booking not found." },
  PAYMENT_NOT_DUE: { status: 409, message: "There is no payment due for this booking right now." },
  SEAT_HOLD_EXPIRED: { status: 409, message: "Your seat hold has expired. Please start a new booking." },
  PAYMENT_NOT_VERIFIED: {
    status: 400,
    message: "We could not verify this payment. If money was taken, it will be confirmed automatically or refunded. Please contact us.",
  },
  PAYMENT_NOT_COMPLETED: { status: 409, message: "The payment was not completed. Please try again." },
  PAYMENT_NEEDS_REVIEW: {
    status: 202,
    message: "We received your payment. Our team will confirm your seats and contact you shortly.",
  },
  PAYMENTS_UNAVAILABLE: { status: 503, message: "Online payment is temporarily unavailable. Please call or message us on WhatsApp." },
} as const;

export type PaymentErrorCode = keyof typeof paymentErrors;
export const PAYMENT_ERROR_CODES = Object.keys(paymentErrors) as PaymentErrorCode[];

export class PaymentError extends Error {
  readonly code: PaymentErrorCode;
  readonly status: number;

  constructor(code: PaymentErrorCode) {
    super(paymentErrors[code].message);
    this.name = "PaymentError";
    this.code = code;
    this.status = paymentErrors[code].status;
  }
}

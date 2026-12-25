import type { BookingEmailKind, BookingForEmail } from "./booking-email";
import { renderBookingEmail } from "./booking-email";
import type { SendEmail } from "./smtp-sender";

export type ClaimedEmail = { id: string; kind: BookingEmailKind; attempt: number };

export interface BookingEmailRepository {
  /** Reserves the email this booking is due, or null if none is due or it was already sent. */
  claimEmail(reference: string): Promise<ClaimedEmail | null>;
  findBookingForEmail(reference: string): Promise<BookingForEmail | null>;
  finishEmail(claimed: ClaimedEmail, error: string | null): Promise<void>;
}

const RETRY_DELAY_MS = 2_000;

/** A short code for logs and the database. Never the full message, which can contain the address. */
function errorCode(error: unknown) {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" ? code.slice(0, 100) : "SEND_FAILED";
}

/**
 * Sends the confirmation a booking is due, at most once. Never throws: the payment is already
 * recorded, so an email problem must not make it look failed.
 */
export async function sendBookingEmail(input: {
  repository: BookingEmailRepository;
  send: SendEmail;
  reference: string;
  retryDelayMs?: number;
}): Promise<"SENT" | "NOT_DUE" | "FAILED"> {
  const { repository, send, reference } = input;
  try {
    const claimed = await repository.claimEmail(reference);
    if (!claimed) return "NOT_DUE";

    let failure: string | null = null;
    try {
      const booking = await repository.findBookingForEmail(reference);
      if (!booking) throw Object.assign(new Error("booking not found"), { code: "BOOKING_NOT_FOUND" });
      const message = { to: booking.email, ...renderBookingEmail(claimed.kind, booking) };
      try {
        await send(message);
      } catch {
        // Most failures are a brief connection problem, so try once more.
        await new Promise((resolve) => setTimeout(resolve, input.retryDelayMs ?? RETRY_DELAY_MS));
        await send(message);
      }
    } catch (error) {
      failure = errorCode(error);
      console.error(`Booking email for ${reference} failed: ${failure}`);
    }
    await repository.finishEmail(claimed, failure);
    return failure ? "FAILED" : "SENT";
  } catch (error) {
    console.error(`Booking email for ${reference} failed: ${errorCode(error)}`);
    return "FAILED";
  }
}

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderBookingEmail, type BookingForEmail } from "@/features/emails/booking-email";
import { sendBookingEmail, type BookingEmailRepository, type ClaimedEmail } from "@/features/emails/booking-email-service";
import { getEmailConfig } from "@/features/emails/email-config";
import type { EmailMessage } from "@/features/emails/smtp-sender";
import { LANGUAGES } from "@/i18n/language";

const REFERENCE = "SST-ABCD1234";

function booking(overrides: Partial<BookingForEmail> = {}): BookingForEmail {
  return {
    reference: REFERENCE,
    language: "en",
    contactName: "Asha Patil",
    email: "asha@example.com",
    tourName: "Mahabaleshwar",
    departureAt: "2027-01-20T01:30:00.000Z",
    pickupLocation: "Dadar",
    travellerNames: ["Asha Patil", "Ravi Patil"],
    amountPaidPaise: 150_000,
    outstandingAmountPaise: 350_000,
    balanceDueAt: "2027-01-13T01:30:00.000Z",
    ...overrides,
  };
}

describe("booking email content", () => {
  it("shows the balance and its due date after an advance", () => {
    const email = renderBookingEmail("ADVANCE_RECEIVED", booking());
    expect(email.subject).toBe("Advance received, seats secured: SST-ABCD1234");
    for (const part of ["Mahabaleshwar", "20 Jan 2027", "Asha Patil, Ravi Patil", "Dadar", "₹1,500", "₹3,500", "13 Jan 2027", `/account/bookings/${REFERENCE}`]) {
      expect(email.text).toContain(part);
      expect(email.html).toContain(part);
    }
    expect(email.text).not.toContain("full payment");
  });

  it("asks for no money once the booking is fully paid", () => {
    const email = renderBookingEmail("CONFIRMED", booking({ amountPaidPaise: 500_000, outstandingAmountPaise: 0 }));
    expect(email.subject).toBe("Booking confirmed: SST-ABCD1234");
    expect(email.text).toContain("₹5,000");
    expect(email.text).not.toContain("Balance due");
    expect(email.text).not.toContain("pay balance");
  });

  it("is written in the customer's language", () => {
    const subjects = LANGUAGES.map((language) => renderBookingEmail("CONFIRMED", booking({ language })).subject);
    expect(new Set(subjects).size).toBe(3);
    expect(renderBookingEmail("CONFIRMED", booking({ language: "mr" })).html).toContain('<html lang="mr">');
  });

  it("never lets text typed by a customer become HTML", () => {
    const attack = '<img src=x onerror="alert(1)">';
    const { html } = renderBookingEmail("CONFIRMED", booking({ contactName: attack, pickupLocation: attack, travellerNames: [attack] }));
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
  });
});

describe("email settings", () => {
  const env = { SMTP_HOST: "smtp.example.com", SMTP_USER: "u", SMTP_PASSWORD: "p", EMAIL_FROM: "Shri Swami Travels <bookings@example.com>" };

  it("sends nothing until every required setting is present", () => {
    expect(getEmailConfig({})).toBeNull();
    for (const key of Object.keys(env)) expect(getEmailConfig({ ...env, [key]: " " })).toBeNull();
    expect(getEmailConfig({ ...env, SMTP_PORT: "abc" })).toBeNull();
    expect(getEmailConfig(env)).toMatchObject({ host: "smtp.example.com", port: 587, replyTo: null });
    expect(getEmailConfig({ ...env, SMTP_PORT: "465" })?.port).toBe(465);
  });
});

describe("sendBookingEmail", () => {
  const claimed: ClaimedEmail = { id: "email-1", kind: "CONFIRMED", attempt: 1 };
  let finished: (string | null)[];
  let sent: EmailMessage[];
  let repository: BookingEmailRepository;
  const send = async (message: EmailMessage) => void sent.push(message);

  beforeEach(() => {
    finished = [];
    sent = [];
    vi.spyOn(console, "error").mockImplementation(() => {});
    repository = {
      claimEmail: async () => claimed,
      findBookingForEmail: async () => booking(),
      finishEmail: async (_claimed, error) => void finished.push(error),
    };
  });
  afterEach(() => vi.restoreAllMocks());

  it("sends the claimed email to the booking's address and records it", async () => {
    expect(await sendBookingEmail({ repository, send, reference: REFERENCE })).toBe("SENT");
    expect(sent).toEqual([expect.objectContaining({ to: "asha@example.com", subject: "Booking confirmed: SST-ABCD1234" })]);
    expect(finished).toEqual([null]);
  });

  it("sends nothing when no email is due or it was already sent", async () => {
    repository.claimEmail = async () => null;
    expect(await sendBookingEmail({ repository, send, reference: REFERENCE })).toBe("NOT_DUE");
    expect(sent).toHaveLength(0);
  });

  it("tries again after a brief failure", async () => {
    let calls = 0;
    const flaky = async (message: EmailMessage) => {
      if (++calls === 1) throw new Error("connection reset");
      sent.push(message);
    };
    expect(await sendBookingEmail({ repository, send: flaky, reference: REFERENCE, retryDelayMs: 0 })).toBe("SENT");
    expect(finished).toEqual([null]);
  });

  it("records a lasting failure by its code only, and never throws", async () => {
    const broken = async () => { throw Object.assign(new Error("rejected asha@example.com"), { code: "EAUTH" }); };
    expect(await sendBookingEmail({ repository, send: broken, reference: REFERENCE, retryDelayMs: 0 })).toBe("FAILED");
    expect(finished).toEqual(["EAUTH"]);
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("asha@example.com");

    repository.claimEmail = async () => { throw new Error("database down"); };
    expect(await sendBookingEmail({ repository, send, reference: REFERENCE })).toBe("FAILED");
  });
});

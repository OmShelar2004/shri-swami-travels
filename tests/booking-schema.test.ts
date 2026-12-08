import { describe, expect, it } from "vitest";
import { bookingRequestSchema } from "@/features/bookings/booking-schema";

const validRequest = {
  departureId: "9da48dde-6ae5-4b1d-9e18-84ab561a1d07",
  paymentPlan: "FULL",
  fullName: "Asha Patil",
  email: "asha@example.com",
  mobileNumber: "+91 9323923183",
  adults: 2,
  travellers: [
    { type: "ADULT", fullName: "Asha Patil" },
    { type: "ADULT", fullName: "Ravi Patil" },
  ],
  idempotencyKey: "00000000-0000-4000-8000-000000000001",
  policyVersionId: "cccccccc-0000-4000-8000-000000000001",
  policyAccepted: true,
};

describe("bookingRequestSchema", () => {
  it("accepts a valid booking request and defaults children to zero", () => {
    expect(bookingRequestSchema.parse(validRequest).children).toBe(0);
  });

  it("rejects a request with no adult travellers", () => {
    expect(() => bookingRequestSchema.parse({ ...validRequest, adults: 0 })).toThrow();
  });

  it("rejects traveller details that do not match the seat counts", () => {
    expect(() => bookingRequestSchema.parse({ ...validRequest, adults: 3 })).toThrow();
    expect(() => bookingRequestSchema.parse({ ...validRequest, children: 1 })).toThrow();
  });

  it("requires the policy version shown at checkout and the acceptance flag", () => {
    expect(() => bookingRequestSchema.parse({ ...validRequest, policyVersionId: undefined })).toThrow();
    expect(() => bookingRequestSchema.parse({ ...validRequest, policyVersionId: "v1" })).toThrow();
    expect(() => bookingRequestSchema.parse({ ...validRequest, policyAccepted: "yes" })).toThrow();
  });

  it("rejects an unknown payment plan", () => {
    expect(() => bookingRequestSchema.parse({ ...validRequest, paymentPlan: "PAY_LATER" })).toThrow();
  });

  it("ignores browser-supplied prices, amounts, customer ids and statuses", () => {
    const parsed = bookingRequestSchema.parse({
      ...validRequest,
      totalAmountPaise: 1,
      price: 1,
      customerId: "4f1c1f0e-0000-4000-8000-000000000000",
      status: "CONFIRMED",
    });
    expect(parsed).not.toHaveProperty("totalAmountPaise");
    expect(parsed).not.toHaveProperty("price");
    expect(parsed).not.toHaveProperty("customerId");
    expect(parsed).not.toHaveProperty("status");
  });
});

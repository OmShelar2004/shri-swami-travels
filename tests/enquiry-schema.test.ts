import { describe, expect, it } from "vitest";
import { enquiryRequestSchema } from "@/features/enquiries/enquiry-schema";

const validEnquiry = {
  fullName: "Asha Patil",
  phone: "+91 9323923183",
  serviceType: "tour",
  selection: "Mahabaleshwar",
};

describe("enquiryRequestSchema", () => {
  it("accepts a valid enquiry and defaults optional fields", () => {
    const enquiry = enquiryRequestSchema.parse(validEnquiry);
    expect(enquiry.website).toBe("");
    expect(enquiry.notes).toBe("");
  });

  it("rejects an invalid mobile number", () => {
    expect(() => enquiryRequestSchema.parse({ ...validEnquiry, phone: "123" })).toThrow();
  });

  it("rejects a populated spam honeypot", () => {
    expect(() => enquiryRequestSchema.parse({ ...validEnquiry, website: "https://spam.example" })).toThrow();
  });
});

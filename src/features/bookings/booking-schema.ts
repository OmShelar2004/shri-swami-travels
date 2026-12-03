import { z } from "zod";

export const MAX_ADULTS_PER_BOOKING = 20;
export const MAX_CHILDREN_PER_BOOKING = 20;

const personName = z.string().trim().min(2).max(160);

export const travellerSchema = z.object({
  type: z.enum(["ADULT", "CHILD"]),
  fullName: personName,
  age: z.number().int().min(0).max(120).optional(),
});

/**
 * Browser-submitted booking request. Unknown keys (for example a price, amount,
 * customer id or status) are stripped and therefore ignored: the server derives
 * all of those from the session and trusted database records.
 */
export const bookingRequestSchema = z
  .object({
    departureId: z.uuid(),
    paymentPlan: z.enum(["FULL", "ADVANCE"]),
    fullName: personName,
    email: z.string().trim().max(320).pipe(z.email()),
    mobileNumber: z.string().trim().regex(/^[0-9+ -]{7,24}$/),
    adults: z.number().int().min(1).max(MAX_ADULTS_PER_BOOKING),
    children: z.number().int().min(0).max(MAX_CHILDREN_PER_BOOKING).default(0),
    travellers: z.array(travellerSchema).min(1).max(MAX_ADULTS_PER_BOOKING + MAX_CHILDREN_PER_BOOKING),
    pickupLocation: z.string().trim().max(300).optional(),
    specialRequirements: z.string().trim().max(4000).optional(),
    idempotencyKey: z.uuid(),
    /** The published policy version shown at checkout; must still be in force when booking. */
    policyVersionId: z.uuid(),
    /** The "I accept the booking terms" checkbox. Anything but true is refused. */
    policyAccepted: z.boolean(),
  })
  .superRefine((request, context) => {
    const adults = request.travellers.filter((traveller) => traveller.type === "ADULT").length;
    const children = request.travellers.length - adults;
    if (adults !== request.adults || children !== request.children) {
      context.addIssue({
        code: "custom",
        path: ["travellers"],
        message: "Traveller details must match the number of adults and children.",
      });
    }
  });

export type BookingRequest = z.infer<typeof bookingRequestSchema>;
export type TravellerDetails = z.infer<typeof travellerSchema>;

import { z } from "zod";

export const enquiryRequestSchema = z.object({
  fullName: z.string().trim().min(2).max(160),
  phone: z.string().trim().regex(/^[0-9+ -]{7,24}$/),
  serviceType: z.enum(["tour", "vehicle", "general"]),
  selection: z.string().trim().max(160).optional().default(""),
  travelDate: z.string().trim().max(120).optional().default(""),
  travellers: z.string().trim().max(120).optional().default(""),
  notes: z.string().trim().max(4000).optional().default(""),
  website: z.string().max(0).optional().default(""),
});

export type EnquiryRequest = z.infer<typeof enquiryRequestSchema>;

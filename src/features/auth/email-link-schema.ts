import { z } from "zod";

export const emailLinkRequestSchema = z.object({
  email: z.string().trim().toLowerCase().max(320).pipe(z.email()),
  next: z.string().max(300).optional(),
});

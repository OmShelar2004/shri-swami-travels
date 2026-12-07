import { z } from "zod";

/** Supabase hashes passwords with bcrypt, which ignores anything past 72 bytes. */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 72;

const email = z.string().trim().toLowerCase().max(320).pipe(z.email());
const password = z
  .string()
  .min(PASSWORD_MIN_LENGTH, "PASSWORD_TOO_SHORT")
  .refine((value) => new TextEncoder().encode(value).length <= PASSWORD_MAX_LENGTH, "PASSWORD_TOO_LONG");
const next = z.string().max(300).optional();

export const signInRequestSchema = z.object({ email, password: z.string().min(1).max(200), next });
export const signUpRequestSchema = z.object({ email, password, next });
export const emailOnlyRequestSchema = z.object({ email, next });
export const newPasswordRequestSchema = z.object({ password });

/** Picks the first validation problem as a stable code the page can translate. */
export function validationCode(error: z.ZodError): "PASSWORD_TOO_SHORT" | "PASSWORD_TOO_LONG" | "INVALID_REQUEST" {
  for (const issue of error.issues) {
    if (issue.path[0] === "password" && (issue.message === "PASSWORD_TOO_SHORT" || issue.message === "PASSWORD_TOO_LONG")) {
      return issue.message;
    }
  }
  return "INVALID_REQUEST";
}

/** Sign-in tokens carried by a password-reset link (read in the browser from the "#" part). */
export const recoverySessionRequestSchema = z.object({
  access_token: z.string().min(20).max(3_000).regex(/^[\w.-]+$/),
  refresh_token: z.string().min(1).max(500).regex(/^[\w.-]+$/),
});

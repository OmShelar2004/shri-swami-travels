export type EmailConfig = {
  host: string;
  port: number;
  user: string;
  password: string;
  /** Sender shown to customers, e.g. "Shri Swami Travels <bookings@example.com>". */
  from: string;
  /** Where customers' replies go, if not to the sender. */
  replyTo: string | null;
};

/**
 * Server-only. Reads the email account from the environment. Any provider that offers SMTP works
 * (Gmail, Zoho, Brevo, Resend, Amazon SES and others).
 *
 * Returns null until every required setting is present: the website then works as normal and
 * simply sends no emails.
 */
export function getEmailConfig(env: Record<string, string | undefined> = process.env): EmailConfig | null {
  const host = env.SMTP_HOST?.trim();
  const user = env.SMTP_USER?.trim();
  const password = env.SMTP_PASSWORD?.trim();
  const from = env.EMAIL_FROM?.trim();
  const port = Number(env.SMTP_PORT?.trim() || 587);
  if (!host || !user || !password || !from || !Number.isInteger(port) || port < 1 || port > 65_535) return null;
  return { host, port, user, password, from, replyTo: env.EMAIL_REPLY_TO?.trim() || null };
}

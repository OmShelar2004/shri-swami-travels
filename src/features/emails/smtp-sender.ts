import nodemailer from "nodemailer";
import type { EmailConfig } from "./email-config";

export type EmailMessage = { to: string; subject: string; html: string; text: string };
export type SendEmail = (message: EmailMessage) => Promise<void>;

/** Server-only. Sends email through the configured account, always over an encrypted connection. */
export function createSmtpSender(config: EmailConfig): SendEmail {
  const implicitTls = config.port === 465;
  const transport = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: implicitTls,
    requireTLS: !implicitTls,
    auth: { user: config.user, pass: config.password },
    connectionTimeout: 8_000,
    greetingTimeout: 8_000,
    socketTimeout: 12_000,
  });
  return async ({ to, subject, html, text }) => {
    await transport.sendMail({
      from: config.from,
      // An address object, so nothing in the customer's address can add more recipients.
      to: { name: "", address: to },
      replyTo: config.replyTo ?? undefined,
      subject,
      html,
      text,
    });
  };
}

// config/service.ts
//
// One email transport for the whole platform: Nodemailer over SMTP.
//
//   NODEMAILER_USER / NODEMAILER_PASS  the mailbox that sends (for Gmail: the address + a 16-character
//                                      App Password from https://myaccount.google.com/apppasswords)
//   SMTP_HOST / SMTP_PORT              optional, default smtp.gmail.com:465 (TLS)
//   EMAIL_FROM_NAME                    optional display name, default "Shri Vishwanath Ayurved"
//   EMAIL_TRANSPORT=log                never sends; logs recipient + subject only (dev/test)
//
// The body is never logged: it can contain one-time codes and password-reset links.

import nodemailer, { type Transporter } from "nodemailer";

export type MailMessage = { to: string; subject: string; html: string; text?: string };

const BRAND = process.env.EMAIL_FROM_NAME || "Shri Vishwanath Ayurved";

let transporter: Transporter | null = null;

function getTransporter(): Transporter {
  if (transporter) return transporter;
  const user = process.env.NODEMAILER_USER;
  const pass = process.env.NODEMAILER_PASS;
  if (!user || !pass) {
    throw new Error("Email is not configured: set NODEMAILER_USER and NODEMAILER_PASS in .env.local");
  }
  const port = Number(process.env.SMTP_PORT ?? 465);
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp.gmail.com",
    port,
    secure: port === 465,
    auth: { user, pass: pass.replace(/\s+/g, "") }, // Google shows App Passwords with spaces
    pool: true,
    maxConnections: 3,
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 30_000,
  });
  return transporter;
}

function fromAddress() {
  const address = process.env.EMAIL_FROM || process.env.NODEMAILER_USER || "no-reply@localhost";
  return `"${BRAND}" <${address}>`;
}

export async function sendMail(message: MailMessage): Promise<{ messageId: string }> {
  if (process.env.EMAIL_TRANSPORT === "log" || process.env.NODE_ENV === "test") {
    console.info(JSON.stringify({ level: "info", message: "email_suppressed", to: [message.to], subject: message.subject }));
    // Automated tests read sent emails (e.g. to follow a password-reset link).
    if (process.env.NODE_ENV === "test") {
      const box = ((globalThis as any).__emailOutbox ??= []);
      box.push({ to: [message.to], subject: message.subject, html: message.html });
    }
    return { messageId: "log-transport" };
  }

  const info = await getTransporter().sendMail({
    from: fromAddress(),
    to: message.to,
    subject: message.subject,
    html: message.html,
    text: message.text,
  });
  console.info(JSON.stringify({ level: "info", message: "email_sent", to: [message.to], subject: message.subject, messageId: info.messageId }));
  return { messageId: info.messageId };
}

/** Checks the SMTP login once at startup so a bad password shows up in the log immediately. */
export async function verifyMailTransport(): Promise<{ ok: boolean; detail: string }> {
  if (process.env.EMAIL_TRANSPORT === "log" || process.env.NODE_ENV === "test") return { ok: true, detail: "log transport" };
  try {
    await getTransporter().verify();
    return { ok: true, detail: `smtp ok (${process.env.SMTP_HOST || "smtp.gmail.com"})` };
  } catch (error: any) {
    return { ok: false, detail: String(error?.message ?? error) };
  }
}

export const brandName = BRAND;

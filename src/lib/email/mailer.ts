// Transactional email through our own mail server (SMTP, nodemailer).
// Templates render the HTML (lib/email/templates/); this only delivers.
//
// Env (see .env.local.example):
//   SMTP_HOST, SMTP_PORT (default 587), SMTP_SECURE ("true" = TLS from the
//   start, usually port 465; otherwise STARTTLS is required), SMTP_USER,
//   SMTP_PASSWORD (both optional — some relays don't authenticate),
//   SMTP_FROM_EMAIL (the sender address), SMTP_FROM_NAME (default "Our Venues").
import nodemailer, { type Transporter } from "nodemailer";

export interface EmailMessage {
  to: { email: string; name?: string };
  subject: string;
  html: string;
  text: string;
}

export function isEmailConfigured(): boolean {
  return !!process.env.SMTP_HOST && !!process.env.SMTP_FROM_EMAIL;
}

// One pooled connection per server process, created on first use (never at
// import time, so `next build` works without SMTP settings).
let transporter: Transporter | null = null;

function getTransporter(): Transporter {
  if (transporter) return transporter;
  const host = process.env.SMTP_HOST;
  if (!host) throw new Error("Email is not configured (SMTP_HOST)");
  const port = Number(process.env.SMTP_PORT) || 587;
  const secure = process.env.SMTP_SECURE === "true";
  const user = process.env.SMTP_USER;
  transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    requireTLS: !secure, // never send the code over an unencrypted connection
    auth: user ? { user, pass: process.env.SMTP_PASSWORD ?? "" } : undefined,
    pool: true,
    maxConnections: 2,
    connectionTimeout: 15_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  return transporter;
}

export async function sendEmail(message: EmailMessage): Promise<void> {
  const fromEmail = process.env.SMTP_FROM_EMAIL;
  if (!fromEmail) throw new Error("Email is not configured (SMTP_FROM_EMAIL)");
  await getTransporter().sendMail({
    from: { address: fromEmail, name: process.env.SMTP_FROM_NAME || "Our Venues" },
    to: message.to.name ? { address: message.to.email, name: message.to.name } : message.to.email,
    subject: message.subject,
    html: message.html,
    text: message.text,
  });
}

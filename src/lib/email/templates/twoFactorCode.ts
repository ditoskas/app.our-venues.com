import { getTranslations } from "next-intl/server";
import type { AppLocale } from "@/i18n/routing";
import type { EmailMessage } from "../mailer";
import { EMAIL_FONT, emailEsc, emailHeading, emailHighlight, emailLayout, emailParagraph } from "../layout";

// The guest sign-in code email — content only; the frame is the shared
// template (lib/email/layout.ts). Texts: messages/*.json → emails.twoFactor.

export interface TwoFactorCodeEmailInput {
  to: string;
  guestName: string;
  celebrationTitle: string;
  code: string;
  expiresInMinutes: number;
  locale: AppLocale;
}

export async function twoFactorCodeEmail(input: TwoFactorCodeEmailInput): Promise<EmailMessage> {
  const t = await getTranslations({ locale: input.locale, namespace: "emails.twoFactor" });
  const spacedCode = `${input.code.slice(0, 3)} ${input.code.slice(3)}`;
  const subject = t("subject", { code: input.code });
  const greeting = t("greeting", { name: input.guestName });
  const intro = t("intro", { celebration: input.celebrationTitle });
  const expires = t("expires", { minutes: input.expiresInMinutes });
  const ignore = t("ignore");
  const neverShare = t("neverShare");

  const body = [
    emailHeading(t("title")),
    emailParagraph(greeting),
    emailParagraph(intro),
    emailHighlight(
      `<div class="otp-code" style="font-family: ${EMAIL_FONT}; font-size: 36px; font-weight: 700; letter-spacing: 0.22em; color: #0B2D5B; line-height: 1.2;">${emailEsc(spacedCode)}</div>`
    ),
    `<div style="font-family: ${EMAIL_FONT}; font-size: 12px; font-weight: 600; color: #5C6E84; margin-bottom: 24px;">${emailEsc(expires)}</div>`,
    emailParagraph(neverShare, true),
    emailParagraph(ignore, true),
  ].join("\n              ");

  const html = emailLayout({
    locale: input.locale,
    title: subject,
    preheader: expires,
    body,
    headStyles: "\n      .otp-code { font-size: 30px !important; letter-spacing: 0.16em !important; }",
  });

  const text = [greeting, intro, "", spacedCode, "", expires, neverShare, ignore, "", "our-venues.com"].join("\n");
  return { to: { email: input.to, name: input.guestName }, subject, html, text };
}

import { getTranslations } from "next-intl/server";
import type { AppLocale } from "@/i18n/routing";
import type { EmailMessage } from "../mailer";
import { EMAIL_FONT, emailButton, emailEsc, emailHeading, emailHighlight, emailLayout, emailParagraph } from "../layout";

// To the couple when a guest confirms attendance (public RSVP,
// /api/public/reservations/confirm). Content only — the frame is the shared
// template (lib/email/layout.ts). Texts: messages/*.json → emails.guestConfirmed.

export interface GuestConfirmedEmailInput {
  to: string;
  recipientName: string; // the spouse's first name
  celebrationTitle: string;
  guestName: string;
  guestPhone?: string;
  guestEmail?: string;
  attendees: number;
  guestListUrl: string; // the admin Guests tab
  locale: AppLocale;
}

export async function guestConfirmedEmail(input: GuestConfirmedEmailInput): Promise<EmailMessage> {
  const t = await getTranslations({ locale: input.locale, namespace: "emails.guestConfirmed" });
  const people = t("people", { count: input.attendees });
  const subject = t("subject", { guest: input.guestName, people });
  const greeting = input.recipientName ? t("greeting", { name: input.recipientName }) : t("greetingNoName");
  const intro = t("intro", { guest: input.guestName, celebration: input.celebrationTitle });
  const contact = [
    input.guestPhone ? t("phone", { phone: input.guestPhone }) : null,
    input.guestEmail ? t("email", { email: input.guestEmail }) : null,
  ].filter((line): line is string => !!line);

  const body = [
    emailHeading(t("title")),
    emailParagraph(greeting),
    emailParagraph(intro),
    emailHighlight(
      `<div style="font-family: ${EMAIL_FONT}; font-size: 20px; font-weight: 700; color: #0B2D5B; line-height: 1.35;">${emailEsc(input.guestName)}</div>` +
        `<div style="font-family: ${EMAIL_FONT}; font-size: 15px; font-weight: 600; color: #5C6E84; margin-top: 6px;">${emailEsc(people)}</div>`
    ),
    ...contact.map((line) => emailParagraph(line, true)),
    emailButton(input.guestListUrl, t("button")),
    emailParagraph(t("footnote", { celebration: input.celebrationTitle }), true),
  ].join("\n              ");

  const html = emailLayout({ locale: input.locale, title: subject, preheader: `${input.guestName} — ${people}`, body });
  const text = [greeting, intro, "", `${input.guestName} — ${people}`, ...contact, "", `${t("button")}: ${input.guestListUrl}`, "", "our-venues.com"].join("\n");
  return { to: { email: input.to, name: input.recipientName || undefined }, subject, html, text };
}

import { getTranslations } from "next-intl/server";
import type { AppLocale } from "@/i18n/routing";
import type { EmailMessage } from "../mailer";

// The guest sign-in code email — from the "2FA verification" design in the
// our-venues email template set (Stitch export). Email-client-safe: tables,
// inline styles, system-font fallback. Texts: messages/*.json → emails.twoFactor.

export interface TwoFactorCodeEmailInput {
  to: string;
  guestName: string;
  celebrationTitle: string;
  code: string;
  expiresInMinutes: number;
  locale: AppLocale;
}

const esc = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const FONT = "'Montserrat', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

export async function twoFactorCodeEmail(input: TwoFactorCodeEmailInput): Promise<EmailMessage> {
  const t = await getTranslations({ locale: input.locale, namespace: "emails.twoFactor" });
  const spacedCode = `${input.code.slice(0, 3)} ${input.code.slice(3)}`;
  const subject = t("subject", { code: input.code });
  const greeting = t("greeting", { name: input.guestName });
  const intro = t("intro", { celebration: input.celebrationTitle });
  const expires = t("expires", { minutes: input.expiresInMinutes });
  const ignore = t("ignore");
  const neverShare = t("neverShare");

  const html = `<!DOCTYPE html>
<html lang="${input.locale}" xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <title>${esc(subject)}</title>
  <link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>
    body, table, td, a { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    body { margin: 0; padding: 0; width: 100% !important; background-color: #F8F7F4; }
    @media only screen and (max-width: 620px) {
      .email-container { width: 100% !important; }
      .content-pad { padding: 28px 24px !important; }
      .otp-code { font-size: 30px !important; letter-spacing: 0.16em !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: #F8F7F4; font-family: ${FONT}; color: #0B2D5B;">
  <div style="display: none; max-height: 0; overflow: hidden;">${esc(expires)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #F8F7F4;">
    <tr>
      <td align="center" style="padding: 32px 16px;">
        <table role="presentation" class="email-container" width="600" cellpadding="0" cellspacing="0" border="0" style="width: 600px; max-width: 600px; background-color: #FFFFFF; border-radius: 12px; overflow: hidden; border-top: 4px solid #D4AF37;">
          <tr>
            <td align="center" style="padding: 30px 40px 22px 40px; border-bottom: 1px solid #E6EEF7;">
              <div style="font-family: ${FONT}; font-size: 21px; font-weight: 700; letter-spacing: -0.02em; line-height: 1.1; color: #0B2D5B;">
                our-venues<span style="color: #D4AF37;">.com</span>
              </div>
              <div style="font-family: ${FONT}; font-size: 8.5px; font-weight: 600; letter-spacing: 0.22em; color: #5C6E84; text-transform: uppercase; margin-top: 3px;">
                FIND &bull; PLAN &bull; MANAGE
              </div>
            </td>
          </tr>
          <tr>
            <td class="content-pad" style="padding: 40px 44px 36px 44px; text-align: center;">
              <h1 style="margin: 0 0 12px 0; font-family: ${FONT}; font-size: 24px; font-weight: 700; line-height: 1.3; color: #0B2D5B;">
                ${esc(t("title"))}
              </h1>
              <p style="margin: 0 0 6px 0; font-family: ${FONT}; font-size: 15px; line-height: 1.65; color: #3D4E63;">${esc(greeting)}</p>
              <p style="margin: 0 0 26px 0; font-family: ${FONT}; font-size: 15px; line-height: 1.65; color: #3D4E63;">${esc(intro)}</p>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom: 12px;">
                <tr>
                  <td align="center" style="background-color: #E6EEF7; border: 1.5px solid #D4AF37; border-radius: 10px; padding: 24px 20px;">
                    <div class="otp-code" style="font-family: ${FONT}; font-size: 36px; font-weight: 700; letter-spacing: 0.22em; color: #0B2D5B; line-height: 1.2;">
                      ${esc(spacedCode)}
                    </div>
                  </td>
                </tr>
              </table>
              <div style="font-family: ${FONT}; font-size: 12px; font-weight: 600; color: #5C6E84; margin-bottom: 24px;">${esc(expires)}</div>
              <p style="margin: 0 0 8px 0; font-family: ${FONT}; font-size: 12.5px; line-height: 1.55; color: #4A5B70;">${esc(neverShare)}</p>
              <p style="margin: 0; font-family: ${FONT}; font-size: 12.5px; line-height: 1.55; color: #4A5B70;">${esc(ignore)}</p>
            </td>
          </tr>
          <tr>
            <td style="background-color: #F8F7F4; padding: 24px 36px; border-top: 1px solid #E6EEF7; text-align: center;">
              <p style="margin: 0; font-family: ${FONT}; font-size: 12px; font-weight: 600; color: #0B2D5B;">our-venues.com</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [greeting, intro, "", spacedCode, "", expires, neverShare, ignore, "", "our-venues.com"].join("\n");
  return { to: { email: input.to, name: input.guestName }, subject, html, text };
}

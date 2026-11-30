import type { AppLocale } from "@/i18n/routing";

// THE email template. Every email we send — from this app and from the
// worker (worker.app-our-venues.com src/Worker/Email/EmailLayout.cs, a
// line-for-line port: keep the two in sync) — uses this branded frame from
// the our-venues email design set (Stitch export): page background, white
// card with the gold top border, "our-venues.com · FIND • PLAN • MANAGE"
// header, content, footer. Email-client-safe: tables, inline styles,
// system-font fallback. A new email only writes its content (`body`) with
// the helpers below — never its own frame or colors.

export const EMAIL_FONT =
  "'Montserrat', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

export const emailEsc = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// Building blocks for `body`, so every email's content looks the same.
export const emailHeading = (text: string) =>
  `<h1 style="margin: 0 0 12px 0; font-family: ${EMAIL_FONT}; font-size: 24px; font-weight: 700; line-height: 1.3; color: #0B2D5B;">${emailEsc(text)}</h1>`;

export const emailParagraph = (text: string, small = false) =>
  small
    ? `<p style="margin: 0 0 8px 0; font-family: ${EMAIL_FONT}; font-size: 12.5px; line-height: 1.55; color: #4A5B70;">${emailEsc(text)}</p>`
    : `<p style="margin: 0 0 14px 0; font-family: ${EMAIL_FONT}; font-size: 15px; line-height: 1.65; color: #3D4E63;">${emailEsc(text)}</p>`;

export const emailButton = (href: string, label: string) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin: 10px auto 22px auto;"><tr><td style="background-color: #0B2D5B; border-radius: 8px;"><a href="${emailEsc(href)}" style="display: inline-block; padding: 12px 26px; font-family: ${EMAIL_FONT}; font-size: 14px; font-weight: 600; color: #FFFFFF; text-decoration: none;">${emailEsc(label)}</a></td></tr></table>`;

// A highlighted box (the sign-in code, a reminder's date…).
export const emailHighlight = (innerHtml: string) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom: 12px;"><tr><td align="center" style="background-color: #E6EEF7; border: 1.5px solid #D4AF37; border-radius: 10px; padding: 24px 20px;">${innerHtml}</td></tr></table>`;

export interface EmailLayoutInput {
  locale: AppLocale;
  title: string; // <title>, usually the subject
  preheader: string; // inbox preview line
  body: string; // HTML built with the helpers above
  headStyles?: string; // extra <style> rules (e.g. a mobile size tweak)
}

export function emailLayout({ locale, title, preheader, body, headStyles = "" }: EmailLayoutInput): string {
  return `<!DOCTYPE html>
<html lang="${locale}" xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <title>${emailEsc(title)}</title>
  <link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>
    body, table, td, a { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    body { margin: 0; padding: 0; width: 100% !important; background-color: #F8F7F4; }
    @media only screen and (max-width: 620px) {
      .email-container { width: 100% !important; }
      .content-pad { padding: 28px 24px !important; }${headStyles}
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: #F8F7F4; font-family: ${EMAIL_FONT}; color: #0B2D5B;">
  <div style="display: none; max-height: 0; overflow: hidden;">${emailEsc(preheader)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #F8F7F4;">
    <tr>
      <td align="center" style="padding: 32px 16px;">
        <table role="presentation" class="email-container" width="600" cellpadding="0" cellspacing="0" border="0" style="width: 600px; max-width: 600px; background-color: #FFFFFF; border-radius: 12px; overflow: hidden; border-top: 4px solid #D4AF37;">
          <tr>
            <td align="center" style="padding: 30px 40px 22px 40px; border-bottom: 1px solid #E6EEF7;">
              <div style="font-family: ${EMAIL_FONT}; font-size: 21px; font-weight: 700; letter-spacing: -0.02em; line-height: 1.1; color: #0B2D5B;">
                our-venues<span style="color: #D4AF37;">.com</span>
              </div>
              <div style="font-family: ${EMAIL_FONT}; font-size: 8.5px; font-weight: 600; letter-spacing: 0.22em; color: #5C6E84; text-transform: uppercase; margin-top: 3px;">
                FIND &bull; PLAN &bull; MANAGE
              </div>
            </td>
          </tr>
          <tr>
            <td class="content-pad" style="padding: 40px 44px 36px 44px; text-align: center;">
              ${body}
            </td>
          </tr>
          <tr>
            <td style="background-color: #F8F7F4; padding: 24px 36px; border-top: 1px solid #E6EEF7; text-align: center;">
              <p style="margin: 0; font-family: ${EMAIL_FONT}; font-size: 12px; font-weight: 600; color: #0B2D5B;">our-venues.com</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

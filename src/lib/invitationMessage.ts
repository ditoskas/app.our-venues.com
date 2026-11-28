// Client-safe helpers for sending invitations from the Guests tab: the
// message text, phone numbers in the format the messaging apps need, and the
// app links. See CLAUDE.md "Guest invitations".

export const INVITE_PLACEHOLDERS = ["{name}", "{couple}", "{date}", "{link}"] as const;

export interface InviteMessageValues {
  name: string;
  couple: string;
  date: string;
  link: string;
}

export function renderInvitationMessage(template: string, values: InviteMessageValues): string {
  return template
    .replaceAll("{name}", values.name)
    .replaceAll("{couple}", values.couple)
    .replaceAll("{date}", values.date)
    .replaceAll("{link}", values.link);
}

// The guest's personal link to the public site: permanent link + "/i/" +
// invite code. A plain path on purpose — no "?" or "=" a messenger could
// percent-encode (Viber does); the server redirects it to "…?invite={code}"
// (proxy.ts → matchInvitePath).
export function personalInviteLink(origin: string, guid: string, inviteToken: string): string {
  return `${origin.replace(/\/+$/, "")}/celebrations/${guid}/i/${encodeURIComponent(inviteToken)}`;
}

// International digits without "+" (e.g. "306944111222"), as wa.me expects,
// or null when the number can't be understood. Guests' phones are free text:
//   "+30 694 411 1222", "0030...", "(+39) 320-333-4444" → country code kept
//   a 10-digit Greek number (69…, 2…)                    → "30" prepended
//   anything else without a country code                → null (flagged in the UI)
export function normalizePhone(raw: string | undefined, defaultCountryCode = "30"): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  let digits = trimmed.replace(/[^\d]/g, "");
  if (trimmed.startsWith("+")) {
    // already international
  } else if (digits.startsWith("00")) {
    digits = digits.slice(2);
  } else if (defaultCountryCode === "30" && /^(69\d{8}|2\d{9})$/.test(digits)) {
    digits = `30${digits}`;
  } else {
    return null;
  }
  return /^\d{8,15}$/.test(digits) ? digits : null;
}

// What a guest may type as a phone on the public site: digits with an
// optional leading "+", no spaces or separators ("+306938699188",
// "00306938699188", "6938699188"). Spaced forms ("0030 6938699188") are
// rejected so the input is unambiguous.
export const PHONE_INPUT_PATTERN = /^\+?\d{8,15}$/;

export function isPhoneInput(raw: string): boolean {
  return PHONE_INPUT_PATTERN.test(raw.trim());
}

// Digits only, international prefix "00" dropped ("+30 694-411 1222" →
// "306944111222", "00306944111222" → "306944111222").
function phoneDigits(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  return digits.startsWith("00") ? digits.slice(2) : digits;
}

// How many trailing digits identify a number regardless of country code —
// a national mobile/landline number (Greek, Russian, most of Europe) is
// 10 digits, so "%6938699188" matches "+306938699188" and "6938699188".
const NATIONAL_DIGITS = 10;

// Two phone numbers are the same person when they're identical as typed, the
// same digits once separators/"00" are dropped, or — both at least 10 digits —
// end in the same 10 digits (i.e. the same number with or without a country
// code: "+30 694 411 1222", "00306944111222", "6944111222" all match). Used
// wherever a guest is looked up by phone (RSVP, sign-in, duplicate check).
export function samePhone(a: string | undefined, b: string | undefined): boolean {
  if (!a || !b) return false;
  if (a.trim() === b.trim()) return true;
  const da = phoneDigits(a);
  const db = phoneDigits(b);
  if (da.length < 8 || db.length < 8) return false;
  if (da === db) return true;
  return (
    da.length >= NATIONAL_DIGITS &&
    db.length >= NATIONAL_DIGITS &&
    da.slice(-NATIONAL_DIGITS) === db.slice(-NATIONAL_DIGITS)
  );
}

// Opens a WhatsApp chat with that number, message pre-filled (phone app,
// WhatsApp Web or desktop).
export function whatsappUrl(phoneDigits: string, text: string): string {
  return `https://wa.me/${phoneDigits}?text=${encodeURIComponent(text)}`;
}

// Opens the Viber chat with that number (international digits, e.g.
// "306938699188"). Viber can't pre-fill text in a chat — and its
// "viber://forward?text=" screen truncated long (Greek, percent-encoded)
// messages mid-link and dropped the text — so the UI copies the message to
// the clipboard first and the sender pastes it.
export function viberChatUrl(phoneDigits: string): string {
  return `viber://chat?number=%2B${phoneDigits}`;
}

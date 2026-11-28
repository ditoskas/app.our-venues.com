import { NextResponse } from "next/server";
import { getCelebrationByGuid, setGuestEmailIfMissing } from "@/lib/celebrations";
import { logAction } from "@/lib/logActions";
import { routing, type AppLocale } from "@/i18n/routing";
import { isPhoneInput } from "@/lib/invitationMessage";
import { isEmailConfigured, sendEmail } from "@/lib/email/mailer";
import { twoFactorCodeEmail } from "@/lib/email/templates/twoFactorCode";
import {
  CODE_TTL_MINUTES,
  CodeRequestedTooSoonError,
  createGuestToken,
  discardAccessCode,
  findGuestByContact,
  guestAccessExpiry,
  isEmailInput,
  isGuestAccessOpen,
  issueAccessCode,
  maskEmail,
  verifyAccessCode,
} from "@/lib/guestAccess";

// Public guest sign-in (reservation page, private-site gate, Live Events
// upload) — see PUBLIC-API.md. POST JSON {guid, contact, email?, code?, lang?}:
//   1. {guid, contact}        contact = the guest's email, or phone in any
//                             format without spaces ("+30…", "0030…", "69…").
//                             Guest has an email → a code is emailed to it:
//                             {step:"code", sentTo:"n••e@example.com"}.
//                             No email → {step:"email"} (nothing sent yet).
//   2. {guid, contact, email} for a guest without an email: the code is sent
//                             there → {step:"code", sentTo}. The address is
//                             saved on the guest only when the code is verified.
//   3. {guid, contact, code}  → {displayName, maxAttendees, token, expiresAt}.
// Errors: 400 {error:"invalidContact"|"invalidEmail"}, 404 (unknown guid,
// sign-in closed, no such guest, wrong/expired code — indistinguishable),
// 429 {error:"tooSoon"} (a code was sent < 30 s ago), 502/503
// {error:"emailFailed"|"emailUnavailable"}. Without SMTP settings outside
// production, the code is returned as `devCode` instead of being emailed.
export const dynamic = "force-dynamic";

const reply = (body: Record<string, unknown>, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
const fail = (status = 404, error?: string) => reply({ success: false, ...(error ? { error } : {}) }, status);

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return fail(400);
  }
  const guid = str(body.guid);
  const contact = str(body.contact);
  const email = str(body.email).toLowerCase();
  const code = str(body.code);
  const lang = (routing.locales as readonly string[]).includes(str(body.lang)) ? (str(body.lang) as AppLocale) : null;
  if (!guid || !contact) return fail(400, "invalidContact");
  if (contact.includes("@") ? !isEmailInput(contact) : !isPhoneInput(contact)) return fail(400, "invalidContact");

  const celebration = await getCelebrationByGuid(guid);
  if (!celebration || !isGuestAccessOpen(celebration)) return fail();
  const guest = findGuestByContact(celebration, contact);
  if (!guest) return fail();

  const celebrationId = celebration._id.toString();
  const actor = `guest:${guest.id}`;

  // ---- 3. verify -----------------------------------------------------------
  if (code) {
    const verified = await verifyAccessCode(celebrationId, guest.id, code);
    if (!verified) return fail();
    if (verified.pendingEmail && (await setGuestEmailIfMissing(celebrationId, guest.id, verified.pendingEmail))) {
      await logAction({
        userId: actor,
        type: "info",
        category: "Guests",
        message: `Guest "${guest.name}" verified and saved their email for "${celebration.title}"`,
        dataTo: { email: verified.pendingEmail },
      });
    }
    const expiresAt = guestAccessExpiry(celebration)!;
    await logAction({
      userId: actor,
      type: "success",
      category: "Guests",
      message: `Guest "${guest.name}" signed in to "${celebration.title}"`,
    });
    return reply({
      success: true,
      displayName: guest.name,
      maxAttendees: guest.expectedAttendees ?? 1,
      token: createGuestToken(celebrationId, guest.id, expiresAt),
      expiresAt: expiresAt.toISOString(),
    });
  }

  // ---- 1./2. send a code ---------------------------------------------------
  const storedEmail = guest.email?.trim();
  let sendTo: string;
  let pendingEmail: string | undefined;
  if (storedEmail) {
    sendTo = storedEmail; // a typed email never replaces the guest's own
  } else if (!email) {
    return reply({ success: true, step: "email" });
  } else {
    if (!isEmailInput(email)) return fail(400, "invalidEmail");
    // Same rule as the admin: an email belongs to one guest per celebration.
    const taken = (celebration.guests ?? []).some((g) => g.id !== guest.id && g.email?.toLowerCase() === email);
    if (taken) return fail(400, "invalidEmail");
    sendTo = email;
    pendingEmail = email;
  }

  const devMode = !isEmailConfigured() && process.env.NODE_ENV !== "production";
  if (!isEmailConfigured() && !devMode) {
    console.error("[access/confirm] email is not configured (SMTP_HOST / SMTP_FROM_EMAIL)");
    return fail(503, "emailUnavailable");
  }

  let issued: string;
  try {
    issued = await issueAccessCode(celebrationId, guest.id, pendingEmail);
  } catch (err) {
    if (err instanceof CodeRequestedTooSoonError) return fail(429, "tooSoon");
    throw err;
  }

  if (!devMode) {
    try {
      await sendEmail(
        await twoFactorCodeEmail({
          to: sendTo,
          guestName: guest.name,
          celebrationTitle: celebration.title,
          code: issued,
          expiresInMinutes: CODE_TTL_MINUTES,
          locale: lang ?? guest.locale ?? routing.defaultLocale,
        })
      );
    } catch (err) {
      console.error("[access/confirm] sending the code failed:", err);
      await discardAccessCode(celebrationId, guest.id);
      await logAction({
        userId: actor,
        type: "error",
        category: "Guests",
        message: `Could not email a sign-in code to guest "${guest.name}" of "${celebration.title}"`,
      });
      return fail(502, "emailFailed");
    }
  }

  await logAction({
    userId: actor,
    type: "info",
    category: "Guests",
    message: `Guest "${guest.name}" requested a sign-in code for "${celebration.title}"${pendingEmail ? " (new email, saved once verified)" : ""}`,
  });
  return reply({ success: true, step: "code", sentTo: maskEmail(sendTo), ...(devMode ? { devCode: issued } : {}) });
}

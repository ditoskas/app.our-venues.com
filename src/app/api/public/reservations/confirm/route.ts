import { NextResponse } from "next/server";
import { getCelebrationByGuid, isCelebrationLocked, updateGuestItem, type GuestItem } from "@/lib/celebrations";
import { logAction } from "@/lib/logActions";
import { samePhone } from "@/lib/invitationMessage";
import { isEmailConfigured, sendEmail } from "@/lib/email/mailer";
import { guestConfirmedEmail } from "@/lib/email/templates/guestConfirmed";
import { getUserByUsername } from "@/lib/users";
import { publicAppOrigin } from "@/lib/siteConfig";
import { routing, type AppLocale } from "@/i18n/routing";
import type { Celebration } from "@/lib/celebrations";

// Tells the couple (both spouses with an email) that a guest confirmed, with
// the guest's details and party size — each in their own login's language
// (Greek otherwise), in the shared email template. Best-effort: a failure is
// logged and never fails the guest's RSVP.
async function notifyCoupleOfConfirmation(
  celebration: Celebration,
  guest: { name: string; phone?: string; email?: string },
  attendees: number
): Promise<void> {
  if (!isEmailConfigured()) return;
  const spouses = [celebration.husband, celebration.wife].filter(
    (s, i, all) => s.email && all.findIndex((o) => o.email?.toLowerCase() === s.email!.toLowerCase()) === i
  );
  for (const spouse of spouses) {
    try {
      const user = (await getUserByUsername(spouse.email!)) ?? (await getUserByUsername(spouse.email!.toLowerCase()));
      const locale: AppLocale =
        user?.defaultLocale && (routing.locales as readonly string[]).includes(user.defaultLocale)
          ? user.defaultLocale
          : routing.defaultLocale;
      await sendEmail(
        await guestConfirmedEmail({
          to: spouse.email!,
          recipientName: spouse.firstName,
          celebrationTitle: celebration.title,
          guestName: guest.name,
          guestPhone: guest.phone,
          guestEmail: guest.email,
          attendees,
          guestListUrl: `${publicAppOrigin()}/${locale}/celebrations/${celebration._id.toString()}/guests`,
          locale,
        })
      );
    } catch (err) {
      console.error("[reservations/confirm] emailing the couple failed:", err);
    }
  }
}

// Public, unauthenticated — see PUBLIC-API.md. GET (not POST) is
// deliberate: this is meant to work as a one-click link in an RSVP email/
// SMS, the same pattern most "confirm your email" links use.
//
// ?guid=&phone=&email=&confirmationAttendies=&action=confirm|denied
export async function GET(request: Request) {
  const url = new URL(request.url);
  const guid = url.searchParams.get("guid")?.trim() ?? "";
  const phone = url.searchParams.get("phone")?.trim() ?? "";
  const email = url.searchParams.get("email")?.trim() ?? "";
  const action = url.searchParams.get("action")?.trim();
  const confirmationAttendiesRaw = url.searchParams.get("confirmationAttendies");

  if (!guid) {
    return NextResponse.json({ error: "guid is required" }, { status: 400 });
  }
  if (!phone && !email) {
    return NextResponse.json({ error: "phone or email is required" }, { status: 400 });
  }
  if (action !== "confirm" && action !== "denied") {
    return NextResponse.json({ error: 'action must be "confirm" or "denied"' }, { status: 400 });
  }

  const celebration = await getCelebrationByGuid(guid);
  // Same 404 for "no such guid", "not public", and "no longer upcoming" —
  // never confirm to a caller which case it is (same reasoning as the
  // celebration GET route).
  if (!celebration || !celebration.isSitePublic) {
    return NextResponse.json({ error: "Celebration not found" }, { status: 404 });
  }
  if (!celebration.celebrationDate || celebration.celebrationDate.getTime() <= Date.now()) {
    return NextResponse.json({ error: "Celebration not found" }, { status: 404 });
  }
  // Archived celebrations are read-only (CLAUDE.md "Archiving").
  if (isCelebrationLocked(celebration)) {
    return NextResponse.json({ error: "archived" }, { status: 409 });
  }

  const guest = (celebration.guests ?? []).find(
    (g) =>
      (phone && samePhone(g.phone, phone)) || (email && g.email?.toLowerCase() === email.toLowerCase())
  );
  if (!guest) {
    return NextResponse.json({ error: "Guest not found" }, { status: 404 });
  }

  const now = new Date();
  // Rebuild the whole guest item (updateGuestItem replaces it wholesale —
  // see lib/celebrations.ts) preserving the fields this endpoint doesn't
  // touch, and letting confirmationDate/deniedDate be mutually exclusive:
  // whichever action just ran wins, simply by not carrying the other one
  // forward — this is what lets the guests table below show a guest as
  // either confirmed or denied, never both.
  const updated: Omit<GuestItem, "id"> = {
    name: guest.name,
    ...(guest.phone ? { phone: guest.phone } : {}),
    ...(guest.email ? { email: guest.email } : {}),
    ...(guest.expectedAttendees !== undefined ? { expectedAttendees: guest.expectedAttendees } : {}),
    ...(guest.confirmedAttendees !== undefined ? { confirmedAttendees: guest.confirmedAttendees } : {}),
  };

  if (action === "confirm") {
    updated.confirmationDate = now;
    const confirmationAttendies = Number(confirmationAttendiesRaw);
    if (confirmationAttendiesRaw && Number.isFinite(confirmationAttendies) && confirmationAttendies > 0) {
      updated.confirmedAttendees = confirmationAttendies;
    }
  } else {
    updated.deniedDate = now;
  }

  await updateGuestItem(celebration._id.toString(), guest.id, updated);

  await logAction({
    userId: "public",
    type: action === "confirm" ? "success" : "warning",
    category: "Celebrations",
    message: `Guest "${guest.name}" ${action === "confirm" ? "confirmed" : "denied"} attendance for "${celebration.title}" via public RSVP`,
    dataFrom: {
      confirmationDate: guest.confirmationDate,
      deniedDate: guest.deniedDate,
      confirmedAttendees: guest.confirmedAttendees,
    },
    dataTo: updated,
  });

  if (action === "confirm") {
    await notifyCoupleOfConfirmation(celebration, guest, updated.confirmedAttendees ?? guest.expectedAttendees ?? 1);
  }

  return NextResponse.json({ success: true, action });
}

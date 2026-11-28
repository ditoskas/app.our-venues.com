// Door check-in (frontend page /celebrations/{guid}/checkin, works offline).
// See PUBLIC-API.md → /api/public/checkin and CLAUDE.md "Check-in".
//
// Access: a logged-in user who can access the celebration (the admin session
// cookie — the page runs on the same host as the admin), OR the celebration's
// secret check-in key (a link the owner can generate for staff).
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { Collection, ObjectId } from "mongodb";
import { getDb } from "./mongodb";
import { resolveSession } from "./auth";
import { canAccessCelebration } from "./celebrationAccess";
import type { Celebration, GuestAttendance } from "./celebrations";

async function celebrations(): Promise<Collection<Celebration>> {
  const db = await getDb();
  return db.collection<Celebration>("Celebrations");
}

// ---------------------------------------------------------------------------
// Access
// ---------------------------------------------------------------------------

export type CheckinActor = { kind: "user"; userId: string } | { kind: "key" };

function sameSecret(a: string, b: string): boolean {
  // Hash first so the comparison is constant-time regardless of length.
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export async function authorizeCheckin(request: Request, celebration: Celebration): Promise<CheckinActor | null> {
  const key = request.headers.get("x-checkin-key") ?? new URL(request.url).searchParams.get("key");
  if (key && celebration.checkinKey && sameSecret(key, celebration.checkinKey)) return { kind: "key" };

  const session = await resolveSession();
  if (session && canAccessCelebration(session.effectiveUser, celebration)) {
    return { kind: "user", userId: session.effectiveUser._id.toString() };
  }
  return null;
}

export function newCheckinKey(): string {
  return randomBytes(24).toString("base64url"); // 192 bits
}

export async function setCheckinKey(celebrationId: string, key: string | null): Promise<void> {
  const col = await celebrations();
  await col.updateOne(
    { _id: new ObjectId(celebrationId) },
    key ? { $set: { checkinKey: key } } : { $unset: { checkinKey: "" } }
  );
}

// ---------------------------------------------------------------------------
// Snapshot — everything the page needs to work offline. No phones/emails.
// ---------------------------------------------------------------------------

export function checkinSnapshot(celebration: Celebration) {
  return {
    guid: celebration.guid,
    title: celebration.title,
    events: (celebration.events ?? []).map((e) => ({
      id: e.id,
      title: e.title,
      date: e.date?.toISOString() ?? null,
      hasSeating: e.hasSeating ?? false,
      seatingLayout: e.seatingLayout ?? [],
    })),
    guests: (celebration.guests ?? []).map((g) => ({
      id: g.id,
      name: g.name,
      expectedAttendees: g.expectedAttendees ?? null,
      confirmedAttendees: g.confirmedAttendees ?? null,
      declined: !!g.deniedDate,
      tableAssignments: g.tableAssignments ?? [],
      attendance: Object.fromEntries(
        Object.entries(g.attendance ?? {}).map(([eventId, a]) => [
          eventId,
          { attendedAt: a.attendedAt.toISOString(), actualParticipants: a.actualParticipants },
        ])
      ),
    })),
    serverTime: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Sync
// ---------------------------------------------------------------------------

export interface CheckinRecord {
  guestId: string;
  eventId: string;
  actualParticipants: number;
  attendedAt: Date;
}

const MAX_PARTICIPANTS = 100;
const MAX_FUTURE_MS = 24 * 60 * 60 * 1000; // tolerate device clocks a day ahead

// Validates raw records from a device. Unknown guests/events are dropped.
export function parseCheckinRecords(input: unknown, celebration: Celebration): CheckinRecord[] | null {
  if (!Array.isArray(input) || input.length > 2000) return null;
  const guestIds = new Set((celebration.guests ?? []).map((g) => g.id));
  const eventIds = new Set((celebration.events ?? []).map((e) => e.id));
  const out: CheckinRecord[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== "object") return null;
    const r = raw as Record<string, unknown>;
    const n = r.actualParticipants;
    const at = typeof r.attendedAt === "string" ? new Date(r.attendedAt) : null;
    if (
      typeof r.guestId !== "string" ||
      typeof r.eventId !== "string" ||
      typeof n !== "number" ||
      !Number.isInteger(n) ||
      n < 0 ||
      n > MAX_PARTICIPANTS ||
      !at ||
      Number.isNaN(at.getTime()) ||
      at.getTime() > Date.now() + MAX_FUTURE_MS
    ) {
      return null;
    }
    if (guestIds.has(r.guestId) && eventIds.has(r.eventId)) {
      out.push({ guestId: r.guestId, eventId: r.eventId, actualParticipants: n, attendedAt: at });
    }
  }
  return out;
}

// Applies check-ins; for each guest+event the LATEST attendedAt wins, so
// several devices syncing in any order converge on the same result. Each
// write is one atomic conditional update (it only matches when there's no
// newer check-in already stored).
export async function applyCheckins(celebrationId: string, records: CheckinRecord[]): Promise<number> {
  const col = await celebrations();
  const now = new Date();
  let applied = 0;
  for (const r of records) {
    const path = `attendance.${r.eventId}`;
    const value: GuestAttendance = {
      attendedAt: r.attendedAt,
      actualParticipants: r.actualParticipants,
      recordedAt: now,
    };
    const res = await col.updateOne(
      { _id: new ObjectId(celebrationId) },
      { $set: { [`guests.$[g].${path}`]: value } },
      {
        arrayFilters: [
          {
            "g.id": r.guestId,
            $or: [{ [`g.${path}`]: { $exists: false } }, { [`g.${path}.attendedAt`]: { $lt: r.attendedAt } }],
          },
        ],
      }
    );
    applied += res.modifiedCount;
  }
  return applied;
}

import { NextResponse } from "next/server";
import { getCelebrationByGuid, getCelebrationById, isCelebrationLocked } from "@/lib/celebrations";
import { applyCheckins, authorizeCheckin, checkinSnapshot, parseCheckinRecords } from "@/lib/checkin";
import { logAction } from "@/lib/logActions";

// Door check-in sync — see PUBLIC-API.md. A device sends the check-ins it
// recorded (possibly offline); for each guest+event the latest attendedAt
// wins, so several devices converge. Responds with the fresh snapshot (same
// shape as GET …/checkin/{guid}) so the device sees everyone's check-ins.
// Same access rule as the GET.
export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request, { params }: { params: Promise<{ guid: string }> }) {
  const { guid } = await params;
  const celebration = await getCelebrationByGuid(guid);
  if (!celebration) return json({ error: "Not found" }, 404);
  const actor = await authorizeCheckin(request, celebration);
  if (!actor) return json({ error: "Unauthorized" }, 401);
  // Archived celebrations are read-only (CLAUDE.md "Archiving").
  if (isCelebrationLocked(celebration)) return json({ error: "archived" }, 409);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Expected JSON" }, 400);
  }
  const records = parseCheckinRecords((body as { records?: unknown })?.records, celebration);
  if (!records) return json({ error: "Invalid records" }, 400);

  const celebrationId = celebration._id.toString();
  const applied = await applyCheckins(celebrationId, records);
  if (records.length) {
    await logAction({
      userId: actor.kind === "user" ? actor.userId : "checkin-link",
      type: "info",
      category: "Guests",
      message: `Check-in sync for "${celebration.title}": ${records.length} received, ${applied} applied`,
      dataTo: { received: records.length, applied, via: actor.kind },
    });
  }

  const fresh = await getCelebrationById(celebrationId);
  return json({ applied, snapshot: checkinSnapshot(fresh ?? celebration) });
}

import { NextResponse } from "next/server";
import { getCelebrationByGuid } from "@/lib/celebrations";
import { authorizeCheckin, checkinSnapshot } from "@/lib/checkin";

// Door check-in snapshot — see PUBLIC-API.md. Everything the check-in page
// stores on the device to work offline: events (+ floor plans), guests
// (name, party size, table, check-ins). Requires a logged-in user with access
// to the celebration (admin session cookie) or the secret check-in key
// (X-Checkin-Key header or ?key=). 401 otherwise, 404 for an unknown guid.
export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ guid: string }> }) {
  const { guid } = await params;
  const celebration = await getCelebrationByGuid(guid);
  if (!celebration) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!(await authorizeCheckin(request, celebration))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json(checkinSnapshot(celebration), { headers: { "Cache-Control": "no-store" } });
}

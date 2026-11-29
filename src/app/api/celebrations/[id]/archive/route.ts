import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { canAccessCelebration } from "@/lib/celebrationAccess";
import { getCelebrationById } from "@/lib/celebrations";
import { getObjectStream } from "@/lib/s3";

// Downloads the archive zip the worker built (CLAUDE.md "Archiving") —
// anyone who can access the celebration: Root, its Professional, its Couple.
// The "archive ready" email links to the celebration's admin page (login
// first), which links here. Streamed from S3, never buffered.
export const dynamic = "force-dynamic";

// "Nikos & Eleni Wedding" → "Nikos-Eleni-Wedding.zip"; Greek letters kept
// (filename*), with an ASCII fallback for old clients.
function zipName(title: string): { ascii: string; utf8: string } {
  const base = title.normalize("NFC").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "") || "celebration";
  const ascii = base.normalize("NFD").replace(/[^A-Za-z0-9-]+/g, "").replace(/-+/g, "-") || "celebration";
  return { ascii: `${ascii}-archive.zip`, utf8: `${base}-archive.zip` };
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new NextResponse(null, { status: 401 });

  const { id } = await params;
  const celebration = ObjectId.isValid(id) ? await getCelebrationById(id) : null;
  if (!celebration || !canAccessCelebration(user, celebration)) {
    return new NextResponse(null, { status: 404 });
  }
  if (!celebration.archivedAt || !celebration.archiveKey || celebration.s3PurgedAt) {
    return new NextResponse(null, { status: 404 });
  }

  try {
    const { body, contentLength } = await getObjectStream(celebration.archiveKey);
    const name = zipName(celebration.title);
    return new NextResponse(body, {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${name.ascii}"; filename*=UTF-8''${encodeURIComponent(name.utf8)}`,
        ...(contentLength !== undefined ? { "Content-Length": String(contentLength) } : {}),
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return new NextResponse(null, { status: 404 });
  }
}

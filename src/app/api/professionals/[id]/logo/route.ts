import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getProfessionalById } from "@/lib/professionals";
import { readProfessionalLogo, contentTypeFor } from "@/lib/uploads";
import path from "node:path";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  // Not covered by proxy.ts (API routes are excluded from its matcher), so
  // the auth check happens here instead.
  const user = await getCurrentUser();
  if (!user) {
    return new NextResponse(null, { status: 401 });
  }

  const { id } = await params;
  // Root, or the professional's own user — 404 (not 403) for anyone else.
  if (user.role !== "Root" && user.professionalId !== id) {
    return new NextResponse(null, { status: 404 });
  }
  const professional = await getProfessionalById(id);
  if (!professional?.logoFilename) {
    return new NextResponse(null, { status: 404 });
  }

  try {
    const data = await readProfessionalLogo(id, professional.logoFilename);
    const ext = path.extname(professional.logoFilename);
    return new NextResponse(new Uint8Array(data), {
      headers: {
        "Content-Type": contentTypeFor(ext),
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch {
    return new NextResponse(null, { status: 404 });
  }
}

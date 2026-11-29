import { listCelebrations } from "@/lib/celebrations";
import { archiveInfo } from "@/lib/archive";
import { getStorageBreakdown, type StorageBreakdown } from "@/lib/uploads";
import { BYTES_PER_MB } from "@/lib/plans";
import { listProfessionals } from "@/lib/professionals";
import { requirePageRole } from "@/lib/auth";
import { canAccessCelebration } from "@/lib/celebrationAccess";
import CelebrationsManager, { type SerializedCelebration } from "./CelebrationsManager";
import type { ProfessionalOption } from "@/components/ProfessionalPicker";

export const dynamic = "force-dynamic";

export default async function CelebrationsPage() {
  const user = await requirePageRole(["Root", "Professional", "Couple"]);

  const [allCelebrations, professionalDocs] = await Promise.all([
    listCelebrations(),
    user.role === "Root" ? listProfessionals() : Promise.resolve([]),
  ]);

  // Filter server-side so a scoped user never even receives other rows.
  const visibleCelebrations = allCelebrations.filter((c) => canAccessCelebration(user, c));

  // Storage column (Root/Professional): one bucket listing per distinct
  // professional, split per celebration. A storage failure only blanks that
  // professional's cells, it doesn't take the page down.
  const breakdowns = new Map<string, StorageBreakdown>();
  if (user.role !== "Couple") {
    const professionalIds = [...new Set(visibleCelebrations.map((c) => c.professionalId))];
    await Promise.all(
      professionalIds.map((pid) =>
        getStorageBreakdown(pid)
          .then((b) => breakdowns.set(pid, b))
          .catch(() => undefined)
      )
    );
  }

  const serialized: SerializedCelebration[] = visibleCelebrations.map((c) => {
    const id = c._id.toString();
    const breakdown = breakdowns.get(c.professionalId);
    return {
      _id: id,
      guid: c.guid,
      title: c.title,
      type: c.type,
      professionalId: c.professionalId,
      husband: c.husband,
      wife: c.wife,
      storageQuotaMB: c.storageQuotaMB,
      // The edit dialog's price; never sent to a Couple (they can't see it).
      price: user.role === "Couple" ? undefined : c.price,
      archive: archiveInfo(c),
      storage: breakdown && {
        usedBytes: breakdown.byCelebration[id] ?? 0,
        quotaBytes: c.storageQuotaMB !== undefined ? c.storageQuotaMB * BYTES_PER_MB : undefined,
        professionalUsedBytes: breakdown.usedBytes,
        professionalQuotaBytes: breakdown.quotaBytes,
      },
    };
  });

  const professionals: ProfessionalOption[] = professionalDocs.map((p) => ({
    _id: p._id.toString(),
    companyName: p.companyName,
  }));

  return (
    <CelebrationsManager
      celebrations={serialized}
      role={user.role}
      professionals={professionals}
    />
  );
}

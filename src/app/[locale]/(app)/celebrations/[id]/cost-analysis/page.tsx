import { notFound } from "next/navigation";
import { listServices, serviceAppliesTo } from "@/lib/services";
import { requireCelebrationAccess } from "../access";
import CostAnalysisManager, { type CostAnalysisRow } from "../CostAnalysisManager";

export const dynamic = "force-dynamic";

// Root / the owning Professional only — the Couple never sees prices or
// margins (the tab is hidden for them too, see layout.tsx). Lists the owning
// professional's services that apply to this celebration's type, plus
// anything already picked that no longer is (deleted service, or its type
// changed), so a saved selection never silently disappears.
export default async function CostAnalysisTabPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, celebration } = await requireCelebrationAccess(id);
  if (user.role === "Couple") notFound();

  const services = await listServices(celebration.professionalId);
  const saved = new Map((celebration.costAnalysis ?? []).map((item) => [item.serviceId, item]));

  const rows: CostAnalysisRow[] = services
    .filter((s) => serviceAppliesTo(s, celebration.type) || saved.has(s._id.toString()))
    .map((s) => {
      const serviceId = s._id.toString();
      const picked = saved.get(serviceId);
      return {
        serviceId,
        title: s.title,
        listPrice: s.price,
        selected: !!picked,
        price: picked?.price,
        stale: !serviceAppliesTo(s, celebration.type),
      };
    });

  // Picked services that were deleted since: shown from the saved copy.
  const live = new Set(services.map((s) => s._id.toString()));
  for (const item of celebration.costAnalysis ?? []) {
    if (live.has(item.serviceId)) continue;
    rows.push({
      serviceId: item.serviceId,
      title: item.title,
      listPrice: item.listPrice,
      selected: true,
      price: item.price,
      stale: true,
    });
  }

  return (
    <CostAnalysisManager
      celebrationId={id}
      rows={rows}
      canEditServices={user.role === "Professional"}
    />
  );
}

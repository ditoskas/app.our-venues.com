import { notFound } from "next/navigation";
import { listCoupleCosts } from "@/lib/coupleCosts";
import { requireCelebrationAccess } from "../access";
import CoupleCostsManager from "../CoupleCostsManager";
import type { SerializedCoupleCost } from "../CoupleCostForm";

export const dynamic = "force-dynamic";

// The Couple's own cost analysis (lib/coupleCosts.ts) — Couple and Root only.
// Never mixed with the professional's Cost analysis tab: the Professional
// doesn't see this tab (hidden in layout.tsx) and gets a 404 here.
export default async function CoupleCostAnalysisTabPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { user } = await requireCelebrationAccess(id);
  if (user.role === "Professional") notFound();

  const costs = await listCoupleCosts(id);
  const items: SerializedCoupleCost[] = costs.map((c) => ({
    id: c._id.toString(),
    title: c.title,
    description: c.description,
    cost: c.cost,
    // "YYYY-MM-DD" — stored as UTC midnight, see readCoupleCostForm().
    dueDate: c.dueDate ? c.dueDate.toISOString().slice(0, 10) : undefined,
    createdAt: c.createdAt.toISOString(),
    remind: c.remind ?? false,
  }));

  return <CoupleCostsManager celebrationId={id} items={items} />;
}

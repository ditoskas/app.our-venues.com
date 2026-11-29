import { notFound } from "next/navigation";
import { getCelebrationById } from "@/lib/celebrations";
import TodosManager from "../TodosManager";
import { serializeTodos } from "../todoItems";

export const dynamic = "force-dynamic";

// Access is enforced once by [id]/layout.tsx (requireCelebrationAccess).
export default async function TodosTabPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const celebration = await getCelebrationById(id);
  if (!celebration) {
    notFound();
  }

  return (
    <TodosManager
      celebrationId={id}
      items={serializeTodos(celebration)}
      standaloneHref={`/todos/${id}`}
    />
  );
}

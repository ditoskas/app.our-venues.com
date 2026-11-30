import type { Celebration } from "@/lib/celebrations";
import type { SerializedTodoItem } from "./TodoItemForm";

// Shared by the Todo tab (todos/page.tsx) and the standalone /todos/[id]
// page. Ordering is done client-side in TodosManager (sortable columns).
export function serializeTodos(celebration: Celebration): SerializedTodoItem[] {
  return (celebration.todos ?? []).map((item) => ({
    id: item.id,
    title: item.title,
    description: item.description,
    // "YYYY-MM-DDTHH:mm" — stored as UTC wall-clock, see
    // parseOptionalDateTime() in actions.ts.
    scheduleAt: item.scheduleAt ? item.scheduleAt.toISOString().slice(0, 16) : undefined,
    completedAt: item.completedAt?.toISOString(),
    price: item.price,
    remind: item.remind ?? false,
  }));
}

import { ObjectId } from "mongodb";
import type { CelebrationType, TodoItem } from "./celebrations";
import { readDocList } from "./docLists";

// The starting todo list every new celebration gets (createCelebration()),
// one title per line in docs/default-todo-list-items.md (Marriage) and
// docs/default-todo-list-items-christening.md (Christening) — see
// lib/docLists.ts for the format. Existing celebrations are never touched.
const FILES: Record<CelebrationType, string> = {
  Marriage: "default-todo-list-items.md",
  Christening: "default-todo-list-items-christening.md",
};

// Open todos (no date, price or description) for a new celebration of `type`.
export function defaultTodos(type: CelebrationType): TodoItem[] {
  return readDocList(FILES[type]).map((title) => ({ id: new ObjectId().toString(), title }));
}

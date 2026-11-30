import { readFileSync } from "node:fs";
import path from "node:path";
import { ObjectId } from "mongodb";
import type { CelebrationType, TodoItem } from "./celebrations";

// The starting todo list every new celebration gets (createCelebration()),
// one title per line in docs/default-todo-list-items.md (Marriage) and
// docs/default-todo-list-items-christening.md (Christening). Edit those files
// to change the defaults — they're read when a celebration is created, so no
// code change is needed. Blank lines, "# headings" and list markers
// ("- ", "* ", "1. ") are ignored. Existing celebrations are never touched.
const FILES: Record<CelebrationType, string> = {
  Marriage: "default-todo-list-items.md",
  Christening: "default-todo-list-items-christening.md",
};

const MAX_TITLE = 200;

export function parseTodoTitles(text: string): string[] {
  return text
    .replace(/^﻿/, "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"))
    .map((line) => line.replace(/^([-*+]|\d+[.)])\s+/, "").trim().slice(0, MAX_TITLE))
    .filter(Boolean);
}

// Open todos (no date, price or description) for a new celebration of `type`.
// A missing/unreadable file just means no defaults — creating the
// celebration must never fail because of it.
export function defaultTodos(type: CelebrationType): TodoItem[] {
  let text: string;
  try {
    text = readFileSync(path.join(process.cwd(), "docs", FILES[type]), "utf8");
  } catch (err) {
    console.error(`[defaultTodos] could not read docs/${FILES[type]}:`, err);
    return [];
  }
  return parseTodoTitles(text).map((title) => ({ id: new ObjectId().toString(), title }));
}

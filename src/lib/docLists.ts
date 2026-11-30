import { readFileSync } from "node:fs";
import path from "node:path";

// Editable default lists kept as plain text in src/docs/*.md — one item per
// line (default todos, default professional services). Read when they're
// used, so changing a list needs no code change. Blank lines, "# headings"
// and list markers ("- ", "* ", "1. ") are ignored.

const MAX_ITEM = 200;

export function parseListLines(text: string): string[] {
  return text
    .replace(/^﻿/, "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"))
    .map((line) => line.replace(/^([-*+]|\d+[.)])\s+/, "").trim().slice(0, MAX_ITEM))
    .filter(Boolean);
}

// A missing/unreadable file is logged and treated as an empty list — the
// caller (creating a celebration / professional) must never fail on it.
export function readDocList(filename: string): string[] {
  try {
    return parseListLines(readFileSync(path.join(process.cwd(), "docs", filename), "utf8"));
  } catch (err) {
    console.error(`[docLists] could not read docs/${filename}:`, err);
    return [];
  }
}

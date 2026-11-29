// Client-safe date helpers for the Todo list: everything is shown as
// "dd/mm/yyyy hh:mm" (24h) regardless of UI language — `en` would otherwise
// render month-first.

const pad = (n: number) => String(n).padStart(2, "0");

// Date → "dd/mm/yyyy hh:mm", in UTC (scheduleAt is stored as UTC wall-clock,
// see parseOptionalDateTime() in actions.ts) or the browser's local zone
// (completedAt, a real instant).
export function formatDMY(date: Date, zone: "utc" | "local"): string {
  const u = zone === "utc";
  const d = u ? date.getUTCDate() : date.getDate();
  const m = (u ? date.getUTCMonth() : date.getMonth()) + 1;
  const y = u ? date.getUTCFullYear() : date.getFullYear();
  const h = u ? date.getUTCHours() : date.getHours();
  const min = u ? date.getUTCMinutes() : date.getMinutes();
  return `${pad(d)}/${pad(m)}/${y} ${pad(h)}:${pad(min)}`;
}

// "YYYY-MM-DDTHH:mm" (datetime-local / form value) → "dd/mm/yyyy hh:mm".
export function isoLocalToDMY(value: string | undefined): string {
  const m = value?.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}` : "";
}

// "dd/mm/yyyy hh:mm" (or just "dd/mm/yyyy" → 00:00) → "YYYY-MM-DDTHH:mm".
// "" for empty input, null when the text isn't a real date/time.
export function dmyToIsoLocal(text: string): string | null {
  const s = text.trim();
  if (!s) return "";
  const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})(?: (\d{2}):(\d{2}))?$/);
  if (!m) return null;
  const [, dd, mm, yyyy, hh = "00", mi = "00"] = m;
  const date = new Date(Date.UTC(+yyyy, +mm - 1, +dd, +hh, +mi));
  if (
    date.getUTCFullYear() !== +yyyy ||
    date.getUTCMonth() !== +mm - 1 ||
    date.getUTCDate() !== +dd ||
    +hh > 23 ||
    +mi > 59
  ) {
    return null;
  }
  return `${yyyy}-${mm}-${dd}T${hh}:${mi}`;
}

// Live input mask: digits only, separators inserted as the user types
// ("1203" → "12/03"). A separator is only added before a following digit, so
// backspacing over it works normally.
export function maskDMY(raw: string): string {
  const d = raw.replace(/\D/g, "").slice(0, 12);
  const parts: [number, number, string][] = [
    [0, 2, ""],
    [2, 4, "/"],
    [4, 8, "/"],
    [8, 10, " "],
    [10, 12, ":"],
  ];
  let out = "";
  for (const [from, to, sep] of parts) {
    const chunk = d.slice(from, to);
    if (!chunk) break;
    out += sep + chunk;
  }
  return out;
}

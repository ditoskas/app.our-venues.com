// Client-safe (no DB / next/headers imports) role → visible-section map.
// The single source of truth for which top-level sections each role gets —
// used by Navbar (menu items) and the dashboard (section cards). Pages and
// actions still enforce access themselves (requirePageRole + action checks);
// hiding a link here is presentation only, never the security boundary.
import type { Role } from "./users";

export type NavKey = "dashboard" | "celebrations" | "professionals" | "services" | "users" | "settings";

// "dashboard" is the home page (charts — Root and Professionals only).
// "services" is the professional's own price list (Professionals only).
export const NAV_KEYS_BY_ROLE: Record<Role, readonly NavKey[]> = {
  Root: ["dashboard", "celebrations", "professionals", "settings"],
  Professional: ["dashboard", "celebrations", "services", "users"],
  Couple: ["celebrations"],
};

// Each key is its route segment, except the dashboard (the home page).
export function navHref(key: NavKey): string {
  return key === "dashboard" ? "/" : `/${key}`;
}

export type DashboardSectionKey =
  | "celebrations"
  | "professionals"
  | "users"
  | "services"
  | "couples"
  | "story"
  | "events"
  | "guests"
  | "settings";

export const DASHBOARD_SECTIONS_BY_ROLE: Record<Role, readonly DashboardSectionKey[]> = {
  Root: ["celebrations", "professionals", "couples", "story", "events", "guests", "settings"],
  Professional: ["celebrations", "services", "users"],
  Couple: ["celebrations"],
};

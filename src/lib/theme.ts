import type { Celebration } from "./celebrations";

// Public-site palette, generated from one base color per celebration
// (`Celebration.themeColor`, picked in the Celebration Info tab). See
// CLAUDE.md "Site theme". The worker's archive page has a C# port of this
// (ArchiveHtmlRenderer.Palette / ThemePalette.cs) — keep the two in sync.

export interface ThemePalette {
  base: string; // the picked color, as stored
  bg: string; // page background
  text: string; // primary text
  accent: string; // buttons, links, active state
  border: string;
  muted: string; // secondary text
  soft: string; // subtle surfaces
  dashed: string; // dashed separators
}

const HEX_RE = /^#[0-9a-f]{6}$/i;

export function isHexColor(value: unknown): value is string {
  return typeof value === "string" && HEX_RE.test(value);
}

/** Normalizes user input ("#AbC123" / "abc123") to "#abc123", or undefined. */
export function parseHexColor(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const v = value.trim().toLowerCase();
  const withHash = v.startsWith("#") ? v : `#${v}`;
  return HEX_RE.test(withHash) ? withHash : undefined;
}

/** The base colors of the former fixed themes — the fallback when no color is picked. */
export const DEFAULT_THEME_COLORS = {
  marriage: "#7c7c5c",
  christening: "#9b87c4",
  christeningBoy: "#5b9bd5",
  christeningGirl: "#e2799e",
} as const;

/** Suggested swatches shown next to the picker in the admin. */
export const THEME_COLOR_PRESETS: string[] = [
  DEFAULT_THEME_COLORS.marriage,
  DEFAULT_THEME_COLORS.christeningBoy,
  DEFAULT_THEME_COLORS.christeningGirl,
  DEFAULT_THEME_COLORS.christening,
  "#c9a24d", // gold
  "#6f9a7a", // sage
  "#b5654a", // terracotta
  "#2f4b7c", // navy
];

export function defaultThemeColor(c: Pick<Celebration, "type" | "childGender">): string {
  if (c.type !== "Christening") return DEFAULT_THEME_COLORS.marriage;
  if (c.childGender === "Boy") return DEFAULT_THEME_COLORS.christeningBoy;
  if (c.childGender === "Girl") return DEFAULT_THEME_COLORS.christeningGirl;
  return DEFAULT_THEME_COLORS.christening;
}

export function effectiveThemeColor(c: Pick<Celebration, "type" | "childGender" | "themeColor">): string {
  return isHexColor(c.themeColor) ? c.themeColor.toLowerCase() : defaultThemeColor(c);
}

export function celebrationTheme(c: Pick<Celebration, "type" | "childGender" | "themeColor">): ThemePalette {
  return buildThemePalette(effectiveThemeColor(c));
}

/**
 * Builds the whole site palette from one color, in HSL: everything keeps the
 * base hue; the light surfaces (bg/soft/border/dashed) are near-white tints,
 * text/muted are dark, desaturated shades, and the accent is the base color
 * itself. Then a contrast guard darkens accent / muted / text (lightness only)
 * until they reach a WCAG contrast ratio against the background — 3 (buttons,
 * links), 4.5 (secondary text), 9 (body text) — so a pale or bright pick like
 * yellow still yields a readable site. Tuned so the four DEFAULT_THEME_COLORS
 * land close to the old hand-made palettes.
 */
export function buildThemePalette(base: string): ThemePalette {
  const color = parseHexColor(base) ?? DEFAULT_THEME_COLORS.marriage;
  const { h, s, l } = hexToHsl(color);
  const tintS = Math.min(s, 0.7);
  const bg = hslToHex(h, tintS, 0.975);
  return {
    base: color,
    bg,
    soft: hslToHex(h, tintS, 0.945),
    border: hslToHex(h, Math.min(s, 0.6), 0.905),
    dashed: hslToHex(h, Math.min(s, 0.6), 0.83),
    accent: withContrast(h, s, clamp(l, 0.3, 0.66), bg, 3),
    muted: withContrast(h, s * 0.35, 0.44, bg, 4.5),
    text: withContrast(h, s * 0.45, 0.26, bg, 9),
  };
}

/** Darkens (h, s, l) in small steps until its contrast against `against` reaches `min`. */
function withContrast(h: number, s: number, l: number, against: string, min: number): string {
  let hex = hslToHex(h, s, l);
  while (contrastRatio(hex, against) < min && l > 0) {
    l = Math.max(0, l - 0.01);
    hex = hslToHex(h, s, l);
  }
  return hex;
}

function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function luminance(hex: string): number {
  const ch = (i: number) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(1) + 0.7152 * ch(3) + 0.0722 * ch(5);
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return { h: h * 60, s, l };
}

function hslToHex(h: number, s: number, l: number): string {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const toHex = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/** The frontend's Tailwind tokens (`--color-natural-*`) for this palette, as a CSS declaration list. */
export function themeCssVars(p: ThemePalette): string {
  return (["bg", "text", "accent", "border", "muted", "soft", "dashed"] as const)
    .map((k) => `--color-natural-${k}:${p[k]}`)
    .join(";");
}

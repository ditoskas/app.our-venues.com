"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Check, RotateCcw } from "lucide-react";
import { buildThemePalette, parseHexColor, THEME_COLOR_PRESETS } from "@/lib/theme";

// The public site's base color (CLAUDE.md "Site theme"): a native color
// picker + hex input + preset swatches, and a live preview of the palette
// lib/theme.ts generates from it. Submits `themeColor` ("" = default).
export default function ThemeColorField({
  initialColor,
  defaultColor,
}: {
  initialColor?: string;
  /** The type/gender default used while no color is picked. */
  defaultColor: string;
}) {
  const t = useTranslations("celebrations.info");
  const [color, setColor] = useState<string | undefined>(parseHexColor(initialColor));
  const [hexDraft, setHexDraft] = useState<string>(color ?? "");
  const effective = color ?? defaultColor;
  const palette = useMemo(() => buildThemePalette(effective), [effective]);

  function pick(value: string | undefined) {
    setColor(value);
    setHexDraft(value ?? "");
  }

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-medium tracking-wide text-muted uppercase">{t("themeColor")}</span>
      <input type="hidden" name="themeColor" value={color ?? ""} />

      <div className="flex flex-wrap items-center gap-3">
        <input
          type="color"
          value={effective}
          onChange={(e) => pick(e.target.value.toLowerCase())}
          aria-label={t("themeColor")}
          className="h-10 w-14 cursor-pointer rounded border border-border bg-surface p-1"
        />
        <input
          value={hexDraft}
          onChange={(e) => {
            setHexDraft(e.target.value);
            const parsed = parseHexColor(e.target.value);
            if (parsed) setColor(parsed);
          }}
          onBlur={() => setHexDraft(color ?? "")}
          placeholder={defaultColor}
          maxLength={7}
          spellCheck={false}
          aria-label={t("themeColorHex")}
          className="input w-28 font-mono"
        />
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("themeColorPresets")}>
          {THEME_COLOR_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => pick(preset)}
              title={preset}
              aria-label={preset}
              aria-pressed={color === preset}
              className="flex h-7 w-7 items-center justify-center rounded-full border border-border"
              style={{ backgroundColor: preset }}
            >
              {color === preset && <Check className="size-4 text-white" />}
            </button>
          ))}
        </div>
        {color && (
          <button
            type="button"
            onClick={() => pick(undefined)}
            className="inline-flex items-center gap-1 text-xs text-accent-dark hover:underline"
          >
            <RotateCcw className="size-3.5" />
            {t("themeColorReset")}
          </button>
        )}
      </div>

      <span className="text-xs text-muted">
        {color ? t("themeColorHint") : t("themeColorUsingDefault", { color: defaultColor })}
      </span>

      {/* Live preview of the generated site palette. */}
      <div
        className="mt-1 rounded-lg border p-4"
        style={{ backgroundColor: palette.bg, borderColor: palette.border, color: palette.text }}
        aria-label={t("themeColorPreview")}
      >
        <p className="text-xs tracking-widest uppercase" style={{ color: palette.muted }}>
          {t("themeColorPreview")}
        </p>
        <p className="mt-1 font-serif text-xl">Aa — {t("themeColorPreviewTitle")}</p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <span
            className="rounded-md px-4 py-1.5 text-sm font-medium"
            style={{ backgroundColor: palette.accent, color: palette.bg }}
          >
            {t("themeColorPreviewButton")}
          </span>
          <span
            className="rounded-md border border-dashed px-3 py-1 text-sm"
            style={{ backgroundColor: palette.soft, borderColor: palette.dashed, color: palette.muted }}
          >
            {t("themeColorPreviewMuted")}
          </span>
        </div>
        <div className="mt-3 flex gap-1">
          {(["bg", "soft", "border", "dashed", "accent", "muted", "text"] as const).map((k) => (
            <span
              key={k}
              title={`${k} ${palette[k]}`}
              className="h-5 flex-1 rounded-sm border"
              style={{ backgroundColor: palette[k], borderColor: palette.border }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

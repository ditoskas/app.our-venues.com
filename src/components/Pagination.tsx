"use client";

import { useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight } from "lucide-react";

// Page size for client-side paged lists.
export const PAGE_SIZE = 20;

// "1–20 of 45" + previous / page numbers / next. Page numbers show the first,
// the last and the two around the current page, with "…" for gaps. Renders
// nothing when everything fits on one page.
export default function Pagination({
  page,
  pageCount,
  total,
  pageSize = PAGE_SIZE,
  onChange,
}: {
  page: number;
  pageCount: number;
  total: number;
  pageSize?: number;
  onChange: (page: number) => void;
}) {
  const t = useTranslations("common.pagination");
  if (pageCount <= 1) return null;

  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  const shown = [...new Set([1, page - 1, page, page + 1, pageCount])]
    .filter((p) => p >= 1 && p <= pageCount)
    .sort((a, b) => a - b);

  const btn =
    "flex h-9 min-w-9 items-center justify-center rounded-md border px-2 text-sm transition-colors disabled:opacity-40";

  return (
    <nav aria-label={t("label")} className="mt-6 flex flex-wrap items-center justify-between gap-3">
      <p className="text-xs text-muted">{t("range", { from, to, total })}</p>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onChange(page - 1)}
          disabled={page === 1}
          aria-label={t("previous")}
          className={`${btn} border-border text-muted hover:text-foreground`}
        >
          <ChevronLeft size={16} />
        </button>
        {shown.map((p, i) => (
          <span key={p} className="flex items-center gap-1">
            {i > 0 && p - shown[i - 1] > 1 && <span className="px-1 text-muted">…</span>}
            <button
              type="button"
              onClick={() => onChange(p)}
              aria-current={p === page ? "page" : undefined}
              className={`${btn} ${
                p === page ? "border-accent bg-accent-soft/50 text-accent-dark" : "border-border text-muted hover:text-foreground"
              }`}
            >
              {p}
            </button>
          </span>
        ))}
        <button
          type="button"
          onClick={() => onChange(page + 1)}
          disabled={page === pageCount}
          aria-label={t("next")}
          className={`${btn} border-border text-muted hover:text-foreground`}
        >
          <ChevronRight size={16} />
        </button>
      </div>
    </nav>
  );
}

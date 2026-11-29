"use client";

import { useTranslations } from "next-intl";
import { Archive, Download, Loader2, TriangleAlert } from "lucide-react";
import type { ArchiveInfo } from "@/lib/archive";

// The archive zip, streamed by GET /api/celebrations/[id]/archive. A plain
// <a download>: it's an API route, not a localized page.
export function ArchiveDownloadLink({ celebrationId, iconOnly = false }: { celebrationId: string; iconOnly?: boolean }) {
  const t = useTranslations("celebrations.archive");
  return (
    <a
      href={`/api/celebrations/${celebrationId}/archive`}
      download
      title={t("download")}
      aria-label={t("download")}
      className={
        iconOnly
          ? "text-muted transition-colors hover:text-accent-dark"
          : "inline-flex items-center gap-1.5 rounded-md bg-accent-dark px-3 py-1.5 text-sm text-white transition-opacity hover:opacity-90"
      }
    >
      <Download size={iconOnly ? 16 : 14} />
      {!iconOnly && t("download")}
    </a>
  );
}

// One line describing the archive state; nothing when not archived.
export function ArchiveStatusText({ info }: { info: ArchiveInfo }) {
  const t = useTranslations("celebrations.archive");
  switch (info.status) {
    case "pending":
      return (
        <span className="inline-flex items-center gap-1 text-xs text-amber-700">
          <Loader2 size={11} className="animate-spin" />
          {t("pending")}
        </span>
      );
    case "failed":
      return (
        <span className="inline-flex items-center gap-1 text-xs text-red-600" title={info.error}>
          <TriangleAlert size={11} />
          {t("failed")}
        </span>
      );
    case "archived":
      return (
        <span className="inline-flex items-center gap-1 text-xs text-accent-dark">
          <Archive size={11} />
          {t("archived", { date: info.archivedOn ?? "", deletesOn: info.deletesOn ?? "" })}
        </span>
      );
    case "purged":
      return (
        <span className="inline-flex items-center gap-1 text-xs text-muted">
          <Archive size={11} />
          {t("purged", { date: info.archivedOn ?? "" })}
        </span>
      );
    default:
      return null;
  }
}

// View page: shown above the tabs of a locked celebration.
export function ArchiveBanner({ celebrationId, info }: { celebrationId: string; info: ArchiveInfo }) {
  const t = useTranslations("celebrations.archive");
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-accent-soft/30 px-4 py-3 text-sm">
      <div className="flex flex-col gap-1">
        <span className="font-medium text-foreground">{t("readOnly")}</span>
        <ArchiveStatusText info={info} />
        {info.status === "failed" && info.error && (
          <span className="text-xs text-muted">{info.error}</span>
        )}
      </div>
      {info.status === "archived" && (
        <span className="flex items-center gap-3">
          {info.sizeMB && <span className="text-xs text-muted">{info.sizeMB} MB</span>}
          <ArchiveDownloadLink celebrationId={celebrationId} />
        </span>
      )}
    </div>
  );
}

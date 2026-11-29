import { archiveStatus, type ArchiveStatus, type Celebration } from "./celebrations";

// Archive status as shown in the admin (list badge, view-page banner),
// computed on the server so dates render the same on server and client.
// Retention must match the worker's ARCHIVE_RETENTION_DAYS (default 30).
export interface ArchiveInfo {
  status: ArchiveStatus;
  archivedOn?: string; // dd/mm/yyyy
  deletesOn?: string; // dd/mm/yyyy — when the worker deletes files + zip
  sizeMB?: string;
  error?: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function retentionDays(): number {
  const n = Number(process.env.ARCHIVE_RETENTION_DAYS);
  return Number.isInteger(n) && n > 0 ? n : 30;
}

function formatDate(date: Date): string {
  return date.toLocaleDateString("en-GB", { timeZone: "Europe/Athens" });
}

export function archiveInfo(celebration: Celebration): ArchiveInfo {
  const status = archiveStatus(celebration);
  const { archivedAt, archiveSizeBytes } = celebration;
  return {
    status,
    archivedOn: archivedAt ? formatDate(archivedAt) : undefined,
    deletesOn: archivedAt ? formatDate(new Date(archivedAt.getTime() + retentionDays() * DAY_MS)) : undefined,
    sizeMB: archiveSizeBytes !== undefined ? (archiveSizeBytes / 1024 / 1024).toFixed(1) : undefined,
    error: status === "failed" ? celebration.archiveError : undefined,
  };
}

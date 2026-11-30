import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { deleteObjects, deletePrefix, getObject, listObjects, putObject } from "./s3";
import { BYTES_PER_MB, getProfessionalById, storageQuotaMB } from "./professionals";
import { getCelebrationById } from "./celebrations";

// Every uploaded file lives in the S3 bucket (see lib/s3.ts), keyed under
// `professionals/<professionalId>/...` — the same layout the old UPLOADS_DIR
// folder tree used. Only the filename is stored on the Mongo document; the
// key prefix carries the rest. Everything under one professional's prefix
// counts toward that professional's storage quota; a celebration can also
// have its own cap (Celebration.storageQuotaMB) on top. Both are enforced,
// so a celebration never exceeds its cap AND the professional's real total
// never exceeds theirs, however the per-celebration caps add up.

const EXT_BY_MIME: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/svg+xml": ".svg",
};

export const MIME_BY_EXT: Record<string, string> = Object.fromEntries(
  Object.entries(EXT_BY_MIME).map(([mime, ext]) => [ext, mime])
);

// Content-Type for a stored file, from its extension. Case-insensitive and
// knows ".jpeg": phone uploads kept their own names (IMG_1234.JPG) before
// lib/images.ts normalised them, and those were served as octet-stream.
export function contentTypeFor(extOrFilename: string): string {
  const ext = path.extname(`x${extOrFilename.startsWith(".") ? "" : "."}${extOrFilename}`).toLowerCase();
  return MIME_BY_EXT[ext === ".jpeg" ? ".jpg" : ext] ?? "application/octet-stream";
}

// ---------------------------------------------------------------------------
// Keys
// ---------------------------------------------------------------------------

function professionalPrefix(professionalId: string): string {
  return `professionals/${professionalId}/`;
}

export function professionalImagesPrefix(professionalId: string): string {
  return `${professionalPrefix(professionalId)}images/`;
}

function celebrationPrefix(professionalId: string, celebrationId: string): string {
  return `${professionalPrefix(professionalId)}celebrations/${celebrationId}/`;
}

export function celebrationTimelinePrefix(professionalId: string, celebrationId: string): string {
  return `${celebrationPrefix(professionalId, celebrationId)}timeline/`;
}

// A celebration's own single-image fields (hero background, invitation).
export function celebrationImagesPrefix(professionalId: string, celebrationId: string): string {
  return `${celebrationPrefix(professionalId, celebrationId)}images/`;
}

export function celebrationLiveEventsPrefix(professionalId: string, celebrationId: string): string {
  return `${celebrationPrefix(professionalId, celebrationId)}live-events/`;
}

function extensionFor(file: File): string {
  return path.extname(file.name) || EXT_BY_MIME[file.type] || "";
}

// ---------------------------------------------------------------------------
// Storage quota
// ---------------------------------------------------------------------------

// `scope` says which limit was hit: the professional's total, or the
// celebration's own cap (the numbers are then the celebration's).
export type StorageQuotaScope = "professional" | "celebration";

export class StorageQuotaExceededError extends Error {
  constructor(
    public readonly usedBytes: number,
    public readonly quotaBytes: number,
    public readonly incomingBytes: number,
    public readonly scope: StorageQuotaScope = "professional"
  ) {
    super(
      `Storage quota exceeded: ${usedBytes} used + ${incomingBytes} incoming > ${quotaBytes} allowed`
    );
    this.name = "StorageQuotaExceededError";
  }
}

export interface StorageUsage {
  usedBytes: number;
  quotaBytes: number;
}

// One pending upload. `replacesPrefix` is a full key prefix of whatever the
// upload will replace (e.g. the old "logo." file), so that object's size is
// credited back instead of counted twice.
export interface PendingUpload {
  size: number;
  replacesPrefix?: string;
}

type StoredObject = { Key?: string; Size?: number };

function sumSizes(objects: StoredObject[]): number {
  return objects.reduce((sum, o) => sum + (o.Size ?? 0), 0);
}

async function professionalObjects(
  professionalId: string,
  excludePrefixes: string[] = []
): Promise<StoredObject[]> {
  const objects = await listObjects(professionalPrefix(professionalId));
  return objects.filter((o) => !excludePrefixes.some((p) => o.Key?.startsWith(p)));
}

async function usedBytesFor(professionalId: string): Promise<number> {
  return sumSizes(await professionalObjects(professionalId));
}

// Usage is computed from the bucket itself (sum of object sizes under the
// professional's prefix) rather than a counter on the Mongo document, so it
// can never drift from what's actually stored.
export async function getStorageUsage(professionalId: string): Promise<StorageUsage> {
  const professional = await getProfessionalById(professionalId);
  const quotaMB = professional ? storageQuotaMB(professional) : 0;
  return {
    usedBytes: await usedBytesFor(professionalId),
    quotaBytes: quotaMB * BYTES_PER_MB,
  };
}

// One professional's usage, split per celebration, all from a single bucket
// listing. `byCelebration` only has celebrations that actually have files.
export interface StorageBreakdown extends StorageUsage {
  byCelebration: Record<string, number>;
}

export async function getStorageBreakdown(professionalId: string): Promise<StorageBreakdown> {
  const [professional, objects] = await Promise.all([
    getProfessionalById(professionalId),
    professionalObjects(professionalId),
  ]);
  const celebrationsPrefix = `${professionalPrefix(professionalId)}celebrations/`;
  const byCelebration: Record<string, number> = {};
  for (const o of objects) {
    if (!o.Key?.startsWith(celebrationsPrefix)) continue;
    const celebrationId = o.Key.slice(celebrationsPrefix.length).split("/")[0];
    if (celebrationId) {
      byCelebration[celebrationId] = (byCelebration[celebrationId] ?? 0) + (o.Size ?? 0);
    }
  }
  return {
    usedBytes: sumSizes(objects),
    quotaBytes: (professional ? storageQuotaMB(professional) : 0) * BYTES_PER_MB,
    byCelebration,
  };
}

// Throws StorageQuotaExceededError if the uploads wouldn't fit. Called by
// every save* function below; actions that save several files in one submit
// (Celebration Info: hero background + invitation) also call it up front
// with all of them, so nothing is written if the combined size doesn't fit.
// With `celebrationId` (every celebration file), the celebration's own cap
// is checked first, then the professional's total: both must fit.
export async function assertStorageQuota(
  professionalId: string,
  uploads: PendingUpload[],
  celebrationId?: string
): Promise<void> {
  const incomingBytes = uploads.reduce((sum, u) => sum + u.size, 0);
  if (incomingBytes === 0) return;

  const replaced = uploads.map((u) => u.replacesPrefix).filter((p): p is string => !!p);
  const [professional, celebration, objects] = await Promise.all([
    getProfessionalById(professionalId),
    celebrationId ? getCelebrationById(celebrationId) : Promise.resolve(null),
    professionalObjects(professionalId, replaced),
  ]);

  if (celebrationId && celebration?.storageQuotaMB !== undefined) {
    const prefix = celebrationPrefix(professionalId, celebrationId);
    const usedBytes = sumSizes(objects.filter((o) => o.Key?.startsWith(prefix)));
    const quotaBytes = celebration.storageQuotaMB * BYTES_PER_MB;
    if (usedBytes + incomingBytes > quotaBytes) {
      throw new StorageQuotaExceededError(usedBytes, quotaBytes, incomingBytes, "celebration");
    }
  }

  const quotaBytes = professional ? storageQuotaMB(professional) * BYTES_PER_MB : 0;
  const usedBytes = sumSizes(objects);
  if (usedBytes + incomingBytes > quotaBytes) {
    throw new StorageQuotaExceededError(usedBytes, quotaBytes, incomingBytes);
  }
}

// Replacement prefixes for the fixed-name single-image fields, for callers
// that pre-check several uploads together via assertStorageQuota().
export function heroBackgroundUpload(
  professionalId: string,
  celebrationId: string,
  file: File
): PendingUpload {
  return {
    size: file.size,
    replacesPrefix: `${celebrationImagesPrefix(professionalId, celebrationId)}hero-background.`,
  };
}

export function invitationUpload(
  professionalId: string,
  celebrationId: string,
  file: File
): PendingUpload {
  return {
    size: file.size,
    replacesPrefix: `${celebrationImagesPrefix(professionalId, celebrationId)}invitation.`,
  };
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

async function deleteByPrefix(prefix: string): Promise<void> {
  const existing = await listObjects(prefix);
  await deleteObjects(existing.map((o) => o.Key!).filter(Boolean));
}

// Writes a fixed-name single file (logo, hero background, invitation): the
// extension can change between uploads (PNG → JPG), so any existing
// "<baseName>.*" is removed — after the new one is written, so a failed
// upload never leaves the field without a file.
async function saveFixedName(
  professionalId: string,
  dirPrefix: string,
  baseName: string,
  file: File,
  celebrationId?: string
): Promise<string> {
  const replacesPrefix = `${dirPrefix}${baseName}.`;
  await assertStorageQuota(professionalId, [{ size: file.size, replacesPrefix }], celebrationId);

  const filename = `${baseName}${extensionFor(file)}`;
  const key = `${dirPrefix}${filename}`;
  const stale = (await listObjects(replacesPrefix)).map((o) => o.Key!).filter((k) => k && k !== key);

  await putObject(key, Buffer.from(await file.arrayBuffer()), file.type || undefined);
  await deleteObjects(stale);
  return filename;
}

// Writes a list-item file under a random name (timeline, live events), so
// multiple files coexist under the same prefix.
async function saveRandomName(
  professionalId: string,
  celebrationId: string,
  dirPrefix: string,
  file: File,
  replacesFilename?: string
): Promise<string> {
  await assertStorageQuota(
    professionalId,
    [
      {
        size: file.size,
        ...(replacesFilename ? { replacesPrefix: `${dirPrefix}${replacesFilename}` } : {}),
      },
    ],
    celebrationId
  );

  const filename = `${randomUUID()}${extensionFor(file)}`;
  await putObject(`${dirPrefix}${filename}`, Buffer.from(await file.arrayBuffer()), file.type || undefined);
  return filename;
}

// Seeder variant: copies a local file (e.g. from src/assets/seed/) into the
// bucket. Deliberately not quota-checked — seed data is fixed and tiny.
async function putLocalFile(key: string, sourcePath: string): Promise<void> {
  const buffer = await readFile(sourcePath);
  await putObject(key, buffer, MIME_BY_EXT[path.extname(sourcePath).toLowerCase()]);
}

// ---------------------------------------------------------------------------
// Professional logo
// ---------------------------------------------------------------------------

export async function saveProfessionalLogo(professionalId: string, file: File): Promise<string> {
  return saveFixedName(professionalId, professionalImagesPrefix(professionalId), "logo", file);
}

export async function saveProfessionalLogoFromPath(
  professionalId: string,
  sourcePath: string
): Promise<string> {
  const prefix = professionalImagesPrefix(professionalId);
  await deleteByPrefix(`${prefix}logo.`);
  const filename = `logo${path.extname(sourcePath)}`;
  await putLocalFile(`${prefix}${filename}`, sourcePath);
  return filename;
}

export async function readProfessionalLogo(
  professionalId: string,
  filename: string
): Promise<Buffer> {
  return getObject(`${professionalImagesPrefix(professionalId)}${filename}`);
}

// Removes everything a professional owns (logo + every celebration's files).
export async function deleteProfessionalImages(professionalId: string): Promise<void> {
  await deletePrefix(professionalPrefix(professionalId));
}

// ---------------------------------------------------------------------------
// Celebration timeline images
// ---------------------------------------------------------------------------

// `replacesFilename`: the item's current image when replacing it, so its size
// is credited back in the quota check. The caller deletes the old file only
// after this succeeds.
export async function saveTimelineImage(
  professionalId: string,
  celebrationId: string,
  file: File,
  replacesFilename?: string
): Promise<string> {
  return saveRandomName(
    professionalId,
    celebrationId,
    celebrationTimelinePrefix(professionalId, celebrationId),
    file,
    replacesFilename
  );
}

export async function saveTimelineImageFromPath(
  professionalId: string,
  celebrationId: string,
  sourcePath: string
): Promise<string> {
  const filename = `${randomUUID()}${path.extname(sourcePath)}`;
  await putLocalFile(
    `${celebrationTimelinePrefix(professionalId, celebrationId)}${filename}`,
    sourcePath
  );
  return filename;
}

export async function readTimelineImage(
  professionalId: string,
  celebrationId: string,
  filename: string
): Promise<Buffer> {
  return getObject(`${celebrationTimelinePrefix(professionalId, celebrationId)}${filename}`);
}

export async function deleteTimelineImage(
  professionalId: string,
  celebrationId: string,
  filename: string
): Promise<void> {
  await deleteObjects([`${celebrationTimelinePrefix(professionalId, celebrationId)}${filename}`]);
}

// ---------------------------------------------------------------------------
// Celebration single images (hero background, invitation)
// ---------------------------------------------------------------------------

export async function saveCelebrationHeroBackground(
  professionalId: string,
  celebrationId: string,
  file: File
): Promise<string> {
  return saveFixedName(
    professionalId,
    celebrationImagesPrefix(professionalId, celebrationId),
    "hero-background",
    file,
    celebrationId
  );
}

export async function saveCelebrationInvitation(
  professionalId: string,
  celebrationId: string,
  file: File
): Promise<string> {
  return saveFixedName(
    professionalId,
    celebrationImagesPrefix(professionalId, celebrationId),
    "invitation",
    file,
    celebrationId
  );
}

// Seeder variants of the two fixed-name celebration images above.
async function saveCelebrationImageFromPath(
  professionalId: string,
  celebrationId: string,
  baseName: "hero-background" | "invitation",
  sourcePath: string
): Promise<string> {
  const prefix = celebrationImagesPrefix(professionalId, celebrationId);
  await deleteByPrefix(`${prefix}${baseName}.`);
  const filename = `${baseName}${path.extname(sourcePath)}`;
  await putLocalFile(`${prefix}${filename}`, sourcePath);
  return filename;
}

export async function saveCelebrationHeroBackgroundFromPath(
  professionalId: string,
  celebrationId: string,
  sourcePath: string
): Promise<string> {
  return saveCelebrationImageFromPath(professionalId, celebrationId, "hero-background", sourcePath);
}

export async function saveCelebrationInvitationFromPath(
  professionalId: string,
  celebrationId: string,
  sourcePath: string
): Promise<string> {
  return saveCelebrationImageFromPath(professionalId, celebrationId, "invitation", sourcePath);
}

export async function readCelebrationImage(
  professionalId: string,
  celebrationId: string,
  filename: string
): Promise<Buffer> {
  return getObject(`${celebrationImagesPrefix(professionalId, celebrationId)}${filename}`);
}

// ---------------------------------------------------------------------------
// Celebration live-event photos
// ---------------------------------------------------------------------------

export async function saveLiveEventImage(
  professionalId: string,
  celebrationId: string,
  file: File
): Promise<string> {
  return saveRandomName(
    professionalId,
    celebrationId,
    celebrationLiveEventsPrefix(professionalId, celebrationId),
    file
  );
}

export async function saveLiveEventImageFromPath(
  professionalId: string,
  celebrationId: string,
  sourcePath: string
): Promise<string> {
  const filename = `${randomUUID()}${path.extname(sourcePath)}`;
  await putLocalFile(
    `${celebrationLiveEventsPrefix(professionalId, celebrationId)}${filename}`,
    sourcePath
  );
  return filename;
}

export async function readLiveEventImage(
  professionalId: string,
  celebrationId: string,
  filename: string
): Promise<Buffer> {
  return getObject(`${celebrationLiveEventsPrefix(professionalId, celebrationId)}${filename}`);
}

export async function deleteLiveEventImage(
  professionalId: string,
  celebrationId: string,
  filename: string
): Promise<void> {
  await deleteObjects([`${celebrationLiveEventsPrefix(professionalId, celebrationId)}${filename}`]);
}

// Removes every file a celebration owns in one go — call this when the
// celebration itself is deleted.
export async function deleteCelebrationUploads(
  professionalId: string,
  celebrationId: string
): Promise<void> {
  await deletePrefix(celebrationPrefix(professionalId, celebrationId));
}

// Archive zips live outside the professional's prefix (they never count
// toward the storage quota): archives/<celebrationId>/archive.zip, written by
// the worker (worker.app-our-venues.com). Keep in sync with its StorageKeys.
export function celebrationArchivePrefix(celebrationId: string): string {
  return `archives/${celebrationId}/`;
}

export async function deleteCelebrationArchive(celebrationId: string): Promise<void> {
  await deletePrefix(celebrationArchivePrefix(celebrationId));
}

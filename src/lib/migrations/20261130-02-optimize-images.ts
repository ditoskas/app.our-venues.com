import path from "node:path";
import { ObjectId, type Db } from "mongodb";
import type { Celebration } from "../celebrations";
import type { Professional } from "../professionals";
import { optimizeImage, type ImageKind } from "../images";
import { deleteObjects, getObject, putObject } from "../s3";
import {
  celebrationImagesPrefix,
  celebrationLiveEventsPrefix,
  celebrationTimelinePrefix,
  professionalImagesPrefix,
} from "../uploads";
import type { Migration } from "./index";

// Web-size versions of every image uploaded before lib/images.ts existed:
// hero backgrounds, invitations, timeline and live-event photos, and
// professional logos. Same conversion new uploads get (resize, EXIF rotation,
// metadata stripped, JPEG / PNG-if-transparent).
//
// Runs next to live traffic (migrations don't block boot). When the name
// changes (IMG.JPG / .jpeg / .png → .jpg) it writes the new object first,
// switches the document's filename only if it still points at the old file
// (a conditional update), and only then deletes the old object — if someone
// replaced the image meanwhile, the new object is removed and theirs kept.
// When the name stays the same (already .jpg) the object is overwritten in
// place; only an upload of that same image in the same few seconds could be
// lost, which is acceptable for a one-off run at deploy time.
// Missing files and images with nothing to gain are skipped. Celebrations
// being archived (or archived) are left alone — the worker reads their files.

interface ImageRef {
  dir: string;
  filename: string;
  kind: ImageKind;
  // Points the document at `newName`; false if it no longer points at the
  // old filename (changed meanwhile).
  repoint(newName: string): Promise<boolean>;
}

interface Totals {
  optimized: number;
  kept: number;
  missing: number;
  skippedChanged: number;
  failed: number;
  bytesBefore: number;
  bytesAfter: number;
}

async function optimizeOne(ref: ImageRef, totals: Totals): Promise<void> {
  const oldKey = `${ref.dir}${ref.filename}`;
  let data: Buffer;
  try {
    data = await getObject(oldKey);
  } catch {
    totals.missing++;
    return;
  }

  const optimized = await optimizeImage(data, ref.kind);
  if (!optimized) {
    totals.kept++;
    return;
  }

  const newName = `${path.basename(ref.filename, path.extname(ref.filename))}${optimized.ext}`;
  const newKey = `${ref.dir}${newName}`;
  await putObject(newKey, optimized.data, optimized.contentType);

  if (newKey !== oldKey) {
    if (!(await ref.repoint(newName))) {
      await deleteObjects([newKey]);
      totals.skippedChanged++;
      return;
    }
    await deleteObjects([oldKey]);
  }

  totals.optimized++;
  totals.bytesBefore += data.length;
  totals.bytesAfter += optimized.data.length;
}

function celebrationRefs(db: Db, c: Celebration): ImageRef[] {
  const col = db.collection<Celebration>("Celebrations");
  const _id = c._id;
  const cid = _id.toString();
  const pid = c.professionalId;
  const refs: ImageRef[] = [];

  const fixed = (field: "heroBackgroundFilename" | "invitationFilename", kind: ImageKind) => {
    const filename = c[field];
    if (!filename) return;
    refs.push({
      dir: celebrationImagesPrefix(pid, cid),
      filename,
      kind,
      repoint: async (newName) =>
        (await col.updateOne({ _id, [field]: filename }, { $set: { [field]: newName } })).modifiedCount === 1,
    });
  };
  fixed("heroBackgroundFilename", "heroBackground");
  fixed("invitationFilename", "invitation");

  const listItems = (field: "timeline" | "liveEvents", dir: string, kind: ImageKind) => {
    for (const item of c[field] ?? []) {
      const filename = item.imageFilename;
      if (!filename) continue;
      refs.push({
        dir,
        filename,
        kind,
        repoint: async (newName) =>
          (
            await col.updateOne(
              { _id, [field]: { $elemMatch: { id: item.id, imageFilename: filename } } },
              { $set: { [`${field}.$.imageFilename`]: newName } }
            )
          ).modifiedCount === 1,
      });
    }
  };
  listItems("timeline", celebrationTimelinePrefix(pid, cid), "timeline");
  listItems("liveEvents", celebrationLiveEventsPrefix(pid, cid), "liveEvent");

  return refs;
}

function logoRef(db: Db, p: Professional): ImageRef | null {
  const filename = p.logoFilename;
  if (!filename) return null;
  const col = db.collection<Professional>("Professionals");
  const _id = p._id as ObjectId;
  return {
    dir: professionalImagesPrefix(_id.toString()),
    filename,
    kind: "logo",
    repoint: async (newName) =>
      (await col.updateOne({ _id, logoFilename: filename }, { $set: { logoFilename: newName } })).modifiedCount === 1,
  };
}

const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

export const optimizeImages: Migration = {
  id: "20261130-02-optimize-images",
  description: "Web-size versions of every uploaded image (resize, EXIF rotation, metadata stripped)",
  async up(db: Db) {
    const totals: Totals = {
      optimized: 0,
      kept: 0,
      missing: 0,
      skippedChanged: 0,
      failed: 0,
      bytesBefore: 0,
      bytesAfter: 0,
    };

    const refs: ImageRef[] = [];
    const celebrations = await db
      .collection<Celebration>("Celebrations")
      .find({ archiveRequestedAt: { $exists: false }, archivedAt: { $exists: false } })
      .toArray();
    for (const c of celebrations) refs.push(...celebrationRefs(db, c));
    for (const p of await db.collection<Professional>("Professionals").find({}).toArray()) {
      const ref = logoRef(db, p);
      if (ref) refs.push(ref);
    }

    // One at a time: a few dozen images, and it keeps memory flat.
    for (const ref of refs) {
      try {
        await optimizeOne(ref, totals);
      } catch (err) {
        // One bad file mustn't stop the rest (or mark the migration failed
        // and retry everything on every boot).
        totals.failed++;
        console.error(`[optimize-images] ${ref.dir}${ref.filename}:`, err);
      }
    }

    return (
      `optimized ${totals.optimized} image(s), ${mb(totals.bytesBefore)} → ${mb(totals.bytesAfter)}; ` +
      `kept ${totals.kept}, missing ${totals.missing}, changed meanwhile ${totals.skippedChanged}, failed ${totals.failed}`
    );
  },
};

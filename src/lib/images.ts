import path from "node:path";
import sharp, { type Metadata } from "sharp";

// Web-size versions of uploaded images. Phones produce 5–15 MB photos with
// EXIF (orientation, GPS); the sites only ever show them at a few thousand
// pixels, so every browser upload is converted here before the quota check
// and the S3 write — and lib/migrations/20261130-02-optimize-images.ts does
// the same to images uploaded before this existed.
//
//  - auto-rotated from EXIF, then all metadata dropped (incl. GPS location);
//  - shrunk so the longest side is at most the kind's limit (never enlarged);
//  - JPEG (mozjpeg, q82) — or PNG when the image really has transparency
//    (logos). Not WebP: the invitation is also shared to WhatsApp/Viber and
//    used as the link-preview image, where JPEG is the safe choice.
//  - GIF (may be animated) and SVG are left as they are, and so is anything
//    sharp can't read (the caller's own type checks still apply).

export type ImageKind = "heroBackground" | "invitation" | "timeline" | "liveEvent" | "logo";

const MAX_SIDE: Record<ImageKind, number> = {
  heroBackground: 2560, // full-width cover, sharp on large/retina screens
  invitation: 1600,
  timeline: 1600,
  liveEvent: 1600,
  logo: 800,
};

const JPEG_QUALITY = 82;
const PASSTHROUGH_FORMATS = new Set(["gif", "svg"]);

export interface OptimizedImage {
  data: Buffer;
  ext: ".jpg" | ".png";
  contentType: "image/jpeg" | "image/png";
}

// null = keep the original (unsupported/unreadable format, or the
// re-encoded image wouldn't be meaningfully smaller and needs no resize,
// rotation or metadata stripping).
export async function optimizeImage(input: Buffer, kind: ImageKind): Promise<OptimizedImage | null> {
  let meta: Metadata;
  try {
    meta = await sharp(input).metadata();
  } catch {
    return null;
  }
  if (!meta.format || PASSTHROUGH_FORMATS.has(meta.format) || !meta.width || !meta.height) return null;

  const max = MAX_SIDE[kind];
  // EXIF orientations 5–8 swap width/height once rotated.
  const rotated = (meta.orientation ?? 1) >= 5;
  const width = rotated ? meta.height : meta.width;
  const height = rotated ? meta.width : meta.height;
  const needsResize = Math.max(width, height) > max;
  const needsRotate = (meta.orientation ?? 1) !== 1;
  const hasMetadata = !!(meta.exif || meta.xmp || meta.iptc);

  const transparent = meta.hasAlpha ? !(await sharp(input).stats()).isOpaque : false;

  let pipeline = sharp(input).rotate();
  if (needsResize) pipeline = pipeline.resize({ width: max, height: max, fit: "inside", withoutEnlargement: true });

  const result: OptimizedImage = transparent
    ? {
        data: await pipeline.png({ compressionLevel: 9, adaptiveFiltering: true }).toBuffer(),
        ext: ".png",
        contentType: "image/png",
      }
    : {
        data: await pipeline
          .flatten({ background: "#ffffff" }) // an opaque alpha channel → plain RGB
          .jpeg({ quality: JPEG_QUALITY, mozjpeg: true, progressive: true })
          .toBuffer(),
        ext: ".jpg",
        contentType: "image/jpeg",
      };

  const smaller = result.data.length < input.length * 0.9;
  return needsResize || needsRotate || hasMetadata || smaller ? result : null;
}

// For a browser upload: the optimized image as a new File (name + type
// match the new format), or the original File when there's nothing to gain.
export async function optimizeImageFile(file: File, kind: ImageKind): Promise<File> {
  const optimized = await optimizeImage(Buffer.from(await file.arrayBuffer()), kind);
  if (!optimized) return file;
  const base = path.basename(file.name, path.extname(file.name)) || "image";
  return new File([new Uint8Array(optimized.data)], `${base}${optimized.ext}`, { type: optimized.contentType });
}

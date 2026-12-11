import { promises as fs } from "fs";
import path from "path";
import crypto from "crypto";

/**
 * Server-side store for user-uploaded "My Photos".
 *
 * Files live under <project>/uploads/my-photos/:
 *   {id}.orig       — original bytes (exact upload)
 *   {id}.disp.jpg   — slideshow variant, max 1920px, EXIF-rotated (when sharp can decode)
 *   {id}.thumb.jpg  — grid thumbnail, max 560px wide
 *   index.json      — metadata array (single source of truth for listings)
 *
 * All mutations are serialized through a promise chain so concurrent
 * uploads from the same dev server never corrupt the index.
 */

export interface MyPhotoMeta {
  id: string;
  /** Original file name, sanitized */
  name: string;
  /** Pixel size of the display variant (falls back to original dims) */
  w: number;
  h: number;
  /** Original file size in bytes */
  bytes: number;
  /** Original MIME type */
  mime: string;
  /** ISO timestamp */
  addedAt: string;
}

export interface SaveResult {
  meta?: MyPhotoMeta;
  error?: string;
}

const BASE_DIR = path.join(process.cwd(), "uploads", "my-photos");
const INDEX_FILE = path.join(BASE_DIR, "index.json");

const MAX_FILE_BYTES = 30 * 1024 * 1024; // 30 MB per photo
const MAX_TOTAL_PHOTOS = 500;

const MIME_EXT: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/avif": ".avif",
  "image/heic": ".heic",
  "image/heif": ".heif",
};

/** MIME types a TV browser can render directly without a sharp variant */
const DIRECTLY_RENDERABLE = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]);

// ---------------------------------------------------------------- mutex

let chain: Promise<unknown> = Promise.resolve();
function serialized<T>(fn: () => Promise<T>): Promise<T> {
  const run = chain.then(fn, fn);
  chain = run.catch(() => undefined);
  return run;
}

// ---------------------------------------------------------------- index

async function ensureDir(): Promise<void> {
  await fs.mkdir(BASE_DIR, { recursive: true });
}

async function readIndex(): Promise<MyPhotoMeta[]> {
  try {
    const raw = await fs.readFile(INDEX_FILE, "utf-8");
    const parsed = JSON.parse(raw) as MyPhotoMeta[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeIndex(items: MyPhotoMeta[]): Promise<void> {
  await ensureDir();
  const tmp = INDEX_FILE + ".tmp";
  await fs.writeFile(tmp, JSON.stringify(items, null, 2), "utf-8");
  await fs.rename(tmp, INDEX_FILE);
}

// ---------------------------------------------------------------- helpers

function sanitizeName(raw: string): string {
  const base = (raw || "photo").split(/[\\/]/).pop() ?? "photo";
  const cleaned = base.replace(/[^\w.\- ()\[\]]+/g, "_").trim();
  const trimmed = (cleaned.length ? cleaned : "photo").slice(0, 80);
  return trimmed;
}

function newId(): string {
  return `p${Date.now().toString(36)}${crypto.randomBytes(4).toString("hex")}`;
}

/** Only allow ids we generated, so paths can never escape the store dir */
export function isValidId(id: string): boolean {
  return /^p[a-z0-9]+[a-f0-9]{8}$/.test(id);
}

export function isSupportedMime(mime: string): boolean {
  return Object.prototype.hasOwnProperty.call(MIME_EXT, mime);
}

function origPath(id: string): string {
  return path.join(BASE_DIR, `${id}.orig`);
}
function dispPath(id: string): string {
  return path.join(BASE_DIR, `${id}.disp.jpg`);
}
function thumbPath(id: string): string {
  return path.join(BASE_DIR, `${id}.thumb.jpg`);
}

async function fileExists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------- save

async function processWithSharp(
  buf: Buffer,
  mime: string,
  id: string
): Promise<{ w: number; h: number; hasDisp: boolean } | { error: string }> {
  try {
    const sharp = (await import("sharp")).default;
    const img = sharp(buf, { failOn: "none" });
    const meta = await img.metadata();

    const isGif = mime === "image/gif";
    let w = meta.width ?? 0;
    let h = meta.height ?? 0;

    // Display variant: EXIF-rotated, capped at 1920px — skipped for GIFs
    // so animation survives in the slideshow.
    let hasDisp = false;
    if (!isGif) {
      const disp = img.clone()
        .rotate()
        .resize(1920, 1920, { fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 86, mozjpeg: true });
      const dispInfo = await disp.toFile(dispPath(id));
      w = dispInfo.width ?? w;
      h = dispInfo.height ?? h;
      hasDisp = true;
    }

    // Thumbnail for home-screen tiles
    const thumb = img.clone()
      .rotate()
      .resize(560, 560, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 80, mozjpeg: true });
    await thumb.toFile(thumbPath(id));

    return { w, h, hasDisp };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "image processing failed",
    };
  }
}

export async function saveMyPhoto(file: File): Promise<SaveResult> {
  const name = sanitizeName(file.name || "photo");
  const mime = (file.type || "").toLowerCase();

  if (!isSupportedMime(mime)) {
    return { error: `${name}: unsupported format (${mime || "unknown"})` };
  }
  if (file.size > MAX_FILE_BYTES) {
    return { error: `${name}: larger than 30 MB` };
  }

  const count = (await readIndex()).length;
  if (count >= MAX_TOTAL_PHOTOS) {
    return { error: `gallery is full (max ${MAX_TOTAL_PHOTOS} photos)` };
  }

  const buf = Buffer.from(await file.arrayBuffer());
  if (buf.byteLength === 0) {
    return { error: `${name}: empty file` };
  }

  const id = newId();
  await ensureDir();
  await fs.writeFile(origPath(id), buf);

  const processed = await processWithSharp(buf, mime, id);

  // Formats a TV browser cannot render (e.g. iPhone HEIC) must have a
  // converted display variant — otherwise reject the upload.
  if (!DIRECTLY_RENDERABLE.has(mime) && !(processed && "hasDisp" in processed && processed.hasDisp)) {
    await removeFiles(id);
    const reason =
      processed && "error" in processed
        ? processed.error
        : "format not supported by TV browser";
    return { error: `${name}: ${reason}` };
  }

  const meta: MyPhotoMeta = {
    id,
    name,
    w: processed && "w" in processed ? processed.w : 0,
    h: processed && "h" in processed ? processed.h : 0,
    bytes: buf.byteLength,
    mime,
    addedAt: new Date().toISOString(),
  };

  await serialized(async () => {
    const items = await readIndex();
    items.push(meta);
    await writeIndex(items);
  });

  return { meta };
}

async function removeFiles(id: string): Promise<void> {
  for (const p of [origPath(id), dispPath(id), thumbPath(id)]) {
    try {
      await fs.unlink(p);
    } catch {
      // already gone
    }
  }
}

// ---------------------------------------------------------------- list / delete

export async function listMyPhotos(): Promise<MyPhotoMeta[]> {
  const items = await readIndex();
  return items.sort((a, b) => b.addedAt.localeCompare(a.addedAt));
}

export async function deleteMyPhoto(id: string): Promise<boolean> {
  if (!isValidId(id)) return false;
  let removed = false;
  await serialized(async () => {
    const items = await readIndex();
    const next = items.filter((m) => m.id !== id);
    if (next.length !== items.length) {
      removed = true;
      await writeIndex(next);
    }
  });
  if (removed) await removeFiles(id);
  return removed;
}

export async function clearMyPhotos(): Promise<number> {
  const items = await readIndex();
  await serialized(async () => {
    await writeIndex([]);
  });
  for (const m of items) await removeFiles(m.id);
  return items.length;
}

// ---------------------------------------------------------------- file serving

export interface ServedImage {
  data: Buffer;
  mime: string;
}

/** Best available variant: display JPEG, falling back to the original */
export async function readDisplay(id: string): Promise<ServedImage | null> {
  if (!isValidId(id)) return null;
  const items = await readIndex();
  const meta = items.find((m) => m.id === id);
  if (!meta) return null;

  if (await fileExists(dispPath(id))) {
    return { data: await fs.readFile(dispPath(id)), mime: "image/jpeg" };
  }
  if (await fileExists(origPath(id))) {
    return { data: await fs.readFile(origPath(id)), mime: meta.mime };
  }
  return null;
}

/** Grid thumbnail; falls back to display, then original */
export async function readThumb(id: string): Promise<ServedImage | null> {
  if (!isValidId(id)) return null;
  const items = await readIndex();
  const meta = items.find((m) => m.id === id);
  if (!meta) return null;

  for (const [p, mime] of [
    [thumbPath(id), "image/jpeg"],
    [dispPath(id), "image/jpeg"],
    [origPath(id), meta.mime],
  ] as const) {
    if (await fileExists(p)) {
      return { data: await fs.readFile(p), mime };
    }
  }
  return null;
}

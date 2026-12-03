/**
 * Pure helpers for import metadata (M1). No DOM, no browser APIs, no I/O —
 * unit-tested in tests/metadata.test.ts (Stage 14 rule 8).
 */

export type MediaKind = "photo" | "video" | "audio";
/** Picker tabs are exactly the Stage 06 three — audio never enters the picker. */
export type PickerTab = "all" | "video" | "photo";

/** EXIF tags read for a photo's capture time (FR-2). */
export const EXIF_DATE_TAGS: string[] = ["DateTimeOriginal", "CreateDate"];

const PHOTO_EXT = new Set([
  "jpg", "jpeg", "png", "webp", "gif", "heic", "heif", "avif", "bmp",
]);
const VIDEO_EXT = new Set([
  "mp4", "mov", "m4v", "webm", "mkv", "avi", "3gp", "mts", "m2ts", "wmv",
]);
/** Uploaded music (Stage 08 MediaItem.kind 'audio', FR-3). */
const AUDIO_EXT = new Set([
  "mp3", "wav", "m4a", "aac", "ogg", "oga", "opus", "flac", "aiff", "aif",
]);

/**
 * Classify a picked file. MIME first, file extension as the fallback for
 * browsers that hand us an empty type (FR-1: photos and videos are valid;
 * music uploads as audio from the Music drawer, Stage 05 Flow G).
 */
export function kindFromFile(name: string, mime: string): MediaKind | null {
  if (mime.startsWith("image/")) return "photo";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "audio";
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (PHOTO_EXT.has(ext)) return "photo";
  if (VIDEO_EXT.has(ext)) return "video";
  if (AUDIO_EXT.has(ext)) return "audio";
  return null;
}

/**
 * FR-2 capture-time order: photo EXIF date → video creation date →
 * file modified date as the last fallback. Returns epoch milliseconds.
 */
export function resolveCapturedAt(input: {
  exifDate?: Date | null;
  containerDate?: Date | null;
  lastModified: number;
}): number {
  const fromExif = input.exifDate ? input.exifDate.getTime() : null;
  const fromContainer = input.containerDate ? input.containerDate.getTime() : null;
  return fromExif ?? fromContainer ?? input.lastModified;
}

/** Picker tab filter (Stage 06: tabs for All, Video, Photo). */
export function filterByTab<T extends { kind: MediaKind }>(items: T[], tab: PickerTab): T[] {
  return tab === "all" ? items : items.filter((item) => item.kind === tab);
}

/** 0-100 import progress, clamped; 0 for an empty batch. */
export function progressPercent(done: number, total: number): number {
  if (total <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((done / total) * 100)));
}

/**
 * A safe OPFS file name: keeps a readable tail of the original name plus its
 * extension, strips path separators and other unsafe characters, and prefixes
 * the item id so names never collide (Stage 08: opfsPath per MediaItem).
 */
export function opfsFileName(fileId: string, name: string): string {
  const cleaned = name
    .replace(/[^\w.\- ()]+/g, "_")
    .replace(/^\.+/, "_")
    .trim() || "file";
  const dot = cleaned.lastIndexOf(".");
  const base = dot > 0 ? cleaned.slice(0, dot) : cleaned;
  const ext = dot > 0 ? cleaned.slice(dot) : "";
  return `${fileId}-${base.slice(-60)}${ext.slice(0, 10)}`;
}

/**
 * File probing for import (M1, FR-2): duration, dimensions, audio presence
 * and capture time. Uses exifr for photo EXIF and mediabunny for video
 * containers — both verified against their installed type definitions.
 */
import exifr from "exifr";
import type { Input } from "mediabunny"; // type-only; the value is lazy-loaded below
import {
  EXIF_DATE_TAGS,
  kindFromFile,
  resolveCapturedAt,
  type MediaKind,
} from "./metadata";

export interface ProbedMedia {
  kind: MediaKind;
  /** Seconds; 0 for photos (Stage 08 MediaItem.duration). */
  duration: number;
  width: number;
  height: number;
  hasAudio: boolean;
  /** Epoch ms from EXIF → container date → lastModified (FR-2). */
  capturedAt: number;
}

/** Probe a picked file. Throws for unreadable or unsupported files (Flow J). */
export async function probeFile(file: File): Promise<ProbedMedia> {
  const kind = kindFromFile(file.name, file.type);
  if (!kind) {
    throw new Error(`unsupported file type (${file.type || file.name})`);
  }
  return kind === "photo" ? probePhoto(file) : kind === "audio" ? probeAudio(file) : probeVideo(file);
}

async function probePhoto(file: File): Promise<ProbedMedia> {
  const bitmap = await createImageBitmap(file);
  try {
    const exifDate = await readExifDate(file);
    return {
      kind: "photo",
      duration: 0,
      width: bitmap.width,
      height: bitmap.height,
      hasAudio: false,
      capturedAt: resolveCapturedAt({ exifDate, lastModified: file.lastModified }),
    };
  } finally {
    bitmap.close();
  }
}

async function readExifDate(file: File): Promise<Date | null> {
  try {
    const tags = await exifr.parse(file, { pick: [...EXIF_DATE_TAGS] });
    const value = tags?.DateTimeOriginal ?? tags?.CreateDate ?? null;
    return value instanceof Date ? value : null;
  } catch {
    return null; // photos without EXIF are normal
  }
}

async function probeVideo(file: File): Promise<ProbedMedia> {
  // Lazy-loaded: mediabunny is large and only needed once a video is picked
  // (Stage 10: keep the shell light; verified API from its type definitions).
  const { ALL_FORMATS, BlobSource, Input } = await import("mediabunny");
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
  if (!(await input.canRead())) {
    throw new Error(`unreadable video container (${file.name})`);
  }
  const videoTrack = await input.getPrimaryVideoTrack();
  if (!videoTrack) {
    throw new Error(`no video track (${file.name})`);
  }

  const [width, height, audioTrack, containerDate] = await Promise.all([
    videoTrack.getDisplayWidth(),
    videoTrack.getDisplayHeight(),
    input.getPrimaryAudioTrack(),
    readContainerDate(input),
  ]);
  const metadataDuration = await input.getDurationFromMetadata();
  const duration = metadataDuration ?? (await input.computeDuration());

  return {
    kind: "video",
    duration: Number.isFinite(duration) && duration > 0 ? duration : 0,
    width,
    height,
    hasAudio: audioTrack !== null,
    capturedAt: resolveCapturedAt({ containerDate, lastModified: file.lastModified }),
  };
}

async function readContainerDate(input: Input): Promise<Date | null> {
  try {
    const tags = await input.getMetadataTags();
    return tags.creationTime ?? tags.date ?? null;
  } catch {
    return null; // container without a creation date
  }
}

/** Uploaded music (M5): duration from the container, no picture (Stage 08). */
async function probeAudio(file: File): Promise<ProbedMedia> {
  const { ALL_FORMATS, BlobSource, Input } = await import("mediabunny");
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
  if (!(await input.canRead())) {
    throw new Error(`unreadable audio file (${file.name})`);
  }
  const audioTrack = await input.getPrimaryAudioTrack();
  if (!audioTrack) {
    throw new Error(`no audio track (${file.name})`);
  }
  const metadataDuration = await input.getDurationFromMetadata();
  const duration = metadataDuration ?? (await input.computeDuration());
  return {
    kind: "audio",
    duration: Number.isFinite(duration) && duration > 0 ? duration : 0,
    width: 0,
    height: 0,
    hasAudio: true,
    capturedAt: resolveCapturedAt({ lastModified: file.lastModified }),
  };
}

/**
 * Import pipeline (M1, Stage 09 data-flow step 1): probe the file, copy it
 * to OPFS, generate a thumbnail, write the MediaItem record to IndexedDB.
 * One file at a time so the UI stays responsive; a failure never blocks the
 * rest of the batch (Flow J: say which file failed and continue).
 */
import { nanoid } from "nanoid";
import { opfsFileName } from "./metadata";
import { probeFile } from "./probe";
import { createPhotoThumbnail, createVideoThumbnail } from "./thumbnail";
import { putMedia, putThumbnail, type MediaItem } from "@/storage/db";
import { mediaRelativePath, removeOpfsFile, writeOpfsFile } from "@/storage/opfs";

export async function importFile(file: File): Promise<MediaItem> {
  const id = nanoid();

  // Probe first: never copy a file we cannot read.
  const probed = await probeFile(file);

  const thumbnailKey = probed.kind === "audio" ? "" : `${id}.jpg`;
  const opfsPath = mediaRelativePath(opfsFileName(id, file.name));

  await writeOpfsFile(opfsPath, file);

  try {
    // Thumbnail is best effort — an item without one still imports. Music
    // has no picture (Stage 08: duration 0 photos, audio keeps no still).
    if (probed.kind !== "audio") {
      try {
        const thumb =
          probed.kind === "photo"
            ? await createPhotoThumbnail(file)
            : await createVideoThumbnail(file);
        if (thumb) await putThumbnail(thumbnailKey, thumb);
      } catch {
        // recorded without a thumbnail blob
      }
    }

    const item: MediaItem = {
      id,
      kind: probed.kind,
      name: file.name,
      opfsPath,
      duration: probed.duration,
      width: probed.width,
      height: probed.height,
      hasAudio: probed.hasAudio,
      capturedAt: probed.capturedAt,
      thumbnailKey,
    };
    await putMedia(item);
    return item;
  } catch (error) {
    // The record failed — do not leave a half-imported copy behind.
    await removeOpfsFile(opfsPath);
    throw error;
  }
}

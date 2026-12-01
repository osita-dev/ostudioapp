/**
 * Thumbnail generation for import (M1, Stage 08 MediaItem.thumbnailKey).
 * Best effort: a failed thumbnail never blocks an import — the MediaItem is
 * recorded and its thumbnail blob is simply absent until regeneration.
 * Sizes and timeouts come from src/config.ts (Stage 14 rule 5).
 */
import { config } from "@/config";

/** Draw a scaled JPEG (white background for transparency) to a blob. */
async function scaleToJpeg(
  source: CanvasImageSource,
  naturalWidth: number,
  naturalHeight: number,
): Promise<Blob | null> {
  if (naturalWidth <= 0 || naturalHeight <= 0) return null;
  const width = config.thumbnails.widthPx;
  const height = Math.max(1, Math.round(naturalHeight * (width / naturalWidth)));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(source, 0, 0, width, height);

  return new Promise<Blob | null>((resolve) => {
    canvas.toBlob(
      (blob) => resolve(blob),
      "image/jpeg",
      config.thumbnails.quality,
    );
  });
}

export async function createPhotoThumbnail(file: File): Promise<Blob | null> {
  const bitmap = await createImageBitmap(file);
  try {
    return await scaleToJpeg(bitmap, bitmap.width, bitmap.height);
  } finally {
    bitmap.close();
  }
}

function waitFor(
  target: HTMLVideoElement,
  event: string,
  timeoutMs: number,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error(`video ${event} timed out`));
    }, timeoutMs);
    const onEvent = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error("video decode error"));
    };
    const cleanup = () => {
      clearTimeout(timer);
      target.removeEventListener(event, onEvent);
      target.removeEventListener("error", onError);
    };
    target.addEventListener(event, onEvent);
    target.addEventListener("error", onError);
  });
}

export async function createVideoThumbnail(file: File): Promise<Blob | null> {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";

  try {
    video.src = url;
    const metadata = waitFor(video, "loadedmetadata", config.thumbnails.timeoutMs);
    await metadata;

    // Seek to a representative frame: config value clamped to half the clip.
    const duration = video.duration;
    const target = Number.isFinite(duration) && duration > 0
      ? Math.min(config.thumbnails.videoSeekSec, duration / 2)
      : 0;

    if (Math.abs(video.currentTime - target) > 0.01) {
      const seeked = waitFor(video, "seeked", config.thumbnails.timeoutMs);
      video.currentTime = target;
      await seeked;
    }

    return await scaleToJpeg(video, video.videoWidth, video.videoHeight);
  } catch {
    return null; // best effort — recorded without a thumbnail
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}

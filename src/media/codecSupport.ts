/**
 * Export feature detection (M3, Stage 10: "feature detection first"; Flow J:
 * "browser can't export — explain clearly and what to use instead"). Uses
 * mediabunny's own support checks so the probe matches the encoder that will
 * actually run (Stage 14: check library docs before use). The bitrate arrives
 * as an argument: media is layer 3 and must not import render (layer 4).
 */
import { config } from "@/config";

export interface ExportSupport {
  ok: boolean;
  /** Flow J message when the browser cannot export; null when it can. */
  reason: string | null;
  audioCodec: "aac" | "opus" | null;
}

export async function checkExportSupport(options: {
  width: number;
  height: number;
  fps: number;
  bitrate: number;
}): Promise<ExportSupport> {
  const unsupported = (reason: string): ExportSupport => ({ ok: false, reason, audioCodec: null });

  if (typeof VideoEncoder === "undefined" || typeof AudioEncoder === "undefined") {
    return unsupported("This browser cannot export video (WebCodecs is unavailable). Try Chrome or Edge.");
  }
  if (typeof navigator.storage === "undefined" || !navigator.storage.getDirectory) {
    return unsupported("This browser cannot store exports (OPFS is unavailable). Try Chrome or Edge.");
  }

  // Lazy import: the check only runs when the export sheet opens, so the
  // app's main chunk never carries the encoder library (Stage 10 budget).
  const { canEncodeAudio, canEncodeVideo, Quality } = await import("mediabunny");

  const videoOk = await canEncodeVideo("avc", {
    width: options.width,
    height: options.height,
    frameRate: options.fps,
    quality: new Quality({ bitrate: options.bitrate }),
  });
  if (!videoOk) {
    return unsupported("This browser cannot encode video at these settings. Try 720p, or use Chrome or Edge.");
  }

  const audioOptions = {
    numberOfChannels: 2,
    sampleRate: config.export.audioSampleRate,
    quality: new Quality({ bitrate: config.export.audioBitrateBps }),
  };
  if (await canEncodeAudio("aac", audioOptions)) return { ok: true, reason: null, audioCodec: "aac" };
  if (await canEncodeAudio("opus", audioOptions)) return { ok: true, reason: null, audioCodec: "opus" };
  return unsupported("This browser cannot encode audio for export. Try Chrome or Edge.");
}

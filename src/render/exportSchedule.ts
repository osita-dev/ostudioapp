/**
 * Export schedule maths (M3): the frame walk and the estimated-size row are
 * pure functions so Stage 15 unit tests can pin them down. The estimate uses
 * exactly the bitrates the encoder is given (FR-29), so the sheet's number
 * and the produced file cannot drift apart.
 */
import { config } from "@/config";

/** Total output frames for a duration at `fps` — the last frame starts before the end. */
export function exportFrameCount(durationSec: number, fps: number): number {
  if (!(durationSec > 0) || !(fps > 0)) return 0;
  return Math.ceil(durationSec * fps);
}

/** Timeline time of output frame `index`. */
export function exportFrameTime(index: number, fps: number): number {
  return index / fps;
}

/** Label for a resolution width: "720p", "1080p" — unknown widths get a plain "{w}p". */
export function resolutionLabel(width: number): string {
  const match = config.export.resolutions.find((resolution) => resolution.width === width);
  return match?.label ?? `${width}p`;
}

/** Video bitrate (bps) for the chosen settings; unknown combinations fall back to the default row. */
export function videoBitrateFor(width: number, fps: number): number {
  const table = config.export.videoBitratesBps as Partial<Record<string, number>>;
  return table[`${resolutionLabel(width)}${fps}`] ?? config.export.videoBitratesBps["1080p30"];
}

/** Estimated file size in bytes: (video + audio bitrate) over the whole duration (FR-29). */
export function estimateExportBytes(durationSec: number, width: number, fps: number): number {
  const bitsPerSecond = videoBitrateFor(width, fps) + config.export.audioBitrateBps;
  return Math.round((bitsPerSecond * Math.max(0, durationSec)) / 8);
}

/** "20.2M" — the estimated-size format the reference row shows (screenshot 223755). */
export function formatBytes(bytes: number): string {
  const kilobytes = Math.round(bytes / 1_000);
  if (kilobytes >= 1000) return `${(bytes / 1_000_000).toFixed(1)}M`;
  return `${Math.max(1, kilobytes)}K`;
}

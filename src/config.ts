/**
 * All tunable numbers for O Studio live here (Stage 12: config.ts = ALL tunable numbers).
 * Every value is sourced from the brief; the comment gives the stage/requirement it comes from.
 * Values tagged DEFAULT (Stage 04, Stage 07, Stage 10) are starting values to be tuned
 * on real footage during the Stage 16 iterate loop.
 *
 * No other source file may hard-code these numbers.
 */
export const config = {
  /** Canvas: 9:16 portrait, 1080x1920 at 30 fps (FR-24, FR-29 default). */
  canvas: {
    width: 1080,
    height: 1920,
    fps: 30,
  },

  /** Preview renders at about 405x720 for speed (Stage 10 performance budget, DEFAULT). */
  preview: {
    width: 405,
    height: 720,
  },

  /** Export defaults: 1080x1920 at 30 fps (FR-29, DEFAULT). */
  export: {
    defaultWidth: 1080,
    defaultHeight: 1920,
    defaultFps: 30,
  },

  /**
   * Length options in seconds (FR-4: Auto, 30s, 60s, 1:30, 2:00 with 2:00 as maximum).
   * Short options are added at the top of the list when there is very little footage (FR-6).
   * "Auto" is not a number; the engine represents it as 'auto' (see Project.targetLength).
   */
  length: {
    optionsSeconds: [30, 60, 90, 120],
    shortOptionsSeconds: [10, 15],
    maxSeconds: 120,
  },

  /**
   * Comfortable on-screen time per item type (Stage 07 length fitting, DEFAULT).
   * Photo: min 2s, default 3s, max 5s. Video slice: min 1s, max 8s.
   */
  holds: {
    photo: { min: 2, default: 3, max: 5 },
    video: { min: 1, max: 8 },
  },

  /**
   * Automatic trimming sampling (Stage 07, DEFAULT):
   * sample a tiny frame (~144 px wide) every ~0.33 s, ignore the first and last 1 second.
   */
  analysis: {
    sampleWidthPx: 144,
    sampleIntervalSec: 0.33,
    edgeTrimSec: 1,
  },

  /**
   * Default tempo grid when there is no music (Stage 07 beat detection):
   * energetic 120 BPM, cinematic 70 BPM.
   */
  defaultBpm: {
    energetic: 120,
    cinematic: 70,
  },

  /**
   * Auto-ducking (Stage 07 sound behavior, DEFAULT):
   * music drops to ~25% of its set level when a clip has speech,
   * with ~150 ms attack and ~500 ms release.
   */
  ducking: {
    level: 0.25,
    attackMs: 150,
    releaseMs: 500,
  },

  /**
   * Memory budgets (Stage 10 performance budgets, DEFAULT):
   * no more than 3 video elements alive at once during preview,
   * decode one source clip at a time during export.
   */
  video: {
    previewPoolSize: 3,
    exportConcurrentClips: 1,
  },

  /**
   * Preview playback (M2). Stage 07: "preview runs from an audio clock";
   * Stage 10: video elements follow that clock. syncThresholdMs = how far a
   * video element may drift before it is re-seeked; loadTimeoutMs = a file
   * that cannot be opened within this long reports an error instead of
   * hanging (Stage 15: clear message, never silent); imageCacheSize = photos
   * kept decoded for preview, downscaled to preview size. DEFAULT, tune in
   * the Stage 16 loop.
   */
  playback: {
    syncThresholdMs: 120,
    loadTimeoutMs: 10000,
    imageCacheSize: 12,
  },

  /**
   * Hand-written sample project (M2, Stage 13: "a hand-written Project JSON
   * plays with sound"). It plays until the real builder arrives (M7).
   * maxSlots caps the edit; videoSliceSec is the head slice taken from each
   * clip (inside Stage 07's 1..8 s video range); seed keeps it deterministic.
   */
  sample: {
    maxSlots: 6,
    videoSliceSec: 3,
    seed: 1,
  },

  /**
   * Preset fallback parameters (M2, Stage 10: "presets are pure functions of
   * time"): used when a PresetRef carries no params of its own.
   */
  presets: {
    pushInZoom: 1.12, // photo push-in end scale (Stage 07: photos get a slow push)
    fadeSec: 0.5, // default crossfade length
  },

  /**
   * Import thumbnails (M1, DEFAULT): stored small in IndexedDB next to each
   * MediaItem (Stage 08 thumbnailKey). widthPx caps the width; height keeps
   * the aspect ratio. Videos are seeked this many seconds in (clamped to half
   * the clip) to grab a representative frame. A thumbnail must be produced
   * within timeoutMs or the item is recorded without one (best effort).
   */
  thumbnails: {
    widthPx: 256,
    quality: 0.85,
    videoSeekSec: 1,
    timeoutMs: 5000,
  },

  /**
   * Splash screen (owner-approved addition, not in the 17-stage brief):
   * brand on the warm gradient holds for durationMs, then fades out over
   * fadeMs. Shown on every launch (owner spec, 2026-12-01).
   */
  splash: {
    durationMs: 1500,
    fadeMs: 300,
  },
} as const;

/**
 * Hand-written sample project (M2, Stage 13: "a hand-written Project JSON
 * plays with sound"). A fixed, deterministic edit of whatever the user just
 * imported — videos interleaved with photos so the very first frame already
 * has sound. Since M4 each video starts at its analysed best window (FR-9),
 * falling back to the head slice when there is no analysis. Pure: no DOM,
 * same input and clock always give the identical Project (Stage 15).
 *
 * M7: retired from the import path — batches are built by Engine v1
 * (engine/build.ts) — and kept as the M2 fixture the sample-project tests
 * still pin (Stage 13 M2 done-when stays green).
 */
import { config } from "@/config";
import type { MediaAnalysis, Project, Slot } from "./types";

export interface SampleMediaInput {
  id: string;
  kind: string;
  duration: number;
}

export interface SampleProjectOptions {
  /** Wall-clock stamp for created/updated (default 0 keeps tests deterministic). */
  now?: number;
  /** M4 auto-trim results: each video's best window becomes its trimmed part. */
  analyses?: ReadonlyMap<string, MediaAnalysis>;
  /**
   * M6 Flow A step 4: the length sheet's choice. The sample project carries
   * it on Project.targetLength / fitMode; M7's builder applies it for real.
   */
  length?: { targetLength: number | "auto"; fitMode: Project["fitMode"] };
}

const PROJECT_VERSION = 2; // v2: Phase 2 fields arrive (P2-M2, Stage 08)

function makeSlot(
  index: number,
  media: SampleMediaInput,
  start: number,
  duration: number,
  sourceIn: number,
  sourceOut: number,
): Slot {
  return {
    id: `slot-${index}`,
    mediaId: media.id,
    start,
    duration,
    sourceIn,
    sourceOut,
    locked: false,
    speed: { id: "normal" },
    // Photos breathe with a slow push; video plays as shot (Stage 07).
    camera: { id: media.kind === "photo" ? "push-in" : "none" },
    effect: null,
    transitionOut: { id: "fade" }, // the last slot clears this below
    sfx: null,
    fill: "none",
    sectionRole: null, // P2-M2: planner-owned roles (filled in P2-M4)
    beatRole: null,
  };
}

/**
 * The part of a video this slot plays (M4): the analysis' best window first
 * (FR-9 — the usable part found right after import), capped to the sample
 * slice; without analysis it falls back to the head slice from M2.
 */
function videoTrim(
  item: SampleMediaInput,
  analysis: MediaAnalysis | undefined,
): { sourceIn: number; sourceOut: number } {
  const maxSlice = config.sample.videoSliceSec;
  const window = analysis?.windows[0];
  if (window && window.end > window.start) {
    const sourceIn = Math.min(Math.max(window.start, 0), item.duration);
    const available = Math.min(window.end, item.duration) - sourceIn;
    if (available > 0) {
      return { sourceIn, sourceOut: sourceIn + Math.min(maxSlice, available) };
    }
  }
  return { sourceIn: 0, sourceOut: Math.min(item.duration, maxSlice) };
}

export function buildSampleProject(
  media: SampleMediaInput[],
  options: SampleProjectOptions = {},
): Project {
  const { now = 0, analyses, length } = options;
  const videos = media.filter((item) => item.kind === "video" && item.duration > 0);
  const photos = media.filter((item) => item.kind === "photo");

  // Round-robin, video first: sound from the first frame, photos filling in.
  const order: SampleMediaInput[] = [];
  let videoIndex = 0;
  let photoIndex = 0;
  while (order.length < config.sample.maxSlots && (videoIndex < videos.length || photoIndex < photos.length)) {
    if (videoIndex < videos.length) order.push(videos[videoIndex++]);
    if (order.length >= config.sample.maxSlots) break;
    if (photoIndex < photos.length) order.push(photos[photoIndex++]);
  }

  const slots: Slot[] = [];
  let cursor = 0;
  for (const item of order) {
    const isPhoto = item.kind === "photo";
    if (isPhoto) {
      const duration = config.holds.photo.default;
      slots.push(makeSlot(slots.length, item, cursor, duration, 0, 0));
      cursor += duration;
      continue;
    }
    // Photos have no source timeline (Stage 08: duration 0) — only videos trim.
    const { sourceIn, sourceOut } = videoTrim(item, analyses?.get(item.id));
    const duration = sourceOut - sourceIn;
    if (duration <= 0) continue;
    slots.push(makeSlot(slots.length, item, cursor, duration, sourceIn, sourceOut));
    cursor += duration;
  }
  if (slots.length > 0) slots[slots.length - 1].transitionOut = null;

  return {
    version: PROJECT_VERSION,
    id: "sample",
    name: "Sample edit",
    createdAt: now,
    updatedAt: now,
    canvas: { width: config.canvas.width, height: config.canvas.height, fps: config.canvas.fps },
    seed: config.sample.seed,
    style: "energetic", // Stage 07 default style; built for real in M7
    targetLength: length?.targetLength ?? "auto",
    fitMode: length?.fitMode ?? config.length.defaultFitMode,
    keepOrder: true,
    mediaIds: slots.map((slot) => slot.mediaId),
    slots,
    skippedMediaIds: [],
    mix: { ...config.sound.defaults },
    text: [],
    // Phase 2 fields (P2-M2): defaults the planners fill in later.
    recipeId: "auto",
    resolved: null,
    flavorId: "",
    energy: config.recipes.defaultEnergy,
    sections: [],
    hits: [],
    sfx: [],
    details: {},
  };
}

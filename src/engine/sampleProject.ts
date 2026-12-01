/**
 * Hand-written sample project (M2, Stage 13: "a hand-written Project JSON
 * plays with sound"). A fixed, deterministic edit of whatever the user just
 * imported — videos interleaved with photos so the very first frame already
 * has sound — standing in until the real builder arrives (M7). Pure: no DOM,
 * same input and clock always give the identical Project (Stage 15).
 */
import { config } from "@/config";
import type { Project, Slot } from "./types";

export interface SampleMediaInput {
  id: string;
  kind: string;
  duration: number;
}

const PROJECT_VERSION = 1;

function makeSlot(
  index: number,
  media: SampleMediaInput,
  start: number,
  duration: number,
  sourceOut: number,
): Slot {
  return {
    id: `slot-${index}`,
    mediaId: media.id,
    start,
    duration,
    sourceIn: 0,
    sourceOut,
    locked: false,
    speed: { id: "normal" },
    // Photos breathe with a slow push; video plays as shot (Stage 07).
    camera: { id: media.kind === "photo" ? "push-in" : "none" },
    effect: null,
    transitionOut: { id: "fade" }, // the last slot clears this below
    sfx: null,
    fill: "none",
  };
}

export function buildSampleProject(media: SampleMediaInput[], now = 0): Project {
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
    const duration = isPhoto
      ? config.holds.photo.default
      : Math.min(item.duration, config.sample.videoSliceSec);
    // Photos have no source timeline (Stage 08: duration 0) — only videos trim.
    slots.push(makeSlot(slots.length, item, cursor, duration, isPhoto ? 0 : duration));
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
    targetLength: "auto",
    fitMode: "best",
    keepOrder: true,
    mediaIds: slots.map((slot) => slot.mediaId),
    slots,
    skippedMediaIds: [],
    mix: { ducking: false, balance: 0, muteOriginal: false },
    text: [],
  };
}

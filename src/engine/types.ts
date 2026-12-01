/**
 * Project data-model contract (Stage 08) shared by engine, render, store and
 * storage. TypeScript is the contract for M2; the Zod schemas and migrations
 * arrive with save/load (M11).
 */

/** A preset is data: a name plus the pure function key that renders it. */
export interface PresetRef {
  id: string;
  params?: Record<string, number>;
}

export interface Slot {
  id: string;
  mediaId: string;
  start: number; // timeline position (s)
  duration: number;
  sourceIn: number; // trimmed part of source (s)
  sourceOut: number;
  locked: boolean; // freezes clip, trim and duration only
  speed: PresetRef;
  camera: PresetRef;
  effect: PresetRef | null;
  transitionOut: PresetRef | null;
  sfx: string | null;
  fill: "none" | "blur"; // blurred background for non-9:16 media
}

export interface MixSettings {
  ducking: boolean;
  balance: number; // 0 = original only, 1 = music only
  muteOriginal: boolean; // the double-tick
}

export interface TextItem {
  id: string;
  text: string;
  start: number;
  duration: number;
  animation: PresetRef; // fade up, pop, slide, typewriter
  position: { x: number; y: number };
  fontId: string;
  color: string;
}

export interface Project {
  version: number;
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  canvas: { width: number; height: number; fps: number };
  seed: number;
  style: string;
  targetLength: number | "auto";
  fitMode: "fit" | "reuse" | "stretch" | "best" | "all";
  keepOrder: boolean;
  mediaIds: string[];
  slots: Slot[];
  skippedMediaIds: string[]; // 'pick the best' leftovers
  music?: { mediaId: string; offset: number };
  mix: MixSettings;
  text: TextItem[];
}

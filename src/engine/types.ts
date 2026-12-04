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

/**
 * A style's data (Stage 08). M7 adds `heavyEffectIds` to the brief's shape:
 * `maxHeavyEffectRatio` needs to know which effects count as heavy. Only ids
 * the renderer supports may appear in `allowed` — the energetic lists grow
 * as the effect and sound milestones land.
 */
export interface StylePreset {
  id: string; // 'energetic', 'cinematic'
  label: string;
  defaultBpm: number; // tempo grid when there is no music (Stage 07)
  beatsPerSlot: { normal: [number, number]; onDrop: number };
  allowed: {
    camera: PresetRef[];
    effects: PresetRef[];
    transitions: PresetRef[];
    speed: PresetRef[];
    sfx: Record<string, string>; // transition id -> sound file (M10)
  };
  look: PresetRef[]; // grade, grain, vignette… (rendered in later milestones)
  maxHeavyEffectRatio: number;
  /** Which allowed effects the heavy-effect cap counts (M7 addition). */
  heavyEffectIds: string[];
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

/**
 * One scored sample of a video (Stage 07 rules, Stage 08 data model). Values
 * are RAW metrics, not scores: the normalisation lives in config and
 * `analysis/scoring`, so Stage 16 can retune the scoring from the cached
 * samples without decoding the footage again.
 */
export interface AnalysisSample {
  /** Sample time in seconds (the ~0.33 s grid). */
  t: number;
  /** Variance of a Laplacian over the tiny (~144 px) frame; low = blurry. */
  sharp: number;
  /** Mean luma of the frame, 0..255. */
  luma: number;
  /** Mean absolute difference from the previous sample, 0..255. */
  motion: number;
  /** Loudness of the audio window in dBFS, clamped to -100..0 (-100 = silent). */
  loud: number;
  /** Energy inside the voice band as a fraction of total energy, 0..1. */
  speech: number;
}

/** A scored stretch of a clip; windows are sorted best-first (Stage 07). */
export interface AnalysisWindow {
  start: number;
  end: number;
  score: number;
}

/** A stretch of the clip that likely contains speech (Stage 07 voice band). */
export interface SpeechRange {
  start: number;
  end: number;
}

/** Result of rule-based analysis, cached per media id (Stage 08). */
export interface MediaAnalysis {
  mediaId: string;
  samples: AnalysisSample[];
  /** Best windows first; the next best are shuffle alternatives (Stage 07). */
  windows: AnalysisWindow[];
  speechRanges: SpeechRange[];
  /** Kept for the brief's shape — the track's waveform landed on
   *  BeatMap.peaks instead (one mediaId cannot hold two records, M10). */
  peaks?: number[];
}

/**
 * Result of beat detection for one music file (Stage 08), cached per media
 * id in the analysis store next to MediaAnalysis. Times are seconds from the
 * start of the track; energyCurve is normalised 0..1 for the waveform row.
 */
export interface BeatMap {
  mediaId: string;
  /** Beats per minute after snapping to the steady grid (Stage 07). */
  bpm: number;
  /** Grid beat times across the track (Stage 07: snapped to a steady grid). */
  beats: number[];
  /** Onset times where the energy jumped (kicks isolated by the low-pass). */
  onsets: number[];
  /** Bar starts where the energy rose most against the preceding bars. */
  drops: number[];
  /** Normalised full-band energy at config.beats.curvePointsPerSec. */
  energyCurve: number[];
  /**
   * Waveform peaks at config.sound.peaksPerSec, pooled from the decoded
   * track by the same worker pass (M10, Stage 08 `peaks`). They ride the
   * BeatMap rather than MediaAnalysis because both records share one
   * IndexedDB key (mediaId) — flagged placement call; the data matches the
   * brief's waveform-peaks contract.
   */
  peaks?: number[];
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

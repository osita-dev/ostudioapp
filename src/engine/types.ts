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

/**
 * Phase 2 (addendum Stage 04/08, P2-M2): the six planning semantics a recipe
 * section carries. `role` is the planner's vocabulary; each recipe also keeps
 * a display `label` (P1 — labels live on the recipe rules, not on Section).
 */
export type SectionRole = "hook" | "build" | "peak" | "breathe" | "body" | "outro";

/**
 * The five cut rhythms (addendum Stage 08). `burst` is the one deliberate
 * off-grid exception: 3–8 frame cuts, gated by config.planner.cuts.burst.
 */
export type CutPattern = "steady" | "accelerating" | "burst" | "hold-then-hit" | "drop-cut";

/** What a beat means to the hit planner (addendum Stage 08). */
export type BeatRole = "accent" | "hit" | "drop" | "fill";

/** Which band dominated a detected onset (P2-M7's three-band model). */
export type OnsetBand = "low" | "mid" | "high";

/**
 * One detected onset with its band and tier (P2-M7, owner-CONFIRMED model):
 * `strength` is the dominant band's flux in normalised-curve units (one
 * scale across bands), `tier` ranks it — 1 = bass hit (cuts land here),
 * 2 = strong onset (cuts when the ratio or a promotion allows), 3 = weak
 * or voice-guarded (markers only, never a cut).
 */
export interface OnsetEvent {
  /** Seconds from the start of the track. */
  t: number;
  band: OnsetBand;
  strength: number;
  tier: 1 | 2 | 3;
}

/**
 * One recipe's section rule (Stage 08): a share *range* of total length
 * (the arc planner takes its midpoint — DEFAULT), the cut pattern and beat
 * range inside it, and the share of cuts carrying a hit. `label` is P1's
 * display name for markers (labels live on the recipe rules, not on
 * Section); `minSec` optionally overrides the arc floor (P6).
 */
export interface SectionRule {
  role: SectionRole;
  label: string;
  share: [number, number];
  cutPattern: CutPattern;
  beatsPerCut: [number, number];
  hitDensity: number;
  repeatOnLong?: boolean;
  minSec?: number;
}

/** One recipe's hit type entry (Stage 08): how often and with what sounds. */
export interface HitRule {
  type: HitType;
  weight: number;
  sfxIds: string[];
  heavy: boolean;
}

/**
 * One v1 recipe as pure data (Stage 08). P2-M4 consumes `sections`, `hits`
 * and `fallbackBpm`; P2-M5 fills the catalog and the Auto picker.
 */
export interface Recipe {
  id: string;
  label: string;
  description: string;
  flavors: { id: string; label: string; baseStyleId?: string }[];
  defaultEnergy: number;
  musicRequired: boolean;
  fallbackBpm: number;
  keepOrderDefault: boolean;
  sections: SectionRule[];
  hits: HitRule[];
  look: PresetRef[];
  text: { kinetic: boolean; endCard: boolean };
  /**
   * P2-M7 (owner-CONFIRMED): in hard sections (hook, build, peak and this
   * recipe's body) this is the Tier-1 / Tier-2 share of *chosen* cuts,
   * gated by the section's planned cut count and the energy-scaled minimum
   * gap — Hype 90/10, Promo 75/25, Party 60/40, Fashion 70/30. Absent =
   * a grid-driven recipe: every section cuts on the beat grid with bass
   * only for impacts (Showcase, Cinematic, Slideshow, Event Highlight).
   */
  cutRatio?: [number, number];
  /**
   * P2-M8 (ER-11): this recipe may carry velocity edits — with an arc and a
   * detected drop the builder plays the build section slow, ramps the slot
   * running into the drop and snaps the drop slot (rates: config.velocity).
   * This is the allowance only; the arc's build/peak geometry owns where.
   * Absent = flat speeds only, the Phase 1 rule (only Hype's brief lists
   * velocity edits, addendum line 116).
   */
  velocity?: boolean;
  /**
   * Sound flags (P2-M6 completes the mapping): `sfxEnabled` is the Sound
   * drawer's switch (P2-M10), `crowdLevel` the relative room/crowd presence
   * (audible-crowd recipes sit high; the ambience track itself is LATER).
   * `sfx` overrides the style's transition sounds recipe-wide (addendum
   * Stage 05 sound lines: Party's light pops, Showcase's light whooshes,
   * Fashion's shutter on each cut); `sectionSfx` pins ONE sound to every
   * transition inside a section role (Hype's burst hook = the same shutter
   * on each burst cut, ER-10 CONFIRMED — the transition pool alternates, so
   * a per-transition override could not say "each"). Precedence: section
   * sound, recipe map, style map.
   */
  sound: {
    sfxEnabled: boolean;
    crowdLevel: number;
    sfx?: Record<string, string>;
    sectionSfx?: Partial<Record<SectionRole, string>>;
  };
}

/**
 * The v1 hit registry (addendum M14). `whip` is deliberately absent: the
 * audit resolved whip to a *transition* preset (P2-M4), while glitch serves
 * both as a slot effect and as a hit.
 */
export type HitType = "flash" | "snap-zoom" | "zoom-punch" | "shake" | "glitch" | "freeze";

/** One stretch of the timeline the arc planner produced (Stage 08). */
export interface Section {
  role: SectionRole;
  start: number;
  end: number;
}

/**
 * One one-shot hit event (Stage 08). `intensity` 0..1 scales every envelope,
 * `duration` is the whole event window (attack + decay inside it), and the
 * optional sound id attaches the audio accent the mixer plays (P2-M3).
 */
export interface Hit {
  id: string;
  type: HitType;
  time: number;
  duration: number;
  slotId?: string;
  intensity: number;
  sfxId?: string;
}

/** One sound event on the unified sfx track (Stage 08, P5). */
export interface SfxEvent {
  id: string;
  sfxId: string;
  time: number;
  gain: number;
}

/** The user's Details sheet text (Stage 06/08); all fields optional. */
export interface Details {
  title?: string;
  subtitle?: string;
  cta?: string;
  logoMediaId?: string;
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
  // P2-M2 additions (Stage 08). Nullable: the arc planner fills them in
  // P2-M4; a project built or migrated before the planner carries null.
  sectionRole: SectionRole | null;
  beatRole: BeatRole | null;
}

export interface MixSettings {
  ducking: boolean;
  balance: number; // 0 = original only, 1 = music only
  muteOriginal: boolean; // the double-tick
  /**
   * P2-M10 (Stage 06 "Sound drawer: add a Sound effects switch and volume"):
   * the user's runtime gate over the compiled `project.sfx[]` timeline — off
   * silences effects at preview AND export; `sfxVolume` (0..1) scales them
   * against `config.sound.sfxGain`. The recipe's own `sound.sfxEnabled`
   * stays the build-time flag that puts events on the timeline at all;
   * this switch mutes whatever the recipe placed.
   */
  sfxEnabled: boolean;
  sfxVolume: number;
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
  /**
   * P2-M9: `"plan"` marks an item the text planner derived from Details
   * (addendum "Kinetic text and end card"). Absent = the user's own title
   * from the Text drawer. Rebuilds re-plan the engine's items and keep the
   * user's verbatim — the one place the two sets are told apart.
   */
  origin?: "plan";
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
  /**
   * P2-M7: tiered onsets of the three-band model (empty/absent on BeatMaps
   * cached before it — the builder then falls back to its beat-grid path).
   */
  events?: OnsetEvent[];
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
  // --- Phase 2 additions (addendum Stage 08, P2-M2) ---
  /** The user's Video Type setting: 'auto' or a recipe id. */
  recipeId: string;
  /** What Auto resolved at the last build, with the reason shown in the UI (P4). */
  resolved: { recipeId: string; reason: string } | null;
  /** Recipe flavor id; '' = the recipe's base flavor until flavors land (P2-M5). */
  flavorId: string;
  /** Energy slider 0..100 (P3: 50 under Auto). */
  energy: number;
  /** Arc-planner output; empty until P2-M4 fills it at build. */
  sections: Section[];
  /** One-shot hit events (P2-M2+); empty until the hit planner runs. */
  hits: Hit[];
  /** The unified sound-effects timeline (P5, rendered in P2-M3). */
  sfx: SfxEvent[];
  /** The Details sheet (Stage 06); empty object when untouched. */
  details: Details;
}

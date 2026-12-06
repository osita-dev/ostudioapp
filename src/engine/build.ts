/**
 * Engine v1 builder (M7, Stage 07 "Building slots", Stage 05 Flow A step 6).
 * Pure TypeScript — no DOM, no clock, no unseeded randomness: `now` and
 * `projectId` are inputs, so the Stage 13 M7 done-when holds: the same inputs
 * and seed always give the same Project (verified in tests/build.test.ts).
 *
 * Pipeline: length → beat grid (music phase, or the style's default tempo) →
 * walk items in capture order cutting on the grid inside each item's
 * comfortable range → Stage 07 selection when there are more items than
 * slots → fill per fitMode → seeded per-slot picks → Project.
 *
 * Two parts of the pipeline are exported on their own because they are the
 * Building screen's named steps: "finding best parts" (findBestParts) and
 * "finding beats" (makeGrid). `build(inputs)` and `build(inputs, parts)` are
 * identical when `parts` came from those two functions with the same inputs.
 *
 * M8 (Stage 07 "Shuffle"): the same builder re-runs with a new seed for
 * unlocked slots only — `keepOrder`, `locks` and `shuffleWindows` on the
 * inputs are Flow D's controls (FR-15..19), and one shuffle is one call.
 */
import { config } from "@/config";
import { planArc, sectionAt, storedSections, type ArcPlan } from "./arc";
import { cutPace, videoFloorSec } from "./cutPatterns";
import { buildCutList, cutTiers, leadSec, type CutPoint } from "./cutList";
import { autoSeconds, type LengthChoice } from "./fitting";
import { planHits } from "./hits";
import { autoPick, getRecipe } from "./recipes";
import { createRng, pick, weightedPick, type Rng } from "./random";
import { DEFAULT_STYLE_ID, getStyle } from "./styles";
import { compileSfx } from "./sfx";
import { planText } from "./textPlan";
import type {
  AnalysisWindow,
  BeatMap,
  BeatRole,
  Details,
  Hit,
  MediaAnalysis,
  OnsetEvent,
  PresetRef,
  Project,
  Recipe,
  Slot,
  StylePreset,
} from "./types";

const PROJECT_VERSION = 2; // v2: Phase 2 fields arrive (P2-M2, Stage 08)
const EPS = 1e-6;

/** Six decimals kill float drift so two runs deep-equal. */
export function r6(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

function clamp(value: number, lo: number, hi: number): number {
  return Math.min(Math.max(value, lo), hi);
}

/** A trimmed MediaItem: only the fields the builder needs (Stage 08 shape). */
export interface BuildMediaInput {
  id: string;
  kind: string; // "video" | "photo" (audio never builds)
  duration: number; // source seconds (0 for photos)
  width: number;
  height: number;
}

export interface BuildInputs {
  /** Capture order — Stage 07 places items in the order they were taken. */
  media: BuildMediaInput[];
  length: LengthChoice;
  analyses?: ReadonlyMap<string, MediaAnalysis>;
  /** Flow G: the attached track's beats; null on the first build. */
  beatMap?: BeatMap | null;
  styleId?: string;
  /** Explicit style object; production passes styleId (tests inject synthetic styles). */
  style?: StylePreset;
  seed?: number;
  now?: number;
  projectId?: string;
  /** M8 FR-18: true keeps capture order; false permutes the unlocked clips with the seed. */
  keepOrder?: boolean;
  /** M8 FR-16/17: locked slots by slot index — clip, trim and duration frozen. */
  locks?: ReadonlyMap<number, LockedSlot>;
  /**
   * M8 (Stage 07 "Shuffle"): pick each unlocked slot's window from the stored
   * analysis alternatives with the seed, instead of cycling them by use.
   */
  shuffleWindows?: boolean;
  /**
   * P2-M5 (ER-1): the user's Video Type setting — undefined = Phase 1's
   * no-recipe build, "auto" = the ER-2 hint picker, a recipe id = that
   * recipe (unknown ids fall back to the no-recipe behavior). `recipe`
   * below stays the explicit-object path (P2-M4 tests, draft restore) and
   * always wins over the setting.
   */
  recipeId?: string;
  /**
   * P2-M4: an explicit recipe object, bypassing the recipeId setting.
   * Absent the builder behaves exactly as Phase 1 did when recipeId is
   * also absent: no sections, no hits, style pacing.
   */
  recipe?: Recipe;
  /** P3: Energy 0..100; defaults to the recipe's (or config). */
  energy?: number;
  flavorId?: string;
  /** Why this recipe (P4 `resolved.reason`); "explicit" by default. */
  recipeReason?: string;
  /**
   * P2-M9 (Stage 09 step 1/6): the user's Details sheet rides along so the
   * text planner can place kinetic words and the end card on EVERY build —
   * shuffle / style / re-snap re-plan from here. Absent or empty = the
   * planner places nothing: "If Details are empty, no text is placed".
   */
  details?: Details;
}

/**
 * What a lock pins (Stage 08 `Slot.locked`, Stage 07 "A locked slot keeps its
 * clip, trimmed part and duration"). Effect, transition and camera around it
 * may still change (FR-17).
 */
export interface LockedSlot {
  mediaId: string;
  sourceIn: number;
  sourceOut: number;
  duration: number;
  speed: PresetRef;
}

/** The tempo grid every cut snaps to (Stage 07: "cut points snap to the beat grid"). */
export interface BeatGrid {
  bpm: number;
  beatSec: number;
  /** Grid phase, shifted into (-beatSec, 0] so beats march with the music. */
  origin: number;
  /** Grid points inside [0, target]. */
  beats: number[];
  /** Drop beats inside [0, target]; empty without music. */
  drops: number[];
}

/** What the Building screen's first two steps hand back (build recomputes them if omitted). */
export interface BuildParts {
  windows: ReadonlyMap<string, AnalysisWindow>;
  grid: BeatGrid;
}

interface Placement {
  item: BuildMediaInput;
  /** 1 = first use of this item; later instances may use alternative windows. */
  instance: number;
  duration: number;
  window: AnalysisWindow | null; // video source part; photos have none
  speed: PresetRef;
  /** M8: this placement came from a lock pin — its duration never changes. */
  locked?: boolean;
  /** M8: pinned source part, written to the slot verbatim. */
  pinned?: { sourceIn: number; sourceOut: number };
}

/** Stage 13 M7: "auto" resolves through the same fitting rule the sheet shows. */
export function resolveTargetLength(media: BuildMediaInput[], length: LengthChoice): number {
  return length.targetLength === "auto" ? autoSeconds(media) : length.targetLength;
}

/**
 * "Finding best parts" (Stage 07): each video's highest-scoring window,
 * falling back to the whole clip when there is no analysis. Photos have no
 * source timeline, so they get no entry.
 */
export function findBestParts(
  media: readonly BuildMediaInput[],
  analyses?: ReadonlyMap<string, MediaAnalysis>,
): Map<string, AnalysisWindow> {
  const windows = new Map<string, AnalysisWindow>();
  for (const item of media) {
    if (item.kind !== "video" || item.duration <= 0) continue;
    const best = analyses?.get(item.id)?.windows[0];
    const start = best ? clamp(r6(best.start), 0, item.duration) : 0;
    const end = best ? clamp(r6(best.end), 0, item.duration) : item.duration;
    windows.set(
      item.id,
      end > start ? { start, end, score: best ? best.score : 0 } : { start: 0, end: item.duration, score: 0 },
    );
  }
  return windows;
}

/**
 * "Finding beats" (Stage 07): with music, snap the track's BPM grid to its
 * first beat and back-shift the phase into (-beatSec, 0]; without music use
 * the recipe's fallback tempo when one is given (Stage 07: "with no music,
 * use the recipe's fallback tempo"), else the style's default (energetic
 * 120 BPM). The grid keeps marching past the end of the track so a longer
 * edit stays on-beat.
 */
export function makeGrid(
  style: StylePreset,
  target: number,
  beatMap?: BeatMap | null,
  fallbackBpm?: number,
): BeatGrid {
  const music = beatMap && beatMap.beats.length > 0 ? beatMap : null;
  const bpm = music ? music.bpm : fallbackBpm ?? style.defaultBpm;
  const beatSec = 60 / bpm;
  let origin = 0;
  if (music) {
    const first = music.beats[0] as number;
    const phase = first - Math.floor(first / beatSec) * beatSec; // [0, beatSec)
    origin = phase <= EPS ? 0 : phase - beatSec; // (-beatSec, 0]
  }
  const beats: number[] = [];
  const firstN = Math.ceil(-origin / beatSec - EPS);
  for (let n = firstN; ; n += 1) {
    const t = origin + n * beatSec;
    if (t > target + EPS) break;
    beats.push(r6(Math.max(t, 0)));
  }
  const drops = music ? music.drops.filter((d) => d >= -EPS && d <= target + EPS).map(r6) : [];
  return { bpm, beatSec, origin, beats, drops };
}

/**
 * P2-M5: what the user's Video Type setting resolves to for one build.
 * Shared by `buildProject` and the store's grid step (appStore.runBuild) so
 * the pre-built beat grid and the builder agree on recipe, flavor and
 * style — otherwise `parts.grid` would silently drop the recipe's
 * fallback BPM. Resolution order:
 *
 * 1. `inputs.recipe` — an explicit object (P2-M4 tests, draft restore)
 *    always wins; reason is `recipeReason` or "explicit".
 * 2. `recipeId: "auto"` — the ER-2 hint picker; the reason is the hint
 *    that matched ("mostly photos", "fast music", …), stored P4-style on
 *    `project.resolved`. Empty media resolves nothing (Flow J).
 * 3. `recipeId: <id>` — that recipe when it exists, reason "explicit".
 * 4. Absent or unknown id — no recipe: Phase 1 behavior, unchanged.
 */
export interface RecipeSetup {
  recipe: Recipe | null;
  reason: string;
  flavor: Recipe["flavors"][number] | null;
  /** The flavor's base style (null = caller's own default). */
  styleId: string | null;
}

export function recipeSetup(inputs: BuildInputs): RecipeSetup {
  const none: RecipeSetup = { recipe: null, reason: "explicit", flavor: null, styleId: null };
  const withRecipe = (recipe: Recipe, reason: string): RecipeSetup => {
    // An unknown flavorId falls back to the recipe's first flavor (DEFAULT).
    const flavor =
      recipe.flavors.find((f) => f.id === inputs.flavorId) ?? recipe.flavors[0] ?? null;
    return { recipe, reason, flavor, styleId: flavor?.baseStyleId ?? null };
  };
  if (inputs.recipe) return withRecipe(inputs.recipe, inputs.recipeReason ?? "explicit");
  if (inputs.recipeId === "auto") {
    const picked = autoPick(inputs.media, inputs.beatMap ?? null);
    return picked ? withRecipe(picked.recipe, picked.reason) : none;
  }
  if (inputs.recipeId) {
    const recipe = getRecipe(inputs.recipeId);
    if (recipe) return withRecipe(recipe, "explicit");
  }
  return none;
}

/**
 * The built edit: one slot per placement, every cut on the beat grid inside
 * the item's comfortable range, style choices from the seeded generator
 * (Stage 07 rules: no transition twice in a row, heavy effects capped).
 */
export function buildProject(inputs: BuildInputs, parts?: BuildParts): Project {
  // P2-M5: resolve the Video Type first — the flavor picks the style below.
  const setup = recipeSetup(inputs);
  const recipe = setup.recipe;
  const style =
    inputs.style ?? getStyle(inputs.styleId ?? setup.styleId ?? DEFAULT_STYLE_ID);
  const seed = inputs.seed ?? config.build.defaultSeed;
  const rng = createRng(seed);
  const target = resolveTargetLength(inputs.media, inputs.length);
  const fitMode = inputs.length.fitMode;

  const items = inputs.media.filter((item) => item.kind === "video" || item.kind === "photo");
  const windows = parts?.windows ?? findBestParts(items, inputs.analyses);
  const grid = parts?.grid ?? makeGrid(style, target, inputs.beatMap ?? null, recipe?.fallbackBpm);

  // P2-M4: with a recipe, the arc planner lays the sections down before any
  // slot exists (Stage 09 steps 1-3); without one nothing changes (Phase 1).
  const energy = inputs.energy ?? recipe?.defaultEnergy ?? config.recipes.defaultEnergy;
  const arc: ArcPlan | null = recipe
    ? planArc({ recipe, duration: target, energy, drop: grid.drops[0] ?? null, grid })
    : null;

  // P2-M7 cut mode: with a recipe, an arc plan AND tiered onsets the slots
  // become cut-defined (§3) — the cut list is derived first and the walk,
  // fill and remap below are replaced by media assignment. The gate keeps
  // every legacy BeatMap (no `events`) and every no-music build on the
  // Phase 1 / P2-M4 path unchanged.
  const events: OnsetEvent[] = inputs.beatMap?.events ?? [];
  const cutMode = recipe !== null && arc !== null && events.length > 0;
  const cuts: CutPoint[] =
    cutMode && recipe !== null && arc !== null
      ? buildCutList({ sections: arc.sections, target, grid, events, recipe, energy, drop: arc.drop })
      : [];

  // Stage 07: the number of slots comes from length divided by pacing
  // (the style's average beats per slot × the beat length); cut mode aims
  // from the cuts available in [0, target] (§5: planCount from the cuts).
  const [minBeats, maxBeats] = style.beatsPerSlot.normal;
  const avgBeats = (minBeats + maxBeats) / 2;
  const planCount = cutMode
    ? Math.max(1, cuts.length + 1)
    : Math.max(1, Math.round(target / (avgBeats * grid.beatSec)));

  // Selection: Stage 07 "more items than slots: keep the highest-scoring
  // items". Photos are never scored, so stable ties keep capture order.
  // "all" (FR-8) uses everything, even past the target.
  let selected = items;
  if (items.length > planCount && fitMode !== "all") {
    const ranked = items.map((item, index) => ({
      item,
      index,
      score: itemScore(item, inputs.analyses),
    }));
    ranked.sort((a, b) => b.score - a.score || a.index - b.index);
    const kept = new Set(ranked.slice(0, planCount).map((r) => r.item.id));
    // Placed in capture order, not score order (Stage 07).
    selected = items.filter((item) => kept.has(item.id));
  }

  const ctx: PlaceCtx = {
    style,
    grid,
    rng,
    fitMode,
    target,
    windows,
    analyses: inputs.analyses,
    minBeats,
    maxBeats,
    shuffleWindows: inputs.shuffleWindows === true,
    arc,
    cutProgress: new Map(),
  };

  // M8 (Stage 07 "Shuffle") — the controls both placement paths share:
  // locked slots keep their clip, trimmed part and their position (FR-16/18).
  const locks = inputs.locks ?? new Map<number, LockedSlot>();
  // FR-18 default stays capture order; a recipe's own default (Stage 05
  // "capture order by default" for Party/Event/Showcase/Slideshow) wins
  // when the input says nothing — Hype and friends randomize (P2-M5).
  const keepOrder = inputs.keepOrder ?? recipe?.keepOrderDefault ?? true;

  // P2-M7: cut mode replaces walk + fill + remap with media assignment — the
  // cut gaps ARE the slots (§3/§5). The legacy path below keeps every build
  // without tiered onsets (and every BeatMap stored before P2-M7) unchanged.
  let placed: Placement[];
  let splitCuts: CutPoint[] = [];
  if (cutMode) {
    ctx.cutProgress = new Map();
    const result = placeFromCuts({ cuts, events, selected, items, locks, keepOrder, target, ctx });
    placed = result.placements;
    splitCuts = result.splitCuts;
  } else {
    placed = walkAndFill(selected, items, ctx, locks, keepOrder, target, fitMode, grid, arc);
  }

  // Start times are cumulative; every duration is a whole number of beats
  // from the previous cut, so the cuts stay on the grid (the first slot
  // starts at the timeline's 0, which the music phase may not sit on).
  const slots: Slot[] = [];
  // P2-M8: each placement's window end, kept so the velocity pass can
  // re-size a slot's source window when it changes the speed (below).
  const windowEnds = new Map<string, number>();
  let t = 0;
  for (const p of placed) {
    const start = r6(t);
    t = r6(t + p.duration);
    const id = `slot-${slots.length}`;
    if (p.window) windowEnds.set(id, r6(p.window.end));
    slots.push({
      id,
      mediaId: p.item.id,
      start,
      duration: p.duration,
      // Photos have no source timeline (Stage 08): 0..0 holds the still frame.
      // A locked slot's trim is written verbatim (FR-16: it never changes).
      sourceIn: p.pinned ? r6(p.pinned.sourceIn) : p.window ? r6(p.window.start) : 0,
      sourceOut: p.pinned
        ? r6(p.pinned.sourceOut)
        : p.window
          ? r6(Math.min(p.window.start + p.duration * refRate(p.speed), p.window.end))
          : 0,
      locked: p.locked === true,
      speed: p.speed,
      camera: { id: "none" },
      effect: null,
      transitionOut: null,
      sfx: null,
      fill: fillFor(p.item),
      // P2-M2: planner-owned roles — filled by arc/hit planners in P2-M4.
      sectionRole: null,
      beatRole: null,
    });
  }

  // Seeded per-slot picks, fixed order per slot (Stage 07): camera, then the
  // transition (never the same twice in a row; last slot has none), then the
  // effect, weighted onto beats and drops and capped to the style's fraction.
  const heavyIds = new Set(style.heavyEffectIds);
  const heavyCap = Math.floor(style.maxHeavyEffectRatio * slots.length);
  let heavyUsed = 0;
  let prevTransition: string | null = null;
  for (let i = 0; i < slots.length; i += 1) {
    const slot = slots[i] as Slot;
    const p = placed[i] as Placement;

    if (p.item.kind === "photo") {
      // Photos get a slow push or pull (Stage 07); videos play as shot until
      // the video-camera presets land in a later milestone.
      const moves = style.allowed.camera.filter((ref) => ref.id !== "none");
      if (moves.length > 0) {
        const chosen = pick(rng, moves);
        slot.camera = {
          id: chosen.id,
          params: { ...(chosen.params ?? {}), durationSec: p.duration },
        };
      }
    }

    if (i < slots.length - 1 && style.allowed.transitions.length > 0) {
      const candidates = style.allowed.transitions.filter((ref) => ref.id !== prevTransition);
      const pool = candidates.length > 0 ? candidates : style.allowed.transitions;
      const chosen = pick(rng, pool);
      slot.transitionOut = { id: chosen.id, ...(chosen.params ? { params: { ...chosen.params } } : {}) };
      prevTransition = chosen.id;
    }

    if (style.allowed.effects.length > 0) {
      const onDrop = isDrop(grid, slot.start);
      const onBeat = !onDrop && isOnGrid(grid, slot.start);
      const chosen = weightedPick(rng, style.allowed.effects, (ref) => {
        if (!heavyIds.has(ref.id)) return 1;
        return onDrop ? config.build.dropWeight : onBeat ? config.build.beatWeight : 1;
      });
      if (heavyIds.has(chosen.id)) {
        if (heavyUsed < heavyCap) {
          heavyUsed += 1;
          slot.effect = { id: chosen.id, ...(chosen.params ? { params: { ...chosen.params } } : {}) };
        }
        // Over the cap: demote to no effect (Stage 07 heavy-effect fraction).
      } else {
        slot.effect = { id: chosen.id, ...(chosen.params ? { params: { ...chosen.params } } : {}) };
      }
    }

    // P2-M6: transition sounds resolve recipe-first — the section's pinned
    // sound (Hype's burst hook carries the same shutter on every burst cut,
    // ER-10), then the recipe-wide map (Fashion's shutter, Party's pops,
    // Showcase's whooshes), then the style's map (the Phase 1 rule).
    const tId = slot.transitionOut?.id;
    let sfx: string | undefined;
    if (tId) {
      const section = arc ? sectionAt(arc.sections, slot.start) : null;
      sfx = (section ? recipe?.sound.sectionSfx?.[section.role] : undefined) ?? recipe?.sound.sfx?.[tId] ?? style.allowed.sfx[tId];
    }
    slot.sfx = sfx ?? null;
  }

  // Stage 07: leftovers of a selection build are the "skipped clips" list.
  const placedIds = new Set(placed.map((p) => p.item.id));
  const mediaIds: string[] = [];
  const seenIds = new Set<string>();
  for (const slot of slots) {
    if (!seenIds.has(slot.mediaId)) {
      seenIds.add(slot.mediaId);
      mediaIds.push(slot.mediaId);
    }
  }
  const skippedMediaIds = items.filter((item) => !placedIds.has(item.id)).map((item) => item.id);

  // P2-M4 (Stage 09 steps 5 + roles): the hit planner runs over the built
  // slots, then every slot gets its section role (arc map) and beat role
  // (drop > hit > downbeat accent > fill). Without a recipe both stay null —
  // Phase 1 projects, including migrated drafts, are untouched.
  const hits: Hit[] =
    recipe && arc
      ? planHits({
          recipe,
          sections: arc.sections,
          slots,
          grid,
          drop: arc.drop,
          energy,
          seed,
          // P2-M7: slots starting on an onset cut obey its tier (tier 1 =
          // heavy only, tier 2 = light only); photo splits carry tier 2 too.
          ...(cutMode ? { onsetTiers: cutTiers([...cuts, ...splitCuts]) } : {}),
        })
      : [];
  if (arc) {
    for (const slot of slots) {
      slot.sectionRole = sectionAt(arc.sections, slot.start)?.role ?? null;
      slot.beatRole = beatRoleFor(slot, grid, hits, arc.drop);
    }
  }

  // P2-M8 velocity (addendum "Velocity edits", ER-11): with the recipe's
  // allowance the arc's build plays at the slow rate, the slot running into
  // the drop ramps across its own duration and the drop slot snaps — and
  // that is ALL it does: starts, durations and the cut list are final here,
  // so the beat grid cannot move (the done-when's "grid unbroken").
  if (recipe?.velocity && config.velocity.enabled && arc?.drop != null) {
    applyVelocity(slots, arc, items, windowEnds);
  }

  // P2-M9 (addendum "Kinetic text and end card", Stage 09 step 6): the text
  // planner pops the user's Details words on the beat grid and holds the end
  // card over the Outro. EMPTY DETAILS → planText returns [] — nothing is
  // invented. It runs last and reads only sections/grid/energy, so slots,
  // cuts and the beat grid are untouched (M8's "grid unbroken" rule holds).
  const text = planText({
    details: inputs.details ?? {},
    recipe,
    energy,
    grid,
    sections: arc ? arc.sections : [],
    duration: target,
    seed,
  });

  return {
    version: PROJECT_VERSION,
    id: inputs.projectId ?? "project",
    name: "Edit",
    createdAt: inputs.now ?? 0,
    updatedAt: inputs.now ?? 0,
    canvas: { width: config.canvas.width, height: config.canvas.height, fps: config.canvas.fps },
    seed,
    style: style.id,
    targetLength: inputs.length.targetLength,
    fitMode,
    keepOrder, // FR-18: the project carries the toggle the next shuffle uses
    mediaIds,
    slots,
    skippedMediaIds,
    // Flow G: beats were found → the edit is built against them (offset 0).
    ...(inputs.beatMap ? { music: { mediaId: inputs.beatMap.mediaId, offset: 0 } } : {}),
    mix: { ...config.sound.defaults },
    text, // P2-M9 planner output ([] when Details are empty)
    // --- Phase 2 (P2-M2, Stage 08): fields the planners fill in ---
    // P4 (P2-M5): the user's Video Type setting rides along unchanged;
    // `resolved` records what actually ran — "explicit" or the Auto
    // picker's hint ("fast music", "mostly photos", …).
    recipeId: inputs.recipeId ?? "auto",
    resolved: recipe ? { recipeId: recipe.id, reason: setup.reason } : null,
    flavorId: setup.flavor?.id ?? "", // the flavor that picked the style above
    energy, // P3: Energy 0..100 (defaults to the recipe's, then 50)
    sections: arc ? storedSections(arc) : [], // arc planner output (P2-M4)
    hits, // hit planner output (P2-M4)
    sfx: compileSfx({ slots, hits }), // one compiled timeline: transitions + hits (P5, P2-M3)
    // The user's Details sheet rides back out verbatim (P2-M9): the sheet
    // edits it in the editor; the planner above reads inputs.details only.
    details: inputs.details ?? {},
  };
}

/**
 * The legacy placement pipeline, byte-for-byte P2-M4: the Stage 07 walk, the
 * M8 remap for locks/shuffle and the beat-granular fill. P2-M7 keeps it for
 * every build without tiered onsets (cut mode calls `placeFromCuts` instead).
 */
function walkAndFill(
  selected: readonly BuildMediaInput[],
  items: readonly BuildMediaInput[],
  ctx: PlaceCtx,
  locks: ReadonlyMap<number, LockedSlot>,
  keepOrder: boolean,
  target: number,
  fitMode: LengthChoice["fitMode"],
  grid: BeatGrid,
  arc: ArcPlan | null,
): Placement[] {
  // Walk: place items in capture order until another comfortable slot would
  // pass the target. "reuse" keeps cycling items with alternative windows.
  ctx.cutProgress = new Map(); // fresh per walk (accelerating counts start at 0)
  const base: Placement[] = [];
  {
    const instanceCount = new Map<string, number>();
    let cursor = 0;
    let pointer = 0;
    for (;;) {
      let item: BuildMediaInput;
      if (pointer < selected.length) {
        item = selected[pointer] as BuildMediaInput;
      } else if (fitMode === "reuse" && selected.length > 0) {
        item = selected[(pointer - selected.length) % selected.length] as BuildMediaInput;
      } else {
        break;
      }
      const remaining = fitMode === "all" ? Number.POSITIVE_INFINITY : target - cursor;
      const placement = placeItem(item, cursor, remaining, ctx, instanceCount);
      if (!placement) break;
      pointer += 1;
      base.push(placement);
      cursor = r6(cursor + placement.duration);
    }
  }

  // M8 (Stage 07 "Shuffle"): a new seed re-runs the steps for unlocked slots
  // only — locked slots keep their clip, trimmed part and duration (FR-16),
  // and random order permutes the rest with the seed while locked slots hold
  // their positions (FR-18). Without locks and with capture order kept (the
  // first build and the keep-order shuffle), the walk above is final.
  const placed =
    locks.size > 0 || !keepOrder ? remapPlacements(base, locks, keepOrder, items, ctx) : base;

  // Fill (Stage 07): extend holds beat-by-beat toward the target inside each
  // item's comfortable maximum, then absorb the sub-beat tail into the last
  // slot (no cut follows it, so the grid holds). A locked slot never grows —
  // the lock pins its duration (FR-16). Stops short when the footage
  // simply cannot fill the target — the length sheet already warned.
  // P2-M4: with an arc plan, growth never crosses a section boundary and
  // never stretches a burst section (frame-locked cuts stay frame-locked).
  const slotStarts = (): number[] => {
    const starts: number[] = [];
    let s = 0;
    for (const p of placed) {
      starts.push(s);
      s = r6(s + p.duration);
    }
    return starts;
  };
  const sectionRoom = (start: number, duration: number): number => {
    if (!arc) return Number.POSITIVE_INFINITY;
    const section = sectionAt(arc.sections, start);
    if (!section) return Number.POSITIVE_INFINITY;
    if (section.cutPattern === "burst") return 0; // no growth inside bursts
    return Math.max(0, section.end - start - duration);
  };

  const total = () => placed.reduce((sum, p) => r6(sum + p.duration), 0);
  let deficit = r6(target - total());
  while (deficit >= grid.beatSec - EPS) {
    let extended = false;
    let start = 0;
    for (const p of placed) {
      const room = sectionRoom(start, p.duration);
      if (
        !p.locked &&
        headroom(p) >= grid.beatSec - EPS &&
        room >= grid.beatSec - EPS
      ) {
        p.duration = r6(p.duration + grid.beatSec);
        deficit = r6(deficit - grid.beatSec);
        extended = true;
        if (deficit < grid.beatSec - EPS) break;
      }
      start = r6(start + p.duration);
    }
    if (!extended) break;
  }
  if (deficit > EPS && placed.length > 0) {
    // The tail goes into the last slot with room; locked ones are skipped so
    // pinned durations hold, and arc-boundary slots stay in their section.
    const starts = slotStarts();
    for (let i = placed.length - 1; i >= 0; i -= 1) {
      const p = placed[i] as Placement;
      if (p.locked) continue;
      const room = Math.min(headroom(p), sectionRoom(starts[i] as number, p.duration));
      if (room > EPS) {
        const add = Math.min(room, deficit);
        p.duration = r6(p.duration + add);
        deficit = r6(deficit - add);
      }
      break;
    }
  }
  return placed;
}

/** Everything one unlocked placement needs — the walk body's context. */
interface PlaceCtx {
  style: StylePreset;
  grid: BeatGrid;
  rng: Rng;
  fitMode: LengthChoice["fitMode"];
  target: number;
  windows: ReadonlyMap<string, AnalysisWindow>;
  analyses: ReadonlyMap<string, MediaAnalysis> | undefined;
  minBeats: number;
  maxBeats: number;
  shuffleWindows: boolean;
  /** P2-M4: the arc plan (null = Phase 1 behaviour, style pacing only). */
  arc: ArcPlan | null;
  /** Cuts already made per section (key: section start) — reset per walk. */
  cutProgress: Map<number, number>;
}

/**
 * One unlocked slot: the Stage 07 walk body, shared by the first build and
 * the M8 remap pass so both place exactly the same way. Returns null when
 * another slot would pass the target (the walk stops there).
 *
 * P2-M4: when the context carries an arc plan, the slot is contained by its
 * section (never crossing a boundary), paced by the section's cut pattern
 * (cutPace), and burst sections cut 3-8 frame slices off-grid — the gated
 * exception to config.holds.video.min.
 */
function placeItem(
  item: BuildMediaInput,
  cursor: number,
  remaining: number,
  ctx: PlaceCtx,
  instanceCount: Map<string, number>,
): Placement | null {
  const { style, grid, rng, fitMode, arc } = ctx;
  const section = arc ? sectionAt(arc.sections, cursor) : null;
  const progress = section ? (ctx.cutProgress.get(section.start) ?? 0) : 0;
  const pace = section && arc ? cutPace(section, progress, arc.drop) : null;
  const isBurst = pace?.kind === "burst";
  const lo = isBurst
    ? videoFloorSec() // burst: 3-8 frames, not the comfort floor (gated exception)
    : item.kind === "photo"
      ? config.holds.photo.min
      : config.holds.video.min;
  // Sections are hard containers: a slot never runs past its section end.
  const gap = section ? section.end - cursor : Number.POSITIVE_INFINITY;
  const avail = section ? Math.min(remaining, gap) : remaining;
  // Boundary stub: when less than the comfort floor remains to the section
  // end, the boundary wins and the section finishes in one short slot (rhythm
  // units are beats, so the stub is a beat-ish tail, not an arbitrary sliver).
  const loEff = Math.min(lo, Math.max(gap, 0));
  if (remaining < lo - EPS) return null; // Phase 1: another slot would pass the target
  if (avail < loEff - EPS) return null;

  const instance = (instanceCount.get(item.id) ?? 0) + 1;
  instanceCount.set(item.id, instance);
  const done = () => {
    if (section) ctx.cutProgress.set(section.start, progress + 1);
  };

  // Burst (Stage 07): frame-count cuts, off-grid by design, source-aware.
  if (isBurst) {
    const burst = config.planner.cuts.burst;
    const frames = burst.framesMin + Math.floor(rng() * (burst.framesMax - burst.framesMin + 1));
    const duration = r6(Math.min(frames / config.canvas.fps, avail));
    if (item.kind === "photo") {
      done();
      return { item, instance, duration, window: null, speed: { id: "normal" } };
    }
    const window = windowFor(
      item,
      instance,
      ctx.analyses,
      ctx.windows,
      ctx.shuffleWindows ? rng : undefined,
    );
    const span = window.end - window.start;
    const rate = span > EPS ? Math.min(1, span / duration) : 1; // never run dry
    done();
    return { item, instance, duration, window, speed: speedRefFor(r6(rate)) };
  }

  if (item.kind === "photo") {
    // Photos hold near their default, snapped to the nearest beat, inside 2..5s.
    const hi = Math.min(config.holds.photo.max, avail);
    let desired = cursor + config.holds.photo.default;
    if (section) desired = Math.min(desired, section.end); // boundary forces the cut
    if (section && gap < lo - EPS) desired = section.end; // stub: finish the section
    const exact = section && Math.abs(desired - section.end) < EPS;
    const end = exact
      ? r6(clamp(desired, cursor + loEff, cursor + hi))
      : snapEnd(grid, cursor, loEff, hi, desired);
    done();
    return { item, instance, duration: r6(end - cursor), window: null, speed: { id: "normal" } };
  }

  // Video: the speed curve first (its rate bounds the slice), then the cut.
  const window = windowFor(
    item,
    instance,
    ctx.analyses,
    ctx.windows,
    ctx.shuffleWindows ? rng : undefined,
  );
  const span = Math.max(window.end - window.start, EPS);
  const forcedSlow =
    fitMode === "stretch" ? style.allowed.speed.find((ref) => ref.id === "slow") : undefined;
  const speedRef =
    forcedSlow ??
    (style.allowed.speed.length > 0 ? pick(rng, style.allowed.speed) : ({ id: "normal" } as PresetRef));
  const pickedRate = refRate(speedRef);
  // Beats for this cut: the section's pattern decides with an arc plan,
  // else the style's seeded range (Phase 1, unchanged).
  let k: number;
  if (!pace) {
    k = ctx.minBeats + Math.floor(rng() * (ctx.maxBeats - ctx.minBeats + 1));
  } else if (pace.kind === "beats") {
    k = pace.beats;
  } else {
    const [pLo, pHi] = pace.beats;
    k = pLo + Math.floor(rng() * (pHi - pLo + 1));
    k = Math.max(1, k);
  }
  const hi = Math.min(
    config.holds.video.max,
    avail,
    Math.max(loEff, span / pickedRate), // the slice must cover duration × rate
  );
  // Stage 07: cuts land on the beat grid — a drop inside the comfortable
  // window wins, so the cut lands on it. Only styles whose on-drop pacing is
  // shorter than their slowest pacing pull cuts to drops (energetic: 1 < 2;
  // cinematic's steady 4-beat cut is not pulled short by a drop). With an
  // arc plan the section pattern owns this (drop-cut returns forceAt).
  const dropCut =
    arc
      ? undefined
      : style.beatsPerSlot.onDrop < ctx.maxBeats
        ? grid.drops.find((d) => d > cursor + loEff - EPS && d <= cursor + hi + EPS)
        : undefined;
  let desired = dropCut ?? cursor + k * grid.beatSec;
  if (section) desired = Math.min(desired, section.end); // never past the boundary
  if (pace && pace.kind === "range" && pace.forceAt != null) {
    if (pace.forceAt <= cursor + hi + EPS && pace.forceAt > cursor + loEff - EPS) {
      desired = Math.min(desired, pace.forceAt); // exact drop cut (Stage 07)
    }
  }
  if (section && gap < lo - EPS) desired = section.end; // stub: finish the section
  const exact = section != null && Math.abs(desired - section.end) < EPS;
  const end = exact
    ? r6(clamp(desired, cursor + loEff, cursor + hi))
    : snapEnd(grid, cursor, loEff, hi, desired);
  const duration = r6(end - cursor);
  const rate = r6(Math.min(pickedRate, span / duration)); // short clip → slow down, never run dry
  done();
  return { item, instance, duration, window, speed: speedRefFor(rate) };
}

/**
 * M8 remap pass (Stage 07 "Shuffle", FR-16/17/18): rebuild the placement
 * list with locked slots pinned to their clip, trimmed part and duration,
 * optionally permuting the unlocked clips with the seed — "random order …
 * with locked slots holding their positions". Unlocked positions are placed
 * again from the current cursor, so a pinned duration shifts the rest of
 * the timeline without breaking it. Deterministic: same inputs, locks and
 * seed always give the same result.
 */
function remapPlacements(
  base: Placement[],
  locks: ReadonlyMap<number, LockedSlot>,
  keepOrder: boolean,
  items: readonly BuildMediaInput[],
  ctx: PlaceCtx,
): Placement[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  // Pins are absolute: a lock taken on a longer build keeps its slot even
  // when this seed's walk would have stopped earlier.
  let count = base.length;
  for (const index of locks.keys()) count = Math.max(count, index + 1);

  interface Task {
    pin: LockedSlot | null;
    item: BuildMediaInput | null;
  }
  const tasks: Task[] = [];
  for (let index = 0; index < count; index += 1) {
    const pin = locks.get(index) ?? null;
    const item = pin ? (byId.get(pin.mediaId) ?? null) : (base[index]?.item ?? null);
    tasks.push({ pin, item });
  }

  // FR-18: random order permutes the unlocked clips among themselves; the
  // locked positions are not in the pool, so they hold.
  if (!keepOrder) {
    const pool = tasks.filter((task) => task.pin === null && task.item !== null);
    const clips = pool.map((task) => task.item as BuildMediaInput);
    for (let i = clips.length - 1; i > 0; i -= 1) {
      const j = Math.floor(ctx.rng() * (i + 1));
      const swap = clips[i] as BuildMediaInput;
      clips[i] = clips[j] as BuildMediaInput;
      clips[j] = swap;
    }
    pool.forEach((task, index) => {
      task.item = clips[index] as BuildMediaInput;
    });
  }

  const out: Placement[] = [];
  const instanceCount = new Map<string, number>();
  ctx.cutProgress = new Map(); // the remap walk counts section cuts fresh
  let cursor = 0;
  for (const task of tasks) {
    if (task.pin) {
      const item = task.item;
      if (!item) continue; // pin references media this batch does not have
      const pin = task.pin;
      out.push({
        item,
        instance: 1, // a locked trim never cycles alternatives
        duration: pin.duration,
        window: item.kind === "photo" ? null : { start: pin.sourceIn, end: pin.sourceOut, score: 0 },
        speed: pin.speed,
        locked: true,
        pinned: { sourceIn: pin.sourceIn, sourceOut: pin.sourceOut },
      });
      cursor = r6(cursor + pin.duration);
      continue;
    }
    if (!task.item) continue; // a position past the walk with nothing to fill it
    const remaining = ctx.fitMode === "all" ? Number.POSITIVE_INFINITY : ctx.target - cursor;
    const placement = placeItem(task.item, cursor, remaining, ctx, instanceCount);
    if (!placement) break;
    out.push(placement);
    cursor = r6(cursor + placement.duration);
  }
  return out;
}

/** P2-M7: placements for one cut-mode pass, plus any assignment-time splits. */
interface CutPlacementResult {
  placements: Placement[];
  /** Tier-2 cuts carved inside photo gaps (owner adjustment 1). */
  splitCuts: CutPoint[];
}

/**
 * P2-M7 media assignment (§3/§5): slot i spans [cut i, cut i+1) and the
 * timeline is covered, not stretched —
 *  - locks (FR-16) pin clip and trim while the cut gap owns the duration
 *    (DEFAULT flag: a pin's own duration does not move the cut),
 *  - FR-18 order permutes the unlocked positions among themselves,
 *  - a photo gap longer than its hold first tries Tier-2 cuts inside it
 *    (owner adjustment 1), stretching only where no onset qualifies,
 *  - a video runs the §5 ladder: window slide → slow-down (capped at
 *    cuts.minRate) → another covering clip from the pool → extreme
 *    slow-down, never run dry,
 *  - a short pool lets the last unlocked slot absorb toward the exact
 *    target (§3 tail-to-target), capped by its comfortable hold.
 * Deterministic: locks and the seed decide everything; no new randomness.
 */
function placeFromCuts(input: {
  cuts: readonly CutPoint[];
  events: readonly OnsetEvent[];
  selected: readonly BuildMediaInput[];
  items: readonly BuildMediaInput[];
  locks: ReadonlyMap<number, LockedSlot>;
  keepOrder: boolean;
  target: number;
  ctx: PlaceCtx;
}): CutPlacementResult {
  const { cuts, events, selected, items, locks, keepOrder, target, ctx } = input;
  const byId = new Map(items.map((item) => [item.id, item]));

  // The cut boundaries: slot i spans [bounds[i], bounds[i + 1]) (§3).
  const bounds: number[] = [0];
  for (const c of cuts) bounds.push(c.t);
  bounds.push(target);
  const cutCount = bounds.length - 1;

  // Absolute locks can outlive the cut list (FR-16): a lock past the last
  // cut extends the task list exactly like remapPlacements did.
  let count = cutCount;
  for (const index of locks.keys()) count = Math.max(count, index + 1);

  interface Task {
    pin: LockedSlot | null;
    item: BuildMediaInput | null;
  }
  const tasks: Task[] = [];
  for (let index = 0; index < count; index += 1) {
    const pin = locks.get(index) ?? null;
    const item = pin ? (byId.get(pin.mediaId) ?? null) : (selected[index] ?? null);
    tasks.push({ pin, item });
  }
  // FR-18: random order permutes the unlocked clips among themselves; the
  // locked positions are not in the pool, so they hold.
  if (!keepOrder) {
    const pool = tasks.filter((task) => task.pin === null && task.item !== null);
    const clips = pool.map((task) => task.item as BuildMediaInput);
    for (let i = clips.length - 1; i > 0; i -= 1) {
      const j = Math.floor(ctx.rng() * (i + 1));
      const swap = clips[i] as BuildMediaInput;
      clips[i] = clips[j] as BuildMediaInput;
      clips[j] = swap;
    }
    pool.forEach((task, index) => {
      task.item = clips[index] as BuildMediaInput;
    });
  }

  const placements: Placement[] = [];
  const splitCuts: CutPoint[] = [];
  const instanceCount = new Map<string, number>();
  const nextInstance = (item: BuildMediaInput): number => {
    const instance = (instanceCount.get(item.id) ?? 0) + 1;
    instanceCount.set(item.id, instance);
    return instance;
  };
  const forcedSlow =
    ctx.fitMode === "stretch" ? ctx.style.allowed.speed.find((ref) => ref.id === "slow") : undefined;
  let cursor = 0;

  for (let i = 0; i < tasks.length; i += 1) {
    const task = tasks[i];
    const start = r6(cursor);
    if (task.pin) {
      const item = task.item;
      if (!item) continue; // pin references media this batch does not have
      const duration = i < cutCount ? r6(bounds[i + 1] - start) : task.pin.duration;
      placements.push(lockedPlacement(task.pin, item, duration));
      cursor = r6(start + duration);
      continue;
    }
    if (i >= cutCount) break; // a position past the cut list has no gap
    if (task.item == null) break; // short pool: absorb toward the target below

    const gap = r6(bounds[i + 1] - start);
    const styleRef =
      forcedSlow ??
      (ctx.style.allowed.speed.length > 0
        ? pick(ctx.rng, ctx.style.allowed.speed)
        : ({ id: "normal" } as PresetRef));
    const styleRate = refRate(styleRef);
    let item = task.item;
    let swapped = false;

    for (;;) {
      if (item.kind === "photo") {
        // Owner adjustment 1: Tier-2 cut(s) inside a gap longer than the
        // hold; stretch only where no onset qualifies.
        const splits = photoPartStarts(events, start, gap);
        let prev = start;
        for (const p of [...splits, start + gap]) {
          placements.push({
            item,
            instance: nextInstance(item),
            duration: r6(p - prev),
            window: null,
            speed: { id: "normal" },
          });
          prev = p;
        }
        for (const p of splits) splitCuts.push({ t: p, source: "split", tier: 2 });
        cursor = r6(start + gap);
        break;
      }

      // Video: window slide → capped slow-down → another clip → extreme.
      const instance = nextInstance(item);
      let window = windowFor(
        item,
        instance,
        ctx.analyses,
        ctx.windows,
        ctx.shuffleWindows ? ctx.rng : undefined,
      );
      let span = Math.max(window.end - window.start, 0);
      let rate = span > EPS ? Math.min(styleRate, span / gap) : 1;
      if (rate < config.cuts.minRate - EPS) {
        const longest = longestWindow(item, window, ctx.analyses);
        if (longest != null) {
          window = longest;
          span = Math.max(window.end - window.start, 0);
          rate = span > EPS ? Math.min(styleRate, span / gap) : 1;
        }
      }
      if (rate < config.cuts.minRate - EPS && !swapped) {
        // §5 ladder 3: another clip from the pool that covers this gap.
        const altIdx = findCoveringTask(tasks, i + 1, gap, ctx.analyses);
        if (altIdx >= 0) {
          const altTask = tasks[altIdx];
          tasks[altIdx] = { pin: null, item };
          task.item = altTask.item;
          item = altTask.item as BuildMediaInput;
          swapped = true;
          continue; // re-assign the gap to the covering clip
        }
      }
      // Ladder 4 (or a covering swap that is still short): extreme
      // slow-down down to the window itself — never run dry.
      if (rate < config.cuts.minRate - EPS) rate = span > EPS ? span / gap : 1;
      placements.push({ item, instance, duration: gap, window, speed: speedRefFor(r6(rate)) });
      cursor = r6(start + gap);
      break;
    }
  }

  // §3 tail-to-target: with a short pool the last unlocked slot absorbs the
  // remainder — capped by its comfortable hold, so a footage shortfall keeps
  // Phase 1's warning path instead of leaving an off-cut hole.
  const shortfall = r6(target - cursor);
  if (shortfall > EPS && placements.length > 0) {
    for (let i = placements.length - 1; i >= 0; i -= 1) {
      const p = placements[i] as Placement;
      if (p.locked) continue;
      const add = Math.min(headroom(p), shortfall);
      if (add > EPS) {
        p.duration = r6(p.duration + add);
        cursor = r6(cursor + add);
      }
      break;
    }
  }

  // FR-8 "all": the cuts cover [0, target]; whatever the pool still holds
  // continues past the target with the style's own pacing (Phase 1 parity).
  if (ctx.fitMode === "all") {
    for (let k = count; k < selected.length; k += 1) {
      const placement = placeItem(
        selected[k] as BuildMediaInput,
        cursor,
        Number.POSITIVE_INFINITY,
        ctx,
        instanceCount,
      );
      if (!placement) break;
      placements.push(placement);
      cursor = r6(cursor + placement.duration);
    }
  }

  return { placements, splitCuts };
}

/** A locked slot in cut mode: pin the clip and trim, let the gap time it. */
function lockedPlacement(pin: LockedSlot, item: BuildMediaInput, duration: number): Placement {
  const pinned = { sourceIn: pin.sourceIn, sourceOut: pin.sourceOut };
  if (item.kind === "photo") {
    return { item, instance: 1, duration, window: null, speed: pin.speed, locked: true, pinned };
  }
  const span = Math.max(pin.sourceOut - pin.sourceIn, 0);
  const rate = r6(span > EPS && duration > EPS ? Math.min(refRate(pin.speed), span / duration) : 1);
  return {
    item,
    instance: 1,
    duration,
    window: { start: pin.sourceIn, end: pin.sourceOut, score: 0 },
    speed: speedRefFor(rate),
    locked: true,
    pinned,
  };
}

/**
 * Owner adjustment 1: the interior cut times that split a photo's long gap
 * into hold-sized slots — the strongest Tier-2 onset in each
 * [segStart + photo.min, min(segStart + photo.max, end - video.min)] window,
 * engine lead applied; an empty window ends the chain (that part stretches).
 * DEFAULT: split only while the remainder still exceeds photo.max.
 */
function photoPartStarts(events: readonly OnsetEvent[], start: number, gap: number): number[] {
  const photoMax = config.holds.photo.max;
  const videoMin = config.holds.video.min;
  const lead = leadSec();
  const end = start + gap;
  const parts: number[] = [];
  let segStart = start;
  let guard = 8;
  while (end - segStart > photoMax + EPS && guard-- > 0) {
    const lo = segStart + config.holds.photo.min;
    const hi = Math.min(segStart + photoMax, end - videoMin);
    let best: number | null = null;
    let bestStrength = -1;
    for (const e of events) {
      if (e.tier !== 2) continue;
      const p = r6(e.t - lead);
      if (p < lo - EPS || p > hi + EPS) continue;
      if (e.strength > bestStrength) {
        bestStrength = e.strength;
        best = p;
      }
    }
    if (best == null) break;
    parts.push(best);
    segStart = best;
  }
  return parts;
}

/** The clip's longest analysis window when it beats the current one (§5 slide). */
function longestWindow(
  item: BuildMediaInput,
  current: AnalysisWindow,
  analyses: ReadonlyMap<string, MediaAnalysis> | undefined,
): AnalysisWindow | null {
  const windows = analyses?.get(item.id)?.windows ?? [];
  let best: AnalysisWindow | null = null;
  for (const w of windows) {
    if (w.end <= w.start) continue;
    if (best == null || w.end - w.start > best.end - best.start) best = w;
  }
  if (best == null) return null;
  const start = clamp(r6(best.start), 0, item.duration);
  const end = clamp(r6(best.end), 0, item.duration);
  if (end - start <= current.end - current.start) return null;
  return { start, end, score: best.score };
}

/**
 * §5 ladder 3: the next unlocked task whose clip can cover `gap` down to
 * cuts.minRate (a photo always can), else -1.
 */
function findCoveringTask(
  tasks: readonly { pin: LockedSlot | null; item: BuildMediaInput | null }[],
  from: number,
  gap: number,
  analyses: ReadonlyMap<string, MediaAnalysis> | undefined,
): number {
  const need = gap * config.cuts.minRate;
  for (let k = from; k < tasks.length; k += 1) {
    const task = tasks[k];
    if (task.pin != null || task.item == null) continue;
    const cand = task.item;
    if (cand.kind === "photo") return k;
    let span = cand.duration > 0 ? cand.duration : 0; // no analysis: the whole clip
    for (const w of analyses?.get(cand.id)?.windows ?? []) {
      if (w.end - w.start > span) span = w.end - w.start;
    }
    if (span >= need) return k;
  }
  return -1;
}

/**
 * The source part a placement plays: the best window on first use, the next
 * best analysis windows as the item is reused (Stage 07 "reuse clips with
 * different parts"), and the whole clip when there is no analysis.
 * With `shuffleRng` (M8), the window comes from the stored alternatives with
 * the seed instead — Stage 07: "keep the next best windows as alternatives
 * for shuffle".
 */
function windowFor(
  item: BuildMediaInput,
  instance: number,
  analyses: ReadonlyMap<string, MediaAnalysis> | undefined,
  best: ReadonlyMap<string, AnalysisWindow>,
  shuffleRng?: Rng,
): AnalysisWindow {
  if (shuffleRng) {
    const list = (analyses?.get(item.id)?.windows ?? []).filter((w) => w.end > w.start);
    if (list.length > 0) {
      const chosen = pick(shuffleRng, list);
      const start = clamp(r6(chosen.start), 0, item.duration);
      const end = clamp(r6(chosen.end), 0, item.duration);
      if (end > start) return { start, end, score: chosen.score };
    }
  }
  if (instance > 1) {
    const list = analyses?.get(item.id)?.windows ?? [];
    const alt = list.length > 0 ? list[(instance - 1) % list.length] : undefined;
    if (alt && alt.end > alt.start) {
      const start = clamp(r6(alt.start), 0, item.duration);
      const end = clamp(r6(alt.end), 0, item.duration);
      if (end > start) return { start, end, score: alt.score };
    }
  }
  return (
    best.get(item.id) ?? { start: 0, end: item.duration, score: 0 }
  );
}

/** Stage 07 selection: analysed videos score, photos tie at 0 in capture order. */
function itemScore(item: BuildMediaInput, analyses?: ReadonlyMap<string, MediaAnalysis>): number {
  if (item.kind !== "video") return 0;
  return analyses?.get(item.id)?.windows[0]?.score ?? 0;
}

/**
 * The cut for one slot: the grid point nearest `desired` inside
 * [cursor+lo, cursor+hi]. When the comfort window is narrower than the beat
 * spacing there is no grid point to take — honour the range off-grid for that
 * one cut; the following cuts re-align to the absolute grid.
 * (P2-M7: exported for `engine/cutList.ts`, which snaps grid-driven section
 * cuts through the very same function the walk uses.)
 */
export function snapEnd(grid: BeatGrid, cursor: number, lo: number, hi: number, desired: number): number {
  const firstN = Math.ceil((cursor + lo - grid.origin) / grid.beatSec - EPS);
  const lastN = Math.floor((cursor + hi - grid.origin) / grid.beatSec + EPS);
  if (firstN <= lastN) {
    const wantN = Math.round((desired - grid.origin) / grid.beatSec);
    const n = clamp(wantN, firstN, lastN);
    return r6(grid.origin + n * grid.beatSec);
  }
  return r6(cursor + clamp(desired - cursor, lo, hi));
}

function isOnGrid(grid: BeatGrid, t: number): boolean {
  const n = (t - grid.origin) / grid.beatSec;
  return Math.abs(n - Math.round(n)) < 1e-6;
}

function isDrop(grid: BeatGrid, t: number): boolean {
  return grid.drops.some((d) => Math.abs(d - t) < 1e-6);
}

/**
 * P2-M4 / Stage 08: what a slot's start means to the plan — the drop wins,
 * then a hit placed exactly there, then a downbeat (every beatsPerBar-th
 * grid point), else plain fill.
 */
function beatRoleFor(
  slot: Slot,
  grid: BeatGrid,
  hits: readonly Hit[],
  drop: number | null,
): BeatRole {
  if (drop != null && Math.abs(slot.start - drop) < 1e-3) return "drop";
  if (hits.some((h) => Math.abs(h.time - slot.start) < 1e-3)) return "hit";
  if (isOnGrid(grid, slot.start)) {
    const n = Math.round((slot.start - grid.origin) / grid.beatSec);
    if (n % config.beats.beatsPerBar === 0) return "accent";
  }
  return "fill";
}

/** How much longer this placement may grow inside its comfortable maximum. */
function headroom(p: Placement): number {
  if (p.item.kind === "photo") return Math.max(0, config.holds.photo.max - p.duration);
  const span = p.window ? Math.max(p.window.end - p.window.start, 0) : 0;
  const rate = refRate(p.speed);
  const wallCap = rate > EPS ? span / rate : 0;
  return Math.max(0, Math.min(config.holds.video.max, wallCap) - p.duration);
}

/** The rate a speed ref renders at (only slow/fast honour a params override). */
export function refRate(ref: PresetRef): number {
  if (ref.id === "slow") return ref.params?.rate ?? config.presets.slowRate;
  if (ref.id === "fast") return ref.params?.rate ?? config.presets.fastRate;
  if (ref.id === "ramp") {
    // P2-M8: the sweep spans the whole slot (sweepSec = duration, the
    // builder's invariant), so the mean over the sweep IS the slot's
    // average rate — the number window sizing, refits and headroom speak.
    const from = ref.params?.from ?? config.velocity.slowRate;
    const to = ref.params?.to ?? config.velocity.rampTo;
    return (from + to) / 2;
  }
  return 1;
}

/** The ref whose rendered rate is `rate` (Stage 07: id follows the curve). */
function speedRefFor(rate: number): PresetRef {
  if (rate === 1) return { id: "normal" };
  return { id: rate < 1 ? "slow" : "fast", params: { rate } };
}

/**
 * P2-M8 velocity pass (addendum "Velocity edits", ER-11): build → ramp →
 * snap around the arc's drop. The build section that runs into the drop
 * plays at config.velocity.slowRate, the slot whose END sits on the drop
 * ramps over its own duration (sweepSec = duration), and the slot STARTING
 * on the drop snaps to the configured rate. Only speed refs move — every
 * start and duration is already final, which is what keeps the beat grid
 * unbroken — then each overridden slot's source window is re-sized to
 * `duration × refRate` capped at the window the builder chose (the clamp
 * Phase 1's fast picks already use, so a short clip holds its last frame
 * instead of running dry). Photos (no source timeline) and locked slots
 * (FR-16) are left alone.
 */
function applyVelocity(
  slots: Slot[],
  arc: ArcPlan,
  items: readonly BuildMediaInput[],
  windowEnds: ReadonlyMap<string, number>,
): void {
  const drop = arc.drop;
  if (drop == null) return;
  const kind = new Map(items.map((item) => [item.id, item.kind]));
  const onDrop = (t: number) => Math.abs(t - drop) < 1e-3;
  // The build section that runs INTO the drop (repeats on long tracks lay
  // later builds after it — those stay flat).
  const build = arc.sections.find((section) => section.role === "build" && onDrop(section.end));
  const rampIndex = slots.findIndex((slot) => onDrop(slot.start + slot.duration));

  for (let index = 0; index < slots.length; index += 1) {
    const slot = slots[index] as Slot;
    if (slot.locked || kind.get(slot.mediaId) !== "video") continue;
    let next: PresetRef;
    if (index === rampIndex) {
      next = {
        id: "ramp",
        params: {
          from: config.velocity.slowRate,
          to: config.velocity.rampTo,
          sweepSec: r6(slot.duration),
        },
      };
    } else if (onDrop(slot.start)) {
      next =
        config.velocity.snap === "normal"
          ? { id: "normal" }
          : { id: "fast", params: { rate: config.velocity.snapRate } };
    } else if (
      build &&
      slot.start >= build.start - 1e-3 &&
      slot.start + slot.duration <= build.end + 1e-3
    ) {
      next = { id: "slow", params: { rate: config.velocity.slowRate } };
    } else {
      continue;
    }
    slot.speed = next;
    const windowEnd = windowEnds.get(slot.id);
    if (windowEnd != null) {
      slot.sourceOut = r6(Math.min(slot.sourceIn + slot.duration * refRate(next), windowEnd));
    }
  }
}

/**
 * Stage 07: "shapes that don't fit 9:16 get a blurred fill" — any aspect
 * beyond the tolerance from the canvas is filled (the blur itself renders
 * in the stage, M12). The canvas aspect is a parameter so the Canvas
 * drawer's ratio change can recompute every slot's fill (FR-24); the
 * default keeps the build path on the project's canvas.
 */
export function fillFor(
  item: Pick<BuildMediaInput, "width" | "height">,
  canvasAspect: number = config.canvas.width / config.canvas.height,
): "none" | "blur" {
  if (!item.width || !item.height) return "none";
  const aspect = item.width / item.height;
  return Math.abs(aspect - canvasAspect) > config.build.fillTolerance ? "blur" : "none";
}

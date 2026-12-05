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
import { autoSeconds, type LengthChoice } from "./fitting";
import { createRng, pick, weightedPick, type Rng } from "./random";
import { DEFAULT_STYLE_ID, getStyle } from "./styles";
import type {
  AnalysisWindow,
  BeatMap,
  MediaAnalysis,
  PresetRef,
  Project,
  Slot,
  StylePreset,
} from "./types";

const PROJECT_VERSION = 1;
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
 * the style's default tempo (energetic 120 BPM). The grid keeps marching past
 * the end of the track so a longer edit stays on-beat.
 */
export function makeGrid(style: StylePreset, target: number, beatMap?: BeatMap | null): BeatGrid {
  const music = beatMap && beatMap.beats.length > 0 ? beatMap : null;
  const bpm = music ? music.bpm : style.defaultBpm;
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
 * The built edit: one slot per placement, every cut on the beat grid inside
 * the item's comfortable range, style choices from the seeded generator
 * (Stage 07 rules: no transition twice in a row, heavy effects capped).
 */
export function buildProject(inputs: BuildInputs, parts?: BuildParts): Project {
  const style = inputs.style ?? getStyle(inputs.styleId ?? DEFAULT_STYLE_ID);
  const seed = inputs.seed ?? config.build.defaultSeed;
  const rng = createRng(seed);
  const target = resolveTargetLength(inputs.media, inputs.length);
  const fitMode = inputs.length.fitMode;

  const items = inputs.media.filter((item) => item.kind === "video" || item.kind === "photo");
  const windows = parts?.windows ?? findBestParts(items, inputs.analyses);
  const grid = parts?.grid ?? makeGrid(style, target, inputs.beatMap ?? null);

  // Stage 07: the number of slots comes from length divided by pacing
  // (the style's average beats per slot × the beat length).
  const [minBeats, maxBeats] = style.beatsPerSlot.normal;
  const avgBeats = (minBeats + maxBeats) / 2;
  const planCount = Math.max(1, Math.round(target / (avgBeats * grid.beatSec)));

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
  };

  // Walk: place items in capture order until another comfortable slot would
  // pass the target. "reuse" keeps cycling items with alternative windows.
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
  const locks = inputs.locks ?? new Map<number, LockedSlot>();
  const keepOrder = inputs.keepOrder ?? true;
  const placed =
    locks.size > 0 || !keepOrder ? remapPlacements(base, locks, keepOrder, items, ctx) : base;

  // Fill (Stage 07): extend holds beat-by-beat toward the target inside each
  // item's comfortable maximum, then absorb the sub-beat tail into the last
  // slot (no cut follows it, so the grid holds). A locked slot never grows —
  // the lock pins its duration (FR-16). Stops short when the footage
  // simply cannot fill the target — the length sheet already warned.
  const total = () => placed.reduce((sum, p) => r6(sum + p.duration), 0);
  let deficit = r6(target - total());
  while (deficit >= grid.beatSec - EPS) {
    let extended = false;
    for (const p of placed) {
      if (!p.locked && headroom(p) >= grid.beatSec - EPS) {
        p.duration = r6(p.duration + grid.beatSec);
        deficit = r6(deficit - grid.beatSec);
        extended = true;
        if (deficit < grid.beatSec - EPS) break;
      }
    }
    if (!extended) break;
  }
  if (deficit > EPS && placed.length > 0) {
    // The tail goes into the last slot with room; locked ones are skipped so
    // pinned durations hold. With no locks this is the plain last-slot step.
    for (let i = placed.length - 1; i >= 0; i -= 1) {
      const p = placed[i] as Placement;
      if (p.locked) continue;
      const room = headroom(p);
      if (room > EPS) {
        const add = Math.min(room, deficit);
        p.duration = r6(p.duration + add);
        deficit = r6(deficit - add);
      }
      break;
    }
  }

  // Start times are cumulative; every duration is a whole number of beats
  // from the previous cut, so the cuts stay on the grid (the first slot
  // starts at the timeline's 0, which the music phase may not sit on).
  const slots: Slot[] = [];
  let t = 0;
  for (const p of placed) {
    const start = r6(t);
    t = r6(t + p.duration);
    slots.push({
      id: `slot-${slots.length}`,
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

    slot.sfx = (slot.transitionOut ? style.allowed.sfx[slot.transitionOut.id] : undefined) ?? null;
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
    text: [],
  };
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
}

/**
 * One unlocked slot: the Stage 07 walk body, shared by the first build and
 * the M8 remap pass so both place exactly the same way. Returns null when
 * another slot would pass the target (the walk stops there).
 */
function placeItem(
  item: BuildMediaInput,
  cursor: number,
  remaining: number,
  ctx: PlaceCtx,
  instanceCount: Map<string, number>,
): Placement | null {
  const { style, grid, rng, fitMode } = ctx;
  const lo = item.kind === "photo" ? config.holds.photo.min : config.holds.video.min;
  if (remaining < lo - EPS) return null;

  const instance = (instanceCount.get(item.id) ?? 0) + 1;
  instanceCount.set(item.id, instance);

  if (item.kind === "photo") {
    // Photos hold near their default, snapped to the nearest beat, inside 2..5s.
    const hi = Math.min(config.holds.photo.max, remaining);
    const end = snapEnd(grid, cursor, lo, hi, cursor + config.holds.photo.default);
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
  const k = ctx.minBeats + Math.floor(rng() * (ctx.maxBeats - ctx.minBeats + 1)); // seeded beats per slot
  const hi = Math.min(
    config.holds.video.max,
    remaining,
    Math.max(lo, span / pickedRate), // the slice must cover duration × rate
  );
  // Stage 07: cuts land on the beat grid — a drop inside the comfortable
  // window wins, so the cut lands on it. Only styles whose on-drop pacing is
  // shorter than their slowest pacing pull cuts to drops (energetic: 1 < 2;
  // cinematic's steady 4-beat cut is not pulled short by a drop).
  const dropCut =
    style.beatsPerSlot.onDrop < ctx.maxBeats
      ? grid.drops.find((d) => d > cursor + lo - EPS && d <= cursor + hi + EPS)
      : undefined;
  const end = snapEnd(grid, cursor, lo, hi, dropCut ?? cursor + k * grid.beatSec);
  const duration = r6(end - cursor);
  const rate = r6(Math.min(pickedRate, span / duration)); // short clip → slow down, never run dry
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
 */
function snapEnd(grid: BeatGrid, cursor: number, lo: number, hi: number, desired: number): number {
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
  return 1;
}

/** The ref whose rendered rate is `rate` (Stage 07: id follows the curve). */
function speedRefFor(rate: number): PresetRef {
  if (rate === 1) return { id: "normal" };
  return { id: rate < 1 ? "slow" : "fast", params: { rate } };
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

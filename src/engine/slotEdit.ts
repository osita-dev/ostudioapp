/**
 * Manual slot editing (M9, Stage 05 Flow E + Stage 04 FR-9 "fine-trim",
 * FR-25 undo, FR-26 timeline). Pure functions over a project's slots: the
 * store calls them, the timeline drives them, and every number that matters
 * (comfortable ranges, edge ignore, defaults) is read from src/config.ts
 * (Stage 14 rule 5). Like the builder, results are rounded to six decimals
 * so an edit sequence is reproducible. No DOM, no store, no I/O — engine/
 * stays pure (AGENTS.md).
 *
 * Semantics (see docs/brief/06-ui-ux.md line 24–25):
 * - Trim handles: video handles move the source span (sourceIn/sourceOut)
 *   and the wall-clock duration follows span / rate; photo handles move the
 *   hold itself (a still has no source timeline). Both clamp to the
 *   Stage 07 comfort ranges in config.holds.
 * - A speed change keeps the trimmed footage and refits the duration to
 *   span / newRate, re-clamped so the slot stays inside the comfort range.
 * - Structural moves (reorder / delete / append) reflow the cumulative start
 *   times and keep the `slot-N` ids positional, exactly like the builder.
 */
import { config } from "@/config";
import { fillFor, refRate, r6 } from "./build";
import { videoFloorSec } from "./cutPatterns";
import type { AnalysisWindow, PresetRef, Slot } from "./types";

/** What a manual edit knows about the slot's source (from MediaItem). */
export interface EditMedia {
  kind: string; // "video" | "photo"
  duration: number; // source seconds (0 for photos)
  width: number;
  height: number;
}

/** The result of a trim gesture, in source + wall-clock seconds. */
export interface TrimValues {
  sourceIn: number;
  sourceOut: number;
  duration: number;
}

/** The slot fields the panel's preset dropdowns write (Stage 06 screen 5). */
export type PresetField = "effect" | "transitionOut" | "speed" | "camera";

function clamp(value: number, lo: number, hi: number): number {
  return Math.min(Math.max(value, lo), hi);
}

/**
 * Start times are cumulative and ids stay positional (`slot-N`), matching
 * the builder — after any structural edit the timeline reads unambiguously.
 */
export function reflow(slots: readonly Slot[]): Slot[] {
  let t = 0;
  return slots.map((slot, index) => {
    const start = r6(t);
    t = r6(t + slot.duration);
    return { ...slot, id: `slot-${index}`, start };
  });
}

/** Duration facts for one media item: how the comfortable range applies. */
function holdsFor(media: EditMedia, slotDuration?: number): { min: number; max: number; fallback: number } {
  if (media.kind !== "photo") {
    // P2-M4: a planner burst slot already sits below holds.video.min (3-8
    // frames). For a slot in that state the gated burst floor is the floor
    // (so trimming never fights the planner); normal slots keep the 1 s rule.
    const short = slotDuration != null && slotDuration < config.holds.video.min;
    const min = short ? Math.min(videoFloorSec(), slotDuration as number) : config.holds.video.min;
    return { min, max: config.holds.video.max, fallback: config.holds.video.default };
  }
  return { min: config.holds.photo.min, max: config.holds.photo.max, fallback: config.holds.photo.default };
}

/**
 * The clamped trim after dragging one handle of `slot` by `deltaSec` wall
 * seconds since the gesture began (FR-9 fine-trim). `deltaSec` is cumulative
 * so a rAF-throttled move can be recomputed from the gesture's start slot.
 */
export function trimAfterDrag(
  slot: Slot,
  media: EditMedia,
  side: "left" | "right",
  deltaSec: number,
): TrimValues {
  const holds = holdsFor(media, slot.duration);

  if (media.kind === "photo") {
    // No source timeline: the head handle shrinks the hold as it moves in,
    // the tail handle grows it as it moves out (Stage 08: 0..0 holds the still).
    const change = side === "left" ? -deltaSec : deltaSec;
    const duration = clamp(r6(slot.duration + change), holds.min, holds.max);
    return { sourceIn: 0, sourceOut: 0, duration };
  }

  const rate = refRate(slot.speed);
  const minSpan = holds.min * rate;
  const maxSpan = holds.max * rate;
  const { sourceIn, sourceOut } = slot;

  if (side === "left") {
    // The head moves in source seconds; wall time passes at `rate`.
    let lo = Math.max(0, sourceOut - maxSpan);
    let hi = sourceOut - minSpan;
    if (hi < lo) {
      // The source is shorter than the comfortable minimum: use what exists.
      lo = 0;
      hi = Math.max(0, sourceOut);
    }
    const next = clamp(r6(sourceIn + deltaSec * rate), lo, hi);
    return { sourceIn: next, sourceOut: r6(sourceOut), duration: r6((sourceOut - next) / rate) };
  }

  let lo = sourceIn + minSpan;
  let hi = Math.min(media.duration, sourceIn + maxSpan);
  if (hi < lo) {
    lo = Math.max(0, sourceIn);
    hi = Math.max(lo, media.duration);
  }
  const next = clamp(r6(sourceOut + deltaSec * rate), lo, hi);
  return { sourceIn: r6(sourceIn), sourceOut: next, duration: r6((next - sourceIn) / rate) };
}

/**
 * A speed change keeps the trimmed footage and refits the wall-clock
 * duration (span / newRate), re-clamped into the comfort range — if the
 * clamp bites, the span adjusts so duration = span / rate always holds for
 * the renderer. Photos keep their hold (no source time passes).
 */
export function speedRefit(
  slot: Slot,
  media: EditMedia,
  nextSpeed: PresetRef,
): Pick<TrimValues, "sourceIn" | "sourceOut" | "duration"> & { speed: PresetRef } {
  if (media.kind !== "video") {
    return { speed: nextSpeed, sourceIn: slot.sourceIn, sourceOut: slot.sourceOut, duration: slot.duration };
  }
  const holds = holdsFor(media, slot.duration);
  const rate = refRate(nextSpeed);
  const span = Math.max(0, slot.sourceOut - slot.sourceIn);
  const wanted = clamp(span / rate, holds.min, holds.max);
  let nextSpan = r6(wanted * rate);
  if (nextSpan > media.duration) nextSpan = r6(Math.max(0, media.duration));
  const sourceIn = r6(Math.min(slot.sourceIn, Math.max(0, media.duration - nextSpan)));
  const sourceOut = r6(sourceIn + nextSpan);
  const duration = r6(nextSpan / rate);
  // P2-M8: a ramp's sweep spans the whole slot, so it re-times with the
  // refit (the builder's invariant: sweepSec = duration); a bare id picks up
  // the config defaults so the stored ref says what it will render.
  const speed: PresetRef =
    nextSpeed.id === "ramp"
      ? {
          ...nextSpeed,
          params: {
            from: config.velocity.slowRate,
            to: config.velocity.rampTo,
            ...nextSpeed.params,
            sweepSec: duration,
          },
        }
      : nextSpeed;
  return { speed, sourceIn, sourceOut, duration };
}

/**
 * Apply a preset dropdown change (Flow E) to one slot. FR-23: a transition
 * carries its sound effect, so switching `transitionOut` re-derives the
 * slot's sfx from the style's map (passed in — engine stays pure, the store
 * looks the style up); without a map the sfx clears to null.
 */
export function withPreset(
  slots: readonly Slot[],
  index: number,
  field: PresetField,
  value: PresetRef | null,
  media: EditMedia,
  sfxMap?: Readonly<Record<string, string>>,
): Slot[] {
  const slot = slots[index];
  if (!slot) return [...slots];
  const patched: Slot =
    field === "speed"
      ? { ...slot, ...speedRefit(slot, media, value ?? { id: "normal" }) }
      : { ...slot, [field]: value };
  const withSfx =
    field === "transitionOut"
      ? { ...patched, sfx: (value ? sfxMap?.[value.id] : undefined) ?? null }
      : patched;
  const out = slots.slice();
  out[index] = withSfx;
  return reflow(out);
}

/** Apply a committed trim gesture to one slot. */
export function applyTrim(slots: readonly Slot[], index: number, next: TrimValues): Slot[] {
  const slot = slots[index];
  if (!slot) return [...slots];
  const out = slots.slice();
  out[index] = {
    ...slot,
    sourceIn: r6(next.sourceIn),
    sourceOut: r6(next.sourceOut),
    duration: r6(next.duration),
    // P2-M8: a trim re-times the slot, so a ramp's sweep follows it and
    // still completes exactly at the slot's end (sweepSec = duration).
    speed:
      slot.speed.id === "ramp"
        ? { ...slot.speed, params: { ...slot.speed.params, sweepSec: r6(next.duration) } }
        : slot.speed,
  };
  return reflow(out);
}

/** Reorder (FR-26): the whole slot travels — clip, trim, presets and lock. */
export function moveSlot(slots: readonly Slot[], from: number, to: number): Slot[] {
  const out = slots.slice();
  if (from === to || !out[from] || !out[to] || to < 0 || to >= out.length) return [...slots];
  const moved = out.splice(from, 1)[0] as Slot;
  out.splice(to, 0, moved);
  return reflow(out);
}

/** Delete (FR-26): the clip leaves the edit; the rest reflow. */
export function removeSlot(slots: readonly Slot[], index: number): Slot[] {
  if (!slots[index]) return [...slots];
  const out = slots.slice();
  out.splice(index, 1);
  return reflow(out);
}

/** Append (FR-26): new clips land at the end of the timeline. */
export function appendSlots(slots: readonly Slot[], added: readonly Slot[]): Slot[] {
  if (added.length === 0) return [...slots];
  return reflow([...slots, ...added]);
}

/** Per-slot lock toggle (Flow D "taps the lock icon on slots they like"). */
export function toggleLock(slots: readonly Slot[], index: number): Slot[] {
  const slot = slots[index];
  if (!slot) return [...slots];
  const out = slots.slice();
  out[index] = { ...slot, locked: !slot.locked };
  return out; // positions do not move: no reflow needed
}

/**
 * The trim a manually added or replaced clip gets: photos hold the
 * preferred time (or the default) clamped to the comfort range; videos take
 * their best analysis window — or the head slice inside the ignored edge
 * when analysis is missing (Flow J), so a clip without analysis still lands
 * inside the Stage 07 1..8 s slice range.
 */
export function trimFor(
  media: EditMedia,
  window: AnalysisWindow | null,
  preferredDuration: number | null,
  rate = 1,
): TrimValues {
  const holds = holdsFor(media);

  if (media.kind === "photo") {
    const duration = clamp(r6(preferredDuration ?? holds.fallback), holds.min, holds.max);
    return { sourceIn: 0, sourceOut: 0, duration };
  }

  const wanted = clamp(r6(preferredDuration ?? holds.fallback), holds.min, holds.max) * rate;
  const edge = Math.min(config.analysis.edgeTrimSec, Math.max(0, media.duration / 2));

  let sourceIn = window ? clamp(r6(window.start), 0, media.duration) : r6(edge);
  let end = window ? clamp(r6(window.end), sourceIn, media.duration) : r6(media.duration);

  // No window: prefer the head slice, but play the whole clip when it fits
  // the wish (a short clip should play in full rather than lose its head).
  if (!window && media.duration <= wanted) {
    sourceIn = 0;
    end = r6(media.duration);
  }

  const sourceOut = r6(Math.max(sourceIn, Math.min(end, sourceIn + wanted)));
  return { sourceIn, sourceOut, duration: r6((sourceOut - sourceIn) / rate) };
}

/** A whole slot for a manually added clip (Flow E "adds media"). */
export function makeAddedSlot(
  media: EditMedia & { id: string },
  window: AnalysisWindow | null,
): Slot {
  const trim = trimFor(media, window, null, 1);
  return {
    id: "slot-0", // reflow assigns the real positional id
    mediaId: media.id,
    start: 0,
    duration: trim.duration,
    sourceIn: trim.sourceIn,
    sourceOut: trim.sourceOut,
    locked: false,
    speed: { id: "normal" },
    camera: { id: "none" },
    effect: null,
    transitionOut: null,
    sfx: null,
    fill: fillFor(media),
    // Added by hand outside the plan — the next build's planner assigns roles.
    sectionRole: null,
    beatRole: null,
  };
}

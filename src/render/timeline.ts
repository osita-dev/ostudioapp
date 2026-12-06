/**
 * Timeline helpers for preview (M2): pure functions shared by the stage and
 * the player so both always agree on what is on screen at a given time.
 */
import type { Hit, Project, Slot } from "@/engine/types";
import { integrateRate } from "@/presets/speed";
import { resolveSpeed, resolveTransition } from "@/presets/registry";

/** Total length of a project in seconds. */
export function projectDuration(project: Project): number {
  const last = project.slots[project.slots.length - 1];
  return last ? last.start + last.duration : 0;
}

/** Index of the slot covering `time`, or -1 before the first / at or after the end. */
export function activeSlotIndex(slots: Slot[], time: number): number {
  for (let index = 0; index < slots.length; index++) {
    const slot = slots[index];
    if (time >= slot.start && time < slot.start + slot.duration) return index;
  }
  return -1;
}

/**
 * The freeze hit covering `time`, if any — one rule every consumer reads
 * (sourceTimeAt below, export's frame blending gate), so nothing can hold
 * a frame on one path and not the other.
 */
export function freezeCovering(hits: readonly Hit[] | undefined, time: number): Hit | null {
  if (!hits) return null;
  for (const hit of hits) {
    if (hit.type === "freeze" && time >= hit.time && time < hit.time + hit.duration) return hit;
  }
  return null;
}

/**
 * Source-media time for a slot at timeline time — speed-aware, clamped to
 * the trim. With the project's hits it also applies freeze (P2-M2): while a
 * freeze hit covers `time`, every visible slot holds the source frame it
 * showed at the hit's start — one rule, used by preview's media seeks and
 * export's texture walk, so both paths freeze on the same pixels.
 *
 * P2-M8: source time is the INTEGRAL of the slot's speed curve — a flat
 * rate collapses to the Phase 1 line (sourceIn + τ × rate), a velocity ramp
 * sweeps through its sweep across the slot. Preview and export both arrive
 * here, so they agree by construction (the parity the milestone asks for).
 */
export function sourceTimeAt(slot: Slot, time: number, hits?: readonly Hit[]): number {
  const freeze = freezeCovering(hits, time);
  const at = freeze ? freeze.time : time; // hold the frame the freeze started on
  const consumed = integrateRate(
    resolveSpeed(slot.speed.id),
    slot.speed.params ?? {},
    at - slot.start,
  );
  const raw = slot.sourceIn + consumed;
  return Math.min(Math.max(raw, slot.sourceIn), Math.max(slot.sourceOut, slot.sourceIn));
}

/**
 * The slot's instantaneous playback rate at timeline `time` (P2-M8): what
 * preview's video elements follow (so a 0.4× stretch or a ramp plays
 * smoothly instead of seeking back every sync threshold) and what export's
 * frame blending gates on. Flat presets return their rate; a ramp returns
 * where it currently sits in the sweep. Unknown ids fall back to 1×.
 */
export function speedRateAt(slot: Slot, time: number): number {
  return resolveSpeed(slot.speed.id)?.(time - slot.start, slot.speed.params ?? {}).rate ?? 1;
}

/**
 * Overlap in seconds between an outgoing slot's transition and the next slot,
 * clamped so a transition can never eat more than half of either slot.
 */
export function transitionOverlap(prev: Slot, next: Slot): number {
  if (!prev.transitionOut) return 0;
  const preset = resolveTransition(prev.transitionOut.id);
  if (!preset) return 0;
  const raw = preset.overlapSec(prev.transitionOut.params ?? {});
  return Math.max(0, Math.min(raw, prev.duration / 2, next.duration / 2));
}

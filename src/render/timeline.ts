/**
 * Timeline helpers for preview (M2): pure functions shared by the stage and
 * the player so both always agree on what is on screen at a given time.
 */
import type { Project, Slot } from "@/engine/types";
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

/** Source-media time for a slot at timeline time — speed-aware, clamped to the trim. */
export function sourceTimeAt(slot: Slot, time: number): number {
  const rate =
    resolveSpeed(slot.speed.id)?.(time - slot.start, slot.speed.params ?? {}).rate ?? 1;
  const raw = slot.sourceIn + (time - slot.start) * rate;
  return Math.min(Math.max(raw, slot.sourceIn), Math.max(slot.sourceOut, slot.sourceIn));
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

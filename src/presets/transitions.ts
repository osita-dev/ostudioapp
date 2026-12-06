/**
 * Transition presets (M2, Stage 10): pure functions of time. A transition
 * declares how long it overlaps two slots (overlapSec) and, given the time
 * into that overlap, how opaque the incoming slot is (alpha). The renderer
 * clamps the overlap so a transition can never eat more than half of either
 * slot, so these stay safe for any project.
 */
import { config } from "@/config";

export interface TransitionPreset {
  overlapSec(params: Record<string, number>): number;
  alpha(timeInOverlap: number, params: Record<string, number>): number;
}

/** Hard cut: no overlap, the incoming slot shows at once. */
export const transitionCut: TransitionPreset = {
  overlapSec: () => 0,
  alpha: () => 1,
};

/** Crossfade over params.durationSec, eased with a smoothstep. */
export const transitionFade: TransitionPreset = {
  overlapSec: (params) => params.durationSec ?? config.presets.fadeSec,
  alpha: (timeInOverlap, params) => {
    const duration = params.durationSec ?? config.presets.fadeSec;
    if (duration <= 0) return 1;
    const progress = Math.min(Math.max(timeInOverlap / duration, 0), 1);
    return progress * progress * (3 - 2 * progress);
  },
};

/**
 * Whip (P2-M4, Stage 05 Hype: "glitch and whip transitions"): a fast
 * cross-slot snap. The overlap is short (config.presets.whipSec); the
 * outgoing shot holds, then the incoming one whips in over the middle 60%
 * of the overlap with a smoothstep, so the swap reads as one motion with a
 * hold-then-snap feel instead of a crossfade. Cross-slot like the others,
 * so the slot keeps its own derived sfx (whoosh, via the style map).
 */
export const transitionWhip: TransitionPreset = {
  overlapSec: (params) => params.durationSec ?? config.presets.whipSec,
  alpha: (timeInOverlap, params) => {
    const duration = params.durationSec ?? config.presets.whipSec;
    if (duration <= 0) return 1;
    const p = Math.min(Math.max(timeInOverlap / duration, 0), 1);
    const q = Math.min(Math.max((p - 0.2) / 0.6, 0), 1); // middle 60% only
    return q * q * (3 - 2 * q);
  },
};

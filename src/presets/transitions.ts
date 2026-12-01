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

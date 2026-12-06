/**
 * Cut patterns (P2-M4, addendum Stage 07): the five rhythms the arc planner
 * assigns to sections. `cutPace` answers "how many beats for the next cut in
 * this section, given how many cuts it has already made" - a pure function of
 * the section and the progress counter, so the same plan always cuts the
 * same way. The builder supplies the seeded randomness (steady picks inside
 * its range, burst picks its frame count).
 *
 * All cuts snap to the beat grid through the builder's snapEnd; burst is the
 * one deliberate exception (3-8 frame cuts, config.planner.cuts.burst - the
 * gated exception to config.holds.video.min).
 */
import { config } from "@/config";
import type { PlannedSection } from "./arc";

export type CutPace =
  /** Pick any whole-beat count in the range (steady, drop-cut); `forceAt`
   * pins one cut exactly on the drop when the beat cut would cross it. */
  | { kind: "range"; beats: [number, number]; forceAt?: number }
  /** Take exactly this beat count (accelerating sequence, hold-then-hit). */
  | { kind: "beats"; beats: number }
  /** Off-grid: frame-count cut, gated by config.planner.cuts.burst. */
  | { kind: "burst" };

/**
 * The burst floor (P2-M4): the one deliberate exception to
 * config.holds.video.min. Returns the normal floor when the gate is off, so
 * callers can use it unconditionally.
 */
export function videoFloorSec(): number {
  const burst = config.planner.cuts.burst;
  return burst.enabled ? burst.framesMin / config.canvas.fps : config.holds.video.min;
}

/**
 * The next cut's pacing inside `section`, counting `progress` cuts already
 * made in it (the builder increments per placed slot).
 *
 * - steady / drop-cut: whole beats inside the section's scaled range;
 *   drop-cut additionally returns the drop time when the beat-based cut
 *   would cross it (Stage 07: "a cut and a hit exactly on the drop").
 * - accelerating: the 4-then-2-then-1 sequence (config.planner.cuts),
 *   scaled by Energy and clipped into the range, cycling.
 * - hold-then-hit: a full-range hold, then the shortest cut (Stage 07).
 * - burst: 3-8 frame cuts at canvas fps (off-grid, gated).
 */
export function cutPace(section: PlannedSection, progress: number, drop?: number | null): CutPace {
  const [lo, hi] = section.beatsPerCut;
  switch (section.cutPattern) {
    case "burst":
      return { kind: "burst" };
    case "accelerating": {
      const seq = config.planner.cuts.acceleratingBeats;
      const raw = (seq[progress % seq.length] as number) * section.beatScale;
      const beats = Math.min(Math.max(raw, lo), hi);
      return { kind: "beats", beats: Math.max(1, beats) };
    }
    case "hold-then-hit":
      // Even pass: the long hold. Odd pass: the quick hit on the beat.
      return { kind: "beats", beats: progress % 2 === 0 ? hi : lo };
    case "drop-cut": {
      const at = drop != null && drop > section.start ? drop : undefined;
      return at != null ? { kind: "range", beats: [lo, hi], forceAt: at } : { kind: "range", beats: [lo, hi] };
    }
    case "steady":
    default:
      return { kind: "range", beats: [lo, hi] };
  }
}

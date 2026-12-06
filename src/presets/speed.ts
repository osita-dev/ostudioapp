/**
 * Speed presets (M2, Stage 10): pure functions of time. The rate scales how
 * fast source time passes inside a slot; the M7 style builder picks one of
 * these from the style's allowed lists (Stage 07). P2-M8 adds `ramp` — a
 * time-varying rate the builder wires in around the arc's drop (velocity),
 * not a style pick.
 */
import { config } from "@/config";

export interface SpeedValues {
  rate: number;
}

export type SpeedPreset = (timeInSlot: number, params: Record<string, number>) => SpeedValues;

/** Normal speed. */
export const speedNormal: SpeedPreset = () => ({ rate: 1 });

/** Constant slower rate (M7): stretch fills more wall time from the same source. */
export const speedSlow: SpeedPreset = (_time, params) => ({
  rate: params.rate ?? config.presets.slowRate,
});

/** Constant faster rate (M7): the fast montage cuts and moves quicker. */
export const speedFast: SpeedPreset = (_time, params) => ({
  rate: params.rate ?? config.presets.fastRate,
});

/**
 * Velocity ramp (P2-M8, ER-11): the rate sweeps linearly from `from` to `to`
 * over `sweepSec` seconds of slot time and holds `to` after it. The builder
 * (and any later trim) keeps `sweepSec` equal to the slot's duration, so the
 * sweep completes exactly at the slot's end — the cut landing on the drop —
 * without a single cut moving.
 */
export const speedRamp: SpeedPreset = (time, params) => {
  const from = params.from ?? config.velocity.slowRate;
  const to = params.to ?? config.velocity.rampTo;
  const sweep = params.sweepSec ?? 0;
  if (sweep <= 0) return { rate: to };
  const progress = Math.min(Math.max(time, 0) / sweep, 1);
  return { rate: from + (to - from) * progress };
};

/**
 * Source seconds `seconds` of wall time consumes at this speed: ∫ rate dt
 * from 0 (P2-M8). One integral for every consumer — `sourceTimeAt` (preview
 * seeks and export's texture walk), the tests — so preview and export agree
 * by construction. Flat presets collapse to the Phase 1 line exactly
 * (`seconds × rate`); linear ramps are exact under Simpson's rule too; any
 * future curve integrates to the same value on both paths because there is
 * only this one function.
 */
export function integrateRate(
  preset: SpeedPreset | null,
  params: Record<string, number>,
  seconds: number,
): number {
  if (seconds <= 0) return 0;
  const rate = preset ?? speedNormal; // unknown id renders at 1× (registry rule)
  const atStart = rate(0, params).rate;
  const atEnd = rate(seconds, params).rate;
  if (atStart === atEnd) return seconds * atStart; // constant: exact, as before
  const mid = rate(seconds / 2, params).rate;
  return (seconds / 6) * (atStart + 4 * mid + atEnd); // Simpson: exact through cubics
}

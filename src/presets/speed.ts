/**
 * Speed presets (M2, Stage 10): pure functions of time. The rate scales how
 * fast source time passes inside a slot; the M7 style builder picks one of
 * these from the style's allowed lists (Stage 07).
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

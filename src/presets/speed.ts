/**
 * Speed presets (M2, Stage 10): pure functions of time. The rate scales how
 * fast source time passes inside a slot; the ramping curves belong to the
 * style builder (M7).
 */

export interface SpeedValues {
  rate: number;
}

export type SpeedPreset = (timeInSlot: number, params: Record<string, number>) => SpeedValues;

/** Normal speed. */
export const speedNormal: SpeedPreset = () => ({ rate: 1 });

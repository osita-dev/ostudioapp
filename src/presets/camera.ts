/**
 * Camera presets (M2, Stage 10): pure functions of time. A preset takes the
 * time inside its slot plus params and returns the numbers that feed the
 * renderer (zoom, offset in preview pixels). Every preset has a unit test
 * (Stage 12 convention).
 */
import { config } from "@/config";

export interface CameraValues {
  zoom: number;
  offsetX: number;
  offsetY: number;
}

export type CameraPreset = (timeInSlot: number, params: Record<string, number>) => CameraValues;

/** No movement. */
export const cameraNone: CameraPreset = () => ({ zoom: 1, offsetX: 0, offsetY: 0 });

/** Slow push in from 1 to params.zoomTo across the slot (photos, Stage 07). */
export const cameraPushIn: CameraPreset = (timeInSlot, params) => {
  const zoomTo = params.zoomTo ?? config.presets.pushInZoom;
  const duration = params.durationSec ?? config.holds.photo.default;
  const progress = duration > 0 ? Math.min(Math.max(timeInSlot / duration, 0), 1) : 1;
  return { zoom: 1 + (zoomTo - 1) * progress, offsetX: 0, offsetY: 0 };
};

/** Slow pull out from params.zoomTo back to 1 across the slot (photos, M7). */
export const cameraPullOut: CameraPreset = (timeInSlot, params) => {
  const zoomTo = params.zoomTo ?? config.presets.pullOutZoom;
  const duration = params.durationSec ?? config.holds.photo.default;
  const progress = duration > 0 ? Math.min(Math.max(timeInSlot / duration, 0), 1) : 1;
  return { zoom: zoomTo - (zoomTo - 1) * progress, offsetX: 0, offsetY: 0 };
};

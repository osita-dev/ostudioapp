/**
 * Preset registry (M2, Stage 10: "Presets are registered by id in a
 * registry, and styles reference them by id"). Pure lookup — no DOM. Ids that
 * are not registered resolve to null and callers fall back to the base value
 * instead of failing silently mid-frame.
 */
import { cameraNone, cameraPushIn, type CameraPreset } from "./camera";
import { transitionCut, transitionFade, type TransitionPreset } from "./transitions";
import { speedNormal, type SpeedPreset } from "./speed";

const camera: Record<string, CameraPreset> = {
  none: cameraNone,
  "push-in": cameraPushIn,
};

const transition: Record<string, TransitionPreset> = {
  cut: transitionCut,
  fade: transitionFade,
};

const speed: Record<string, SpeedPreset> = {
  normal: speedNormal,
};

export function resolveCamera(id: string): CameraPreset | null {
  return camera[id] ?? null;
}

export function resolveTransition(id: string): TransitionPreset | null {
  return transition[id] ?? null;
}

export function resolveSpeed(id: string): SpeedPreset | null {
  return speed[id] ?? null;
}

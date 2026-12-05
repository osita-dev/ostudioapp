/**
 * Preset registry (M2, Stage 10: "Presets are registered by id in a
 * registry, and styles reference them by id"). Pure lookup — no DOM. Ids that
 * are not registered resolve to null and callers fall back to the base value
 * instead of failing silently mid-frame.
 */
import { cameraNone, cameraPullOut, cameraPushIn, type CameraPreset } from "./camera";
import { transitionCut, transitionFade, type TransitionPreset } from "./transitions";
import { speedFast, speedNormal, speedSlow, type SpeedPreset } from "./speed";
import {
  glitchEffect,
  grainEffect,
  shakeEffect,
  vignetteEffect,
  type GlitchValues,
  type GrainValues,
  type ShakeValues,
  type VignetteValues,
} from "./effects";
import { textFadeUp, textPop, textSlide, textTypewriter, type TextPreset } from "./text";

const camera: Record<string, CameraPreset> = {
  none: cameraNone,
  "push-in": cameraPushIn,
  "pull-out": cameraPullOut,
};

const transition: Record<string, TransitionPreset> = {
  cut: transitionCut,
  fade: transitionFade,
};

const speed: Record<string, SpeedPreset> = {
  normal: speedNormal,
  slow: speedSlow,
  fast: speedFast,
};

/** M12: effect ids every UI list must draw from (Stage 14: registered only). */
type EffectFn =
  | ((timeInSlot: number, params: Record<string, number>) => ShakeValues)
  | ((timeInSlot: number, params: Record<string, number>) => GlitchValues)
  | ((timeInSlot: number, params: Record<string, number>) => GrainValues)
  | ((timeInSlot: number, params: Record<string, number>) => VignetteValues);

const effect: Record<string, EffectFn> = {
  shake: shakeEffect,
  glitch: glitchEffect,
  grain: grainEffect,
  vignette: vignetteEffect,
};

const textAnimation: Record<string, TextPreset> = {
  "fade-up": textFadeUp,
  pop: textPop,
  slide: textSlide,
  typewriter: textTypewriter,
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

export function resolveEffect(id: string): EffectFn | null {
  return effect[id] ?? null;
}

export function resolveTextAnimation(id: string): TextPreset | null {
  return textAnimation[id] ?? null;
}

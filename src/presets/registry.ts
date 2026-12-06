/**
 * Preset registry (M2, Stage 10: "Presets are registered by id in a
 * registry, and styles reference them by id"). Pure lookup — no DOM. Ids that
 * are not registered resolve to null and callers fall back to the base value
 * instead of failing silently mid-frame.
 */
import { cameraNone, cameraPullOut, cameraPushIn, type CameraPreset } from "./camera";
import { transitionCut, transitionFade, transitionWhip, type TransitionPreset } from "./transitions";
import { speedFast, speedNormal, speedRamp, speedSlow, type SpeedPreset } from "./speed";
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
import {
  cleanLook,
  filmicLook,
  naturalLook,
  punchyLook,
  warmLook,
  type LookFn,
} from "./looks";
import { textFadeUp, textPop, textSlide, textTypewriter, type TextPreset } from "./text";

const camera: Record<string, CameraPreset> = {
  none: cameraNone,
  "push-in": cameraPushIn,
  "pull-out": cameraPullOut,
};

const transition: Record<string, TransitionPreset> = {
  cut: transitionCut,
  fade: transitionFade,
  whip: transitionWhip, // P2-M4: ships as a cross-slot transition preset
};

const speed: Record<string, SpeedPreset> = {
  normal: speedNormal,
  slow: speedSlow,
  fast: speedFast,
  // P2-M8: velocity ramp — resolved like every preset, wired by the builder.
  ramp: speedRamp,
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

/** P2-M5: the color-grade looks the recipes and styles reference by id. */
const look: Record<string, LookFn> = {
  punchy: punchyLook,
  warm: warmLook,
  clean: cleanLook,
  natural: naturalLook,
  filmic: filmicLook,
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

/** P2-M5: a look id every UI list and the stage must draw from registered. */
export function resolveLook(id: string): LookFn | null {
  return look[id] ?? null;
}

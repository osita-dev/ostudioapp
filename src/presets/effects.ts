/**
 * Effect presets (M12, Stage 07 style examples + Stage 07: "effects and
 * transitions are pure functions of time, used identically by preview and
 * export"). Each function takes the time inside the slot carrying the
 * effect and returns the values the renderer feeds that frame — the same
 * inputs give the same outputs in preview and export, which is what keeps
 * the Stage 15 "preview and exported video match" line true.
 *
 * The style builder picks these from `style.allowed.effects` with the
 * heavy-effect cap already in place (M7); `heavyEffectIds` marks the two
 * impact-style effects.
 *
 * All values are bounded and finite at every time (Stage 15: "output stays
 * within expected ranges over time and starts and ends cleanly"): shake
 * decays toward stillness, glitch rides smooth bursts, grain and vignette
 * are constant looks.
 */
import { config } from "@/config";

/** Camera shake: a decaying tremor, in fractions of the canvas. */
export interface ShakeValues {
  offsetX: number;
  offsetY: number;
}

/** Glitch: per-frame intensity 0..1 the shader multiplies its scales by. */
export interface GlitchValues {
  amount: number;
  seed: number;
}

/** Film grain: NoiseFilter amount 0..1 and a per-step seed. */
export interface GrainValues {
  amount: number;
  seed: number;
}

/** Vignette: darkening strength 0..1. */
export interface VignetteValues {
  strength: number;
}

export const shakeEffect: (timeInSlot: number, params: Record<string, number>) => ShakeValues = (
  timeInSlot,
  params,
) => {
  const amplitude = params.amplitudeRatio ?? config.effects.shake.amplitudeRatio;
  const frequency = params.frequency ?? config.effects.shake.frequency;
  const decay = params.decay ?? config.effects.shake.decay;
  const t = Math.max(timeInSlot, 0);
  const envelope = Math.exp(-decay * t);
  const phase = 2 * Math.PI * frequency * t;
  return {
    offsetX: amplitude * envelope * Math.sin(phase),
    offsetY: amplitude * envelope * Math.sin(phase * 0.85 + 1.3),
  };
};

export const glitchEffect: (timeInSlot: number, params: Record<string, number>) => GlitchValues = (
  timeInSlot,
  params,
) => {
  const peaksPerSec = params.peaksPerSec ?? config.effects.glitch.peaksPerSec;
  const baseLevel = params.baseLevel ?? config.effects.glitch.baseLevel;
  const t = Math.max(timeInSlot, 0);
  // Smooth periodic bursts — deterministic, so both render paths match.
  const burst = Math.pow(Math.sin(Math.PI * t * peaksPerSec), 6);
  return {
    amount: Math.min(1, baseLevel + (1 - baseLevel) * burst),
    seed: Math.floor(t * 100),
  };
};

export const grainEffect: (timeInSlot: number, params: Record<string, number>) => GrainValues = (
  timeInSlot,
  params,
) => {
  const amount = params.amount ?? config.effects.grain.amount;
  const seedStep = params.seedStep ?? config.effects.grain.seedStep;
  const t = Math.max(timeInSlot, 0);
  // 17 pattern steps per second: film-like flicker, identical in both paths.
  return { amount, seed: Math.floor(t * seedStep) + 1 };
};

export const vignetteEffect: (timeInSlot: number, params: Record<string, number>) => VignetteValues = (
  timeInSlot,
  params,
) => {
  void timeInSlot; // a steady look: constant strength for the whole slot
  return { strength: params.strength ?? config.effects.vignette.strength };
};

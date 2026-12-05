/**
 * Text animation presets (M12, FR-27 "basic animated text (titles)"):
 * pure functions of time, same contract as every other preset (Stage 10 /
 * Stage 07 — "effects and transitions are pure functions of time, used
 * identically by preview and export"). The four ids the brief names on
 * TextItem.animation: fade up, pop, slide, typewriter.
 *
 * Every preset runs through an in/hold/out envelope that can never
 * overlap (in and out are each clamped to half the item's duration), so an
 * item always starts invisible and ends invisible — Stage 15: "output stays
 * within expected ranges over time and starts and ends cleanly".
 *
 * Offsets are FRACTIONS of the canvas (dx of width, dy of height), so the
 * same numbers draw identically at preview and export size (FR-30).
 */
import { config } from "@/config";

export interface TextValues {
  alpha: number; // 0..1
  dx: number; // fraction of width
  dy: number; // fraction of height
  scale: number; // multiplier, > 0
  /** Typewriter: share of the string revealed (1 = fully typed). */
  typeProgress: number;
}

export type TextPreset = (timeInItem: number, params: Record<string, number>) => TextValues;

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function smooth(p: number): number {
  const t = clamp01(p);
  return t * t * (3 - 2 * t);
}

function easeOut(p: number): number {
  const t = clamp01(p);
  return 1 - (1 - t) * (1 - t);
}

interface Envelope {
  /** 0..1 through the in phase (1 once past it). */
  inP: number;
  /** 0..1 through the out phase (0 before it starts). */
  outP: number;
  /** The item's duration (seconds), never below an epsilon. */
  duration: number;
  /** True when time is outside [0, duration] — nothing may show. */
  outside: boolean;
}

function envelope(timeInItem: number, params: Record<string, number>): Envelope {
  const duration = Math.max(params.durationSec ?? 0, 0.001);
  const inSec = Math.min(config.text.inSec, duration / 2);
  const outSec = Math.min(config.text.outSec, duration / 2);
  return {
    inP: clamp01(timeInItem / inSec),
    outP: clamp01((timeInItem - (duration - outSec)) / outSec),
    duration,
    outside: timeInItem < 0 || timeInItem > duration,
  };
}

/** Shared 0 → 1 → 0 alpha over in/hold/out. */
function alphaOf(env: Envelope): number {
  if (env.outside) return 0;
  return smooth(env.inP) * (1 - smooth(env.outP));
}

/** Fade up (the default): rises from below, then lifts away while fading. */
export const textFadeUp: TextPreset = (timeInItem, params) => {
  const env = envelope(timeInItem, params);
  const rise = params.riseRatio ?? config.text.animations.riseRatio;
  const inDy = rise * (1 - smooth(env.inP));
  const outDy = -rise * smooth(env.outP);
  return { alpha: alphaOf(env), dx: 0, dy: env.outside ? 0 : inDy + outDy, scale: 1, typeProgress: 1 };
};

/** Pop: springs in from small, settles, shrinks back out. */
export const textPop: TextPreset = (timeInItem, params) => {
  const env = envelope(timeInItem, params);
  const from = params.popFrom ?? config.text.animations.popFrom;
  const overshoot = params.popOvershoot ?? config.text.animations.popOvershoot;
  let scale = 1;
  if (!env.outside) {
    const inScale = from + (1 - from) * easeOut(env.inP) + (overshoot - 1) * Math.sin(Math.PI * env.inP);
    const outScale = from + (1 - from) * (1 - env.outP);
    scale = env.outP > 0 ? outScale : inScale;
  }
  return { alpha: alphaOf(env), dx: 0, dy: 0, scale: Math.max(scale, 0.01), typeProgress: 1 };
};

/** Slide: sweeps in from the right, exits to the left. */
export const textSlide: TextPreset = (timeInItem, params) => {
  const env = envelope(timeInItem, params);
  const travel = params.slideRatio ?? config.text.animations.slideRatio;
  const inDx = travel * (1 - smooth(env.inP));
  const outDx = -travel * smooth(env.outP);
  return { alpha: alphaOf(env), dx: env.outside ? 0 : inDx + outDx, dy: 0, scale: 1, typeProgress: 1 };
};

/** Typewriter: types itself in over a share of the duration, then fades out. */
export const textTypewriter: TextPreset = (timeInItem, params) => {
  const env = envelope(timeInItem, params);
  const revealRatio = clamp01(params.typeRevealRatio ?? config.text.animations.typeRevealRatio);
  const revealSec = Math.max(env.duration * revealRatio, 0.001);
  const progress = env.outside ? 0 : clamp01(timeInItem / revealSec);
  // Fully typed by the time the out phase begins, whatever the ratio said.
  const typeProgress = env.outP > 0 ? 1 : progress;
  return {
    alpha: env.outside ? 0 : env.outP > 0 ? 1 - smooth(env.outP) : 1,
    dx: 0,
    dy: 0,
    scale: 1,
    typeProgress,
  };
};

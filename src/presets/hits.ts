/**
 * Hit presets (P2-M2 / addendum M14, Stage 10: "new hit presets (flash,
 * punch, shake, glitch, whip, freeze) as pure functions with attack and
 * decay envelopes"). Every hit is a one-shot envelope over its own local
 * time: same hit + same time → the same values in preview and export, which
 * is what keeps the Stage 15 parity line true for hits.
 *
 * The renderer composes every active hit into one frame state (scales
 * multiply, offsets add, flash and glitch take the max) — hits are events on
 * the timeline, not per-slot styles, so they read from `project.hits` and
 * never fork the render path. Freeze is data here; the source-time override
 * lives in render/timeline.ts so preview's media seeks and export's texture
 * walk freeze on the same rule.
 *
 * All outputs are bounded and finite over every time (Stage 15: "output
 * stays within expected ranges and starts and ends cleanly"): envelopes are
 * exactly 0 outside [0, duration).
 */
import { config } from "@/config";
import type { Hit, HitType } from "@/engine/types";

/** What one hit contributes to the frame it lands on. */
export interface HitValues {
  /** White flash overlay strength, 0..1. */
  flash: number;
  /** Extra zoom multiplier over camera and fill (1 = none). */
  scale: number;
  /** Shake displacement in fractions of the canvas. */
  offsetX: number;
  offsetY: number;
  /** Glitch shader amount 0..1 and its per-frame seed. */
  glitch: number;
  seed: number;
  /** 1 while a freeze hit holds the picture (consumed by sourceTimeAt). */
  frozen: number;
}

/** Every field at rest — what an inactive or unknown hit contributes. */
export const hitRest: HitValues = Object.freeze({
  flash: 0,
  scale: 1,
  offsetX: 0,
  offsetY: 0,
  glitch: 0,
  seed: 0,
  frozen: 0,
});

/**
 * The shared attack/decay envelope: a linear rise over `attackSec` (capped
 * to half the window so decay always exists), then a power decay that lands
 * exactly on 0 at `duration`. Exactly 0 outside (0, duration), bounded 0..1
 * inside — deterministic math, no randomness anywhere.
 */
export function hitEnvelope(
  t: number,
  duration: number,
  attackSec: number,
  decay: number,
): number {
  if (!(duration > 0) || t <= 0 || t >= duration) return 0;
  const attack = Math.min(Math.max(attackSec, 0), duration / 2);
  if (t < attack) return t / attack;
  const p = (t - attack) / (duration - attack);
  return Math.pow(1 - p, decay);
}

/** Stable per-hit hash so two glitch hits seed differently but repeatably. */
function hitSeedSalt(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i += 1) h = (h * 31 + id.charCodeAt(i)) | 0;
  return Math.abs(h) % 10000;
}

type HitPreset = (localTime: number, hit: Hit) => HitValues;

/** A white blow-out over the whole frame, sized by intensity. */
const flashHit: HitPreset = (t, hit) => {
  const p = config.hits.flash;
  const amount = hitEnvelope(t, hit.duration, p.attackSec, p.decay) * hit.intensity;
  return { ...hitRest, flash: Math.min(1, Math.max(0, amount)) };
};

/** A quick zoom-in spike and settle (a "snap" punch). */
const snapZoomHit: HitPreset = (t, hit) => {
  const p = config.hits.snapZoom;
  const e = hitEnvelope(t, hit.duration, p.attackSec, p.decay);
  return { ...hitRest, scale: 1 + p.peak * e * hit.intensity };
};

/** A stronger, slightly slower in-and-out punch. */
const zoomPunchHit: HitPreset = (t, hit) => {
  const p = config.hits.zoomPunch;
  const e = hitEnvelope(t, hit.duration, p.attackSec, p.decay);
  return { ...hitRest, scale: 1 + p.peak * e * hit.intensity };
};

/** A one-shot decaying tremor (same oscillation vocabulary as effects.shake). */
const shakeHit: HitPreset = (t, hit) => {
  const p = config.hits.shake;
  const e = hitEnvelope(t, hit.duration, p.attackSec, p.decay);
  const amp = p.amplitudeRatio * e * hit.intensity;
  const phase = 2 * Math.PI * p.frequency * t;
  return {
    ...hitRest,
    offsetX: amp * Math.sin(phase),
    offsetY: amp * Math.sin(phase * 0.85 + 1.3),
  };
};

/** A shader glitch burst: intensity envelope + a deterministic frame seed. */
const glitchHit: HitPreset = (t, hit) => {
  const p = config.hits.glitch;
  const e = hitEnvelope(t, hit.duration, p.attackSec, p.decay);
  const amount = Math.min(1, p.peak * e * hit.intensity);
  return {
    ...hitRest,
    glitch: amount,
    seed: (hitSeedSalt(hit.id) + Math.floor(t * 100)) % 10000,
  };
};

/** The picture holds: source time is frozen for the whole window (data). */
const freezeHit: HitPreset = (t, hit) => ({
  ...hitRest,
  frozen: t >= 0 && t < hit.duration ? 1 : 0,
});

const hitPresets: Record<HitType, HitPreset> = {
  flash: flashHit,
  "snap-zoom": snapZoomHit,
  "zoom-punch": zoomPunchHit,
  shake: shakeHit,
  glitch: glitchHit,
  freeze: freezeHit,
};

/** Registry lookup (Stage 10: registered ids only; null → rest values). */
export function resolveHit(type: string): HitPreset | null {
  return hitPresets[type as HitType] ?? null;
}

/** Is the hit's window covering `time`? (start inclusive, end exclusive). */
export function isHitActive(hit: Hit, time: number): boolean {
  return time >= hit.time && time < hit.time + hit.duration;
}

/** Every hit covering `time`, in project order (a handful — a filter is fine). */
export function activeHits(hits: readonly Hit[], time: number): Hit[] {
  return hits.filter((hit) => isHitActive(hit, time));
}

/**
 * The frame values one hit contributes at `time`: rest outside its window,
 * the preset's envelope inside it, rest again for an unknown type.
 */
export function evaluateHit(hit: Hit, time: number): HitValues {
  if (!isHitActive(hit, time)) return { ...hitRest };
  const preset = resolveHit(hit.type);
  if (!preset) return { ...hitRest };
  return preset(time - hit.time, hit);
}

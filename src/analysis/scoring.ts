/**
 * Score normalisation (M4, Stage 07): turns the RAW metrics cached in
 * MediaAnalysis into 0..1 scores using the config bands, then combines them
 * into the window score. Pure and deterministic — retuning any band in
 * config.ts rescores the cached samples without decoding the footage again.
 */
import { config } from "@/config";
import type { AnalysisSample } from "@/engine/types";

/** Laplacian variance → 0..1. Log scale: a little blur costs a lot. */
export function normSharp(sharp: number): number {
  if (sharp <= 0) return 0;
  return Math.min(1, Math.log1p(sharp) / Math.log1p(config.analysis.sharpRef));
}

/** Mean luma → 0..1: full inside the configured band, 0 at black and white. */
export function normLuma(luma: number): number {
  const { fullMin, fullMax } = config.analysis.luma;
  if (luma <= 0) return 0;
  if (luma < fullMin) return luma / fullMin;
  if (luma <= fullMax) return 1;
  if (luma >= 255) return 0;
  return (255 - luma) / (255 - fullMax);
}

/** Motion diff → 0..1: still scores `still`, `ideal` scores 1, `max`+ scores 0 (shake). */
export function normMotion(motion: number): number {
  const { ideal, max, still } = config.analysis.motion;
  if (motion <= 0) return still;
  if (motion <= ideal) return still + (1 - still) * (motion / ideal);
  if (motion >= max) return 0;
  return 1 - (motion - ideal) / (max - ideal);
}

/** Loudness in dBFS → 0..1 across the configured sound band. */
export function normLoud(db: number): number {
  const { floorDb, fullDb } = config.analysis.sound;
  if (db <= floorDb) return 0;
  if (db >= fullDb) return 1;
  return (db - floorDb) / (fullDb - floorDb);
}

/**
 * Combined score of the samples inside one window (Stage 07): the weighted
 * sharp + luma + motion mean, plus the window's sound part — loudness with a
 * bonus for voice-band energy, since speech is content. Weights sum to 1, so
 * the result stays in 0..1.
 */
export function windowScore(samples: readonly AnalysisSample[]): number {
  if (samples.length === 0) return 0;
  const weights = config.analysis.weights;
  const { speechBoost } = config.analysis.sound;

  let sharp = 0;
  let luma = 0;
  let motion = 0;
  let loud = 0;
  let speech = 0;
  for (const sample of samples) {
    sharp += normSharp(sample.sharp);
    luma += normLuma(sample.luma);
    motion += normMotion(sample.motion);
    loud += normLoud(sample.loud);
    speech += sample.speech;
  }
  const n = samples.length;
  const sound = Math.min(1, loud / n + speechBoost * (speech / n));
  return weights.sharp * (sharp / n) + weights.luma * (luma / n) + weights.motion * (motion / n) + weights.sound * sound;
}

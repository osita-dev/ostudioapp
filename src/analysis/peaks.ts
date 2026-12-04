/**
 * Waveform peaks for the timeline's music row (M10, Stage 08 `peaks`).
 * Streams the same interleaved PCM chunks the beat worker already decodes
 * and pools the maximum absolute sample into one bucket per
 * config.sound.peaksPerSec — the envelope the waveform row draws.
 *
 * Pure maths over typed arrays (Stage 14 rule 8): the worker only feeds it
 * chunks, so the whole extractor unit-tests in node against synthesised
 * buffers, like EnergyExtractor beside it.
 */
import { config } from "@/config";

/**
 * Max-abs pooling at a fixed bucket grid. `addInterleaved` mirrors
 * EnergyExtractor's contract: one interleaved chunk that starts at
 * `timestamp` seconds with `sampleRate` — each frame lands in the bucket
 * `floor(t * peaksPerSec)`, so chunk boundaries never split a bucket's max.
 */
export class PeaksExtractor {
  private readonly perSec = config.sound.peaksPerSec;
  private buckets = new Map<number, number>();
  private lastT = 0;

  addInterleaved(data: Float32Array, channels: number, timestamp: number, sampleRate: number): void {
    if (channels <= 0 || sampleRate <= 0 || data.length === 0) return;
    const frames = Math.floor(data.length / channels);
    for (let frame = 0; frame < frames; frame += 1) {
      // The chunk's timestamp is its first frame; later frames advance by 1/sr.
      const t = timestamp + frame / sampleRate;
      const index = Math.floor(t * this.perSec);
      let peak = this.buckets.get(index) ?? 0;
      for (let channel = 0; channel < channels; channel += 1) {
        const abs = Math.abs(data[frame * channels + channel] as number);
        if (abs > peak) peak = abs;
      }
      this.buckets.set(index, peak);
      this.lastT = Math.max(this.lastT, t);
    }
  }

  /**
   * Dense 0..1-ish peaks from time 0 through the last frame heard — the
   * row's x-axis is project time, so every bucket from 0 to the end exists
   * even where the track was silent.
   */
  finish(): number[] {
    const lastIndex = Math.max(0, Math.floor(this.lastT * this.perSec));
    const out = new Array<number>(lastIndex + 1);
    for (let i = 0; i <= lastIndex; i += 1) out[i] = this.buckets.get(i) ?? 0;
    return out;
  }
}

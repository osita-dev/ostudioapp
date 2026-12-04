/**
 * M10 (Stage 08 `peaks`, Stage 14 rule 8): the timeline's waveform row is
 * drawn from these max-pooled peaks, so the extractor must place each
 * frame's amplitude in the right time bucket regardless of chunking.
 */
import { describe, expect, it } from "vitest";
import { PeaksExtractor } from "@/analysis/peaks";
import { config } from "@/config";

const PPS = config.sound.peaksPerSec;

/** Interleaved stereo frames: one amplitude for L, another for R. */
function chunk(startFrame: number, frames: number, left: number, right: number, sampleRate: number): {
  data: Float32Array<ArrayBuffer>;
  channels: number;
  timestamp: number;
  sampleRate: number;
} {
  const data = new Float32Array(frames * 2);
  for (let i = 0; i < frames; i += 1) {
    data[i * 2] = left;
    data[i * 2 + 1] = right;
  }
  return { data, channels: 2, timestamp: startFrame / sampleRate, sampleRate };
}

describe("PeaksExtractor", () => {
  it("pools max-abs per bucket across channels", () => {
    const extractor = new PeaksExtractor();
    const sr = 1000; // bucket i covers frames [40i, 40(i+1)) at 25 peaks/sec
    const first = chunk(0, 40, 0.2, 0.7, sr);
    extractor.addInterleaved(first.data, first.channels, first.timestamp, first.sampleRate);
    const peaks = extractor.finish();
    expect(peaks).toHaveLength(1); // one bucket: 40 frames = 0.04 s < 1/25
    expect(peaks[0]).toBeCloseTo(0.7, 6);
    expect(PPS).toBeGreaterThan(0);
  });

  it("spans buckets at the configured resolution with silence for gaps", () => {
    const extractor = new PeaksExtractor();
    const sr = 1000;
    // Frames 0..39: peak 0.5 (bucket 0). A gap, then frames 100..139: 0.9.
    const a = chunk(0, 40, 0.5, 0.1, sr);
    extractor.addInterleaved(a.data, a.channels, a.timestamp, a.sampleRate);
    const b = chunk(100, 40, 0.9, 0.1, sr);
    extractor.addInterleaved(b.data, b.channels, b.timestamp, b.sampleRate);

    const peaks = extractor.finish();
    const lastIndex = Math.floor((140 / sr) * PPS);
    expect(peaks).toHaveLength(lastIndex + 1);
    expect(peaks[0]).toBeCloseTo(0.5, 6);
    expect(peaks[Math.floor((100 / sr) * PPS)]).toBeCloseTo(0.9, 6);
    // Frames 40..99 never arrived: dense zeros keep the row's x-axis honest.
    expect(peaks[Math.floor((60 / sr) * PPS)]).toBe(0);
  });

  it("is chunk-boundary agnostic: one long chunk and many small ones match", () => {
    const sr = 1000;
    const one = new PeaksExtractor();
    const all = chunk(0, 200, 0.3, 0.6, sr);
    one.addInterleaved(all.data, all.channels, all.timestamp, all.sampleRate);

    const many = new PeaksExtractor();
    for (let start = 0; start < 200; start += 17) {
      const part = chunk(start, Math.min(17, 200 - start), 0.3, 0.6, sr);
      many.addInterleaved(part.data, part.channels, part.timestamp, part.sampleRate);
    }

    expect(many.finish()).toEqual(one.finish());
    expect(one.finish().some((peak) => peak === 0)).toBe(false); // dense so far
  });

  it("ignores empty or invalid chunks", () => {
    const extractor = new PeaksExtractor();
    extractor.addInterleaved(new Float32Array(0), 2, 0, 1000);
    extractor.addInterleaved(new Float32Array(8), 0, 0, 1000);
    extractor.addInterleaved(new Float32Array(8), 2, 0, 0);
    expect(extractor.finish()).toEqual([0]); // nothing heard: one empty bucket
  });
});

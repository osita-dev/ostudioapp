/**
 * M4 analysis scoring (Stage 07 rules, Stage 14 rule 8): the pure visual and
 * audio maths — Laplacian sharpness, luma/motion/loudness bands, the FFT and
 * the voice-band speech check — against hand-built signals.
 */
import { describe, expect, it } from "vitest";
import { AudioBucketScorer, fft } from "../src/analysis/audioScore";
import { normLoud, normLuma, normMotion, normSharp, windowScore } from "../src/analysis/scoring";
import { laplacianVariance, meanAbsDiff, meanLuma, toGray } from "../src/analysis/visualScore";
import { config } from "../src/config";
import type { AnalysisSample } from "../src/engine/types";

function solidRgba(
  width: number,
  height: number,
  pixel: (x: number, y: number) => [number, number, number],
): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b] = pixel(x, y);
      const p = (y * width + x) * 4;
      data[p] = r;
      data[p + 1] = g;
      data[p + 2] = b;
      data[p + 3] = 255;
    }
  }
  return data;
}

function sample(overrides: Partial<AnalysisSample>): AnalysisSample {
  return { t: 0, sharp: 100, luma: 128, motion: 5, loud: -20, speech: 0, ...overrides };
}

/** One second of a sine at `frequency`, mono, at 48 kHz. */
function sine(seconds: number, frequency: number, amplitude: number): Float32Array {
  const rate = 48000;
  const frames = Math.round(seconds * rate);
  const data = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    data[i] = amplitude * Math.sin((2 * Math.PI * frequency * i) / rate);
  }
  return data;
}

describe("visual scoring", () => {
  it("converts RGBA to luma with the Rec.709 weights", () => {
    expect(toGray(solidRgba(4, 4, () => [255, 255, 255]), 4, 4)[0]).toBeCloseTo(255, 3);
    expect(toGray(solidRgba(4, 4, () => [0, 0, 0]), 4, 4)[0]).toBeCloseTo(0, 3);
    // pure red: 0.2126 × 255
    expect(toGray(solidRgba(4, 4, () => [255, 0, 0]), 4, 4)[0]).toBeCloseTo(54.213, 2);
  });

  it("scores a flat frame as zero sharpness and a checkerboard as very sharp", () => {
    const flat = toGray(solidRgba(16, 16, () => [128, 128, 128]), 16, 16);
    expect(laplacianVariance(flat, 16, 16)).toBe(0);

    const checker = toGray(
      solidRgba(16, 16, (x, y) => {
        const v = (x + y) % 2 === 0 ? 0 : 255;
        return [v, v, v];
      }),
      16,
      16,
    );
    expect(laplacianVariance(checker, 16, 16)).toBeGreaterThan(10_000);
  });

  it("measures brightness and neighbouring-sample motion", () => {
    expect(meanLuma(toGray(solidRgba(8, 8, () => [100, 100, 100]), 8, 8))).toBeCloseTo(100, 3);
    const a = new Float32Array([0, 10, 20]);
    const b = new Float32Array([0, 0, 0]);
    expect(meanAbsDiff(a, a)).toBe(0);
    expect(meanAbsDiff(a, b)).toBeCloseTo(10, 6); // (0 + 10 + 20) / 3
  });
});

describe("score normalisation (config bands)", () => {
  it("normalises sharpness from 0 to 1 at the configured reference", () => {
    expect(normSharp(0)).toBe(0);
    expect(normSharp(-5)).toBe(0);
    expect(normSharp(config.analysis.sharpRef)).toBeCloseTo(1, 10);
    expect(normSharp(50)).toBeLessThan(normSharp(400));
    expect(normSharp(100_000)).toBe(1); // clamped
  });

  it("gives full luma inside the band and 0 at black and white", () => {
    expect(normLuma(0)).toBe(0);
    expect(normLuma(255)).toBe(0);
    expect(normLuma(128)).toBe(1);
    expect(normLuma(32)).toBeCloseTo(0.5, 6);
    expect(normLuma(224)).toBeCloseTo(31 / 63, 6);
  });

  it("scores still motion low, ideal motion 1 and shake 0 (Stage 07)", () => {
    const { ideal, max, still } = config.analysis.motion;
    expect(normMotion(0)).toBeCloseTo(still, 6);
    expect(normMotion(ideal)).toBeCloseTo(1, 6);
    expect(normMotion(max)).toBe(0);
    expect(normMotion(max + 20)).toBe(0);
    expect(normMotion(ideal / 2)).toBeCloseTo(still + (1 - still) / 2, 6);
  });

  it("maps loudness across the configured dB band", () => {
    const { floorDb, fullDb } = config.analysis.sound;
    expect(normLoud(-100)).toBe(0);
    expect(normLoud(floorDb)).toBe(0);
    expect(normLoud(fullDb)).toBe(1);
    expect(normLoud(0)).toBe(1);
    expect(normLoud((floorDb + fullDb) / 2)).toBeCloseTo(0.5, 6);
  });

  it("ranks a sharp, well-lit, moving, audible window above a bad one", () => {
    const bad = windowScore([
      sample({ t: 0, sharp: 0, luma: 8, motion: 0, loud: -100, speech: 0 }),
      sample({ t: 0.33, sharp: 0, luma: 8, motion: 0, loud: -100, speech: 0 }),
    ]);
    const good = windowScore([
      sample({ t: 0, sharp: 2000, luma: 128, motion: 6, loud: -10, speech: 0.8 }),
      sample({ t: 0.33, sharp: 2000, luma: 128, motion: 6, loud: -10, speech: 0.8 }),
    ]);
    expect(bad).toBeGreaterThanOrEqual(0);
    expect(good).toBeLessThanOrEqual(1);
    expect(good).toBeGreaterThan(bad + 0.5);
    expect(windowScore([])).toBe(0);
  });
});

describe("audio scoring", () => {
  it("puts a sine's energy in its own FFT bin", () => {
    const n = 512;
    const k = 64;
    const re = new Float32Array(n);
    const im = new Float32Array(n);
    for (let i = 0; i < n; i++) re[i] = Math.sin((2 * Math.PI * k * i) / n);
    fft(re, im);
    let peakBin = 0;
    let peak = -1;
    for (let i = 0; i <= n / 2; i++) {
      const power = re[i] * re[i] + im[i] * im[i];
      if (power > peak) {
        peak = power;
        peakBin = i;
      }
    }
    expect(peakBin).toBe(k);
  });

  it("rejects a non-power-of-two FFT length", () => {
    expect(() => fft(new Float32Array(300), new Float32Array(300))).toThrow();
  });

  it("reads loudness and voice-band ratio from a bucket", () => {
    const rate = 48000;
    const scorer = new AudioBucketScorer(config.analysis.sampleIntervalSec);
    scorer.addInterleaved(sine(0.5, 440, 0.1), 1, 0, rate);
    const scores = scorer.result();
    const bucket = scores.get(0);
    expect(bucket).toBeDefined();
    // 0.1 amplitude sine → RMS 0.0707 → about -23 dBFS, inside the band.
    expect(bucket?.loud).toBeCloseTo(-23, 0);
    // 440 Hz sits in the voice band, so most energy counts as speech.
    expect(bucket?.speech).toBeGreaterThan(0.5);
    expect(bucket?.speech).toBeLessThanOrEqual(1);
  });

  it("keeps bass out of the voice band and silence at the floor", () => {
    const scorer = new AudioBucketScorer(config.analysis.sampleIntervalSec);
    scorer.addInterleaved(sine(0.5, 80, 0.1), 1, 0, 48000);
    const bass = scorer.result().get(0);
    expect(bass?.speech).toBeLessThan(config.analysis.speech.ratioMin);

    const quiet = new AudioBucketScorer(config.analysis.sampleIntervalSec);
    quiet.addInterleaved(new Float32Array(24_000), 1, 0, 48000);
    const silence = quiet.result().get(0);
    expect(silence?.loud).toBe(config.analysis.loudMinDb);
    expect(silence?.speech).toBe(0);
  });

  it("mixes interleaved stereo down to one mono reading", () => {
    const monoSine = sine(0.5, 440, 0.1);
    const stereo = new Float32Array(monoSine.length * 2);
    for (let i = 0; i < monoSine.length; i++) {
      stereo[i * 2] = monoSine[i];
      stereo[i * 2 + 1] = monoSine[i];
    }
    const a = new AudioBucketScorer(config.analysis.sampleIntervalSec);
    a.addInterleaved(monoSine, 1, 0, 48000);
    const b = new AudioBucketScorer(config.analysis.sampleIntervalSec);
    b.addInterleaved(stereo, 2, 0, 48000);
    expect(b.result().get(0)?.loud).toBeCloseTo(a.result().get(0)?.loud ?? NaN, 3);
    expect(b.result().get(0)?.speech).toBeCloseTo(a.result().get(0)?.speech ?? NaN, 3);
  });
});

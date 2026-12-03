/**
 * M4 window search and speech ranges (Stage 07: "slide a window the length
 * of the slice needed… keep the next best windows as alternatives for
 * shuffle", "ignore the first and last 1 second") on hand-built samples.
 */
import { describe, expect, it } from "vitest";
import { buildSpeechRanges } from "../src/analysis/speech";
import { buildWindows } from "../src/analysis/windows";
import { config } from "../src/config";
import type { AnalysisSample } from "../src/engine/types";

const INTERVAL = config.analysis.sampleIntervalSec;

function makeSamples(count: number, score: (t: number) => Partial<AnalysisSample>): AnalysisSample[] {
  return Array.from({ length: count }, (_, index) => {
    const t = index * INTERVAL;
    return {
      t,
      sharp: 400,
      luma: 128,
      motion: 5,
      loud: -20,
      speech: 0,
      ...score(t),
    };
  });
}

describe("window search", () => {
  it("picks the window inside the sharp half of a 10 s clip", () => {
    const duration = 10;
    const samples = makeSamples(Math.ceil(duration / INTERVAL), (t) => ({
      sharp: t < 5 ? 5 : 800,
    }));
    const windows = buildWindows(samples, { duration, windowSec: 3 });

    expect(windows.length).toBeGreaterThanOrEqual(1);
    const best = windows[0];
    expect(best.end - best.start).toBeCloseTo(3, 6);
    // The chosen window sits in the sharp half and holds only sharp samples
    // (the sample grid and the candidate grid are offset, so a window may
    // start just before 5 s and still exclude the last blurry sample).
    expect(best.start).toBeGreaterThanOrEqual(4.5);
    expect(best.end).toBeLessThanOrEqual(9 + 1e-6);
    const inside = samples.filter(
      (s) => s.t >= best.start - 1e-9 && s.t < best.end - 1e-9,
    );
    expect(inside.length).toBeGreaterThan(0);
    for (const s of inside) expect(s.sharp).toBe(800);
    // Scores descend: the first is the best.
    for (let i = 1; i < windows.length; i++) {
      expect(windows[i - 1].score).toBeGreaterThanOrEqual(windows[i].score);
    }
  });

  it("ignores the first and last second of the clip (Stage 07)", () => {
    const duration = 10;
    const samples = makeSamples(Math.ceil(duration / INTERVAL), () => ({}));
    const windows = buildWindows(samples, { duration, windowSec: 3 });
    expect(windows.length).toBeGreaterThan(1);
    for (const window of windows) {
      expect(window.start).toBeGreaterThanOrEqual(config.analysis.edgeTrimSec - 1e-6);
      expect(window.end).toBeLessThanOrEqual(duration - config.analysis.edgeTrimSec + 1e-6);
    }
  });

  it("keeps alternatives sorted, capped and non-overlapping", () => {
    const duration = 12;
    const samples = makeSamples(Math.ceil(duration / INTERVAL), (t) => ({
      // a moving quality landscape so several windows are competitive
      sharp: 200 + 600 * Math.abs(Math.sin(t * 1.7)),
    }));
    const windows = buildWindows(samples, { duration, windowSec: 3 });

    expect(windows.length).toBeLessThanOrEqual(1 + config.analysis.windowAlternatives);
    expect(windows.length).toBeGreaterThan(1);
    for (let i = 1; i < windows.length; i++) {
      expect(windows[i - 1].score).toBeGreaterThanOrEqual(windows[i].score);
      const a = windows[i - 1];
      const b = windows[i];
      const overlap = Math.min(a.end, b.end) - Math.max(a.start, b.start);
      expect(overlap).toBeLessThanOrEqual(
        config.analysis.windowOverlapMax * (a.end - a.start) + 1e-6,
      );
    }
  });

  it("covers a clip shorter than one edge trim with a single window", () => {
    const duration = 1.5; // the e2e fixtures are this short
    const samples = makeSamples(Math.ceil(duration / INTERVAL), () => ({}));
    const windows = buildWindows(samples, { duration, windowSec: 3 });
    expect(windows).toHaveLength(1);
    expect(windows[0].start).toBe(0);
    expect(windows[0].end).toBeCloseTo(duration, 6);
  });

  it("is deterministic: the same samples give byte-identical windows", () => {
    const duration = 8;
    const samples = makeSamples(Math.ceil(duration / INTERVAL), (t) => ({
      sharp: t > 3 ? 700 : 60,
      speech: t > 5 ? 0.8 : 0,
    }));
    const a = buildWindows(samples, { duration, windowSec: 4 });
    const b = buildWindows(samples, { duration, windowSec: 4 });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it("returns nothing for empty input or a zero-length clip", () => {
    expect(buildWindows([], { duration: 10, windowSec: 3 })).toEqual([]);
    expect(
      buildWindows(makeSamples(10, () => ({})), { duration: 0, windowSec: 3 }),
    ).toEqual([]);
    expect(
      buildWindows(makeSamples(10, () => ({})), { duration: 10, windowSec: 0 }),
    ).toEqual([]);
  });
});

describe("speech ranges", () => {
  it("merges flagged samples across a one-sample gap (hangover)", () => {
    const samples = makeSamples(6, (t) => ({
      // flagged at 0, 0.33, quiet at 0.66, flagged again from 0.99
      speech: t < 0.65 || t > 0.9 ? 0.8 : 0,
    }));
    const ranges = buildSpeechRanges(samples, 2);
    expect(ranges).toHaveLength(1);
    expect(ranges[0].start).toBe(0);
    expect(ranges[0].end).toBeCloseTo(6 * INTERVAL, 6); // last flag (t=1.65) + one interval
    expect(ranges[0].end - ranges[0].start).toBeGreaterThanOrEqual(
      config.analysis.speech.minSec,
    );
  });

  it("ignores voice-band energy under the loudness floor (hiss is not talk)", () => {
    const samples = makeSamples(8, () => ({ speech: 0.9, loud: -80 }));
    expect(buildSpeechRanges(samples, 3)).toEqual([]);
  });

  it("drops a range shorter than the minimum", () => {
    const samples = makeSamples(6, (t) => ({
      speech: t < 0.1 ? 0.8 : 0, // one flagged sample = 0.33 s < 0.4 s
      loud: -20,
    }));
    expect(buildSpeechRanges(samples, 2)).toEqual([]);
  });

  it("never runs past the end of the clip", () => {
    const duration = 2;
    const samples = makeSamples(Math.ceil(duration / INTERVAL), (t) => ({
      speech: t > 1.5 ? 0.8 : 0,
      loud: -20,
    }));
    const ranges = buildSpeechRanges(samples, duration);
    expect(ranges.length).toBeGreaterThan(0);
    for (const range of ranges) {
      expect(range.start).toBeGreaterThanOrEqual(0);
      expect(range.end).toBeLessThanOrEqual(duration);
      expect(range.end).toBeGreaterThan(range.start);
    }
  });

  it("returns nothing when a clip has no speech at all", () => {
    const samples = makeSamples(10, () => ({ speech: 0, loud: -20 }));
    expect(buildSpeechRanges(samples, 4)).toEqual([]);
  });
});

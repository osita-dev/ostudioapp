/**
 * M5 beat detector on known test tracks (Stage 13 M5, Stage 15: "Beat
 * detector on known test tracks"). Every track here is synthesised PCM with
 * an exact tempo — decaying 80 Hz kicks on the grid over a quiet noise bed —
 * so the detector's BPM, snapped grid, onsets and drops are all checked
 * against ground truth (Stage 14 rule 7: nothing is downloaded).
 */
import { describe, expect, it } from "vitest";
import { detectBeats, EnergyExtractor, type BeatDetection } from "../src/analysis/beats";
import { SAMPLE_RATE, synthesizeKicks } from "./helpers/kickTrack";

/** Feed PCM through the streaming extractor in fixed-size chunks. */
function analyse(data: Float32Array, seconds: number, chunkFrames = 4096): BeatDetection {
  const extractor = new EnergyExtractor();
  for (let offset = 0; offset < data.length; offset += chunkFrames) {
    const chunk = data.subarray(offset, Math.min(offset + chunkFrames, data.length));
    extractor.addInterleaved(chunk, 1, offset / SAMPLE_RATE, SAMPLE_RATE);
  }
  return detectBeats(extractor.finish(), seconds);
}

/** Distance in seconds from each expected time to the nearest detected beat. */
function beatErrors(beats: readonly number[], expected: readonly number[]): number[] {
  return expected.map(
    (time) => Math.min(...beats.map((beat) => Math.abs(beat - time))),
  );
}

describe("beat detector on known test tracks", () => {
  it("finds a 120 BPM grid that lands on every kick (Stage 07)", () => {
    const seconds = 8;
    const detection = analyse(synthesizeKicks({ bpm: 120, seconds }), seconds);

    expect(Math.abs(detection.bpm - 120)).toBeLessThan(1);

    // The snapped grid keeps a steady 0.5 s spacing.
    const gaps = detection.beats.slice(1).map((beat, i) => beat - detection.beats[i]);
    expect(gaps.length).toBeGreaterThanOrEqual(10);
    for (const gap of gaps) expect(Math.abs(gap - 0.5)).toBeLessThan(0.03);

    // Every kick of the track has a beat on it (within 50 ms).
    const kicks = Array.from({ length: 16 }, (_, k) => k * 0.5);
    for (const error of beatErrors(detection.beats, kicks)) {
      expect(error).toBeLessThan(0.05);
    }

    // One onset per kick, no octave confusion in the grid.
    expect(detection.onsets.length).toBeGreaterThanOrEqual(14);
    expect(detection.onsets.length).toBeLessThanOrEqual(18);
    for (const error of beatErrors(detection.onsets, kicks)) {
      expect(error).toBeLessThan(0.05);
    }
  });

  it("reads a 90 BPM track", () => {
    const seconds = 10;
    const detection = analyse(synthesizeKicks({ bpm: 90, seconds }), seconds);
    expect(Math.abs(detection.bpm - 90)).toBeLessThan(1);
    const kicks = Array.from({ length: 15 }, (_, k) => k * (60 / 90));
    for (const error of beatErrors(detection.beats, kicks)) {
      expect(error).toBeLessThan(0.05);
    }
  });

  it("reads a slow 70 BPM cinematic track", () => {
    const seconds = 12;
    const detection = analyse(synthesizeKicks({ bpm: 70, seconds }), seconds);
    expect(Math.abs(detection.bpm - 70)).toBeLessThan(1);
    const gaps = detection.beats.slice(1).map((beat, i) => beat - detection.beats[i]);
    for (const gap of gaps) expect(Math.abs(gap - 60 / 70)).toBeLessThan(0.03);
  });

  it("marks the drop where the sustained energy rises (Stage 07)", () => {
    const seconds = 16; // quiet bed for 4 bars (2 s each at 120 BPM), then loud
    const detection = analyse(
      synthesizeKicks({
        bpm: 120,
        seconds,
        bed: (t) => (t < 8 ? 0.005 : 0.5),
      }),
      seconds,
    );

    expect(Math.abs(detection.bpm - 120)).toBeLessThan(1);
    expect(detection.drops.length).toBeGreaterThanOrEqual(1);
    // Bar 4 starts at 8 s; allow one bar of slack either way.
    expect(Math.abs(detection.drops[0] - 8)).toBeLessThanOrEqual(1);
  });

  it("exposes a normalised display curve at curvePointsPerSec", () => {
    const seconds = 8;
    const detection = analyse(synthesizeKicks({ bpm: 120, seconds }), seconds);
    const expectedPoints = Math.round(seconds * 25);
    expect(detection.energyCurve.length).toBe(expectedPoints);
    for (const value of detection.energyCurve) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    }
    expect(Math.max(...detection.energyCurve)).toBeGreaterThan(0.1);
  });

  it("refuses silent audio with a clear message (Stage 15)", () => {
    const seconds = 8;
    const silent = new Float32Array(Math.round(seconds * SAMPLE_RATE));
    expect(() => analyse(silent, seconds)).toThrow(
      "No beats could be found in this track.",
    );
  });

  it("gives the same answer chunked or in one pass", () => {
    const seconds = 6;
    const data = synthesizeKicks({ bpm: 120, seconds });
    const chunked = analyse(data, seconds, 4096);
    const whole = analyse(data, seconds, data.length);
    expect(chunked.bpm).toBe(whole.bpm);
    expect(chunked.beats).toEqual(whole.beats);
    expect(chunked.onsets).toEqual(whole.onsets);
    expect(chunked.drops).toEqual(whole.drops);
  });
});

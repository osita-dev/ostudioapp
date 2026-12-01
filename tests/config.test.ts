import { describe, expect, it } from "vitest";
import { config } from "../src/config";

/**
 * M0: every tunable number in config.ts must match the brief.
 * Stage 15 lists these under Unit tests; each milestone that introduces
 * a number adds it here so the brief and the config cannot drift apart.
 */
describe("config: values from the brief", () => {
  it("canvas is 1080x1920 at 30 fps (FR-24, FR-29)", () => {
    expect(config.canvas).toEqual({ width: 1080, height: 1920, fps: 30 });
  });

  it("preview budget is about 405x720 (Stage 10)", () => {
    expect(config.preview).toEqual({ width: 405, height: 720 });
  });

  it("export defaults are 1080x1920 at 30 fps (FR-29)", () => {
    expect(config.export).toEqual({
      defaultWidth: 1080,
      defaultHeight: 1920,
      defaultFps: 30,
    });
  });

  it("length options are 30/60/1:30/2:00 with 2:00 max, plus 10s/15s for little footage (FR-4, FR-6)", () => {
    expect(config.length.optionsSeconds).toEqual([30, 60, 90, 120]);
    expect(config.length.shortOptionsSeconds).toEqual([10, 15]);
    expect(config.length.maxSeconds).toBe(120);
  });

  it("holds: photo 2/3/5 s, video 1..8 s (Stage 07)", () => {
    expect(config.holds.photo).toEqual({ min: 2, default: 3, max: 5 });
    expect(config.holds.video).toEqual({ min: 1, max: 8 });
  });

  it("analysis samples ~144 px every ~0.33 s and ignores 1 s edges (Stage 07)", () => {
    expect(config.analysis.sampleWidthPx).toBe(144);
    expect(config.analysis.sampleIntervalSec).toBeCloseTo(0.33, 10);
    expect(config.analysis.edgeTrimSec).toBe(1);
  });

  it("default tempo grids are 120 and 70 BPM (Stage 07)", () => {
    expect(config.defaultBpm.energetic).toBe(120);
    expect(config.defaultBpm.cinematic).toBe(70);
  });

  it("ducking: 25% level, 150 ms attack, 500 ms release (Stage 07)", () => {
    expect(config.ducking.level).toBeCloseTo(0.25, 10);
    expect(config.ducking.attackMs).toBe(150);
    expect(config.ducking.releaseMs).toBe(500);
  });

  it("memory budgets: 3 preview video elements, one clip at a time in export (Stage 10)", () => {
    expect(config.video.previewPoolSize).toBe(3);
    expect(config.video.exportConcurrentClips).toBe(1);
  });

  it("splash holds 1500 ms then fades over 300 ms (owner spec, 2026-12-01)", () => {
    expect(config.splash).toEqual({ durationMs: 1500, fadeMs: 300 });
  });

  it("preview playback: 120 ms sync drift, 10 s load timeout, 12 photos cached (M2, Stage 07/10)", () => {
    expect(config.playback).toEqual({
      syncThresholdMs: 120,
      loadTimeoutMs: 10000,
      imageCacheSize: 12,
    });
  });

  it("sample project: 6 slots, 3 s video slice, seed 1 (M2, Stage 13)", () => {
    expect(config.sample).toEqual({ maxSlots: 6, videoSliceSec: 3, seed: 1 });
    // the slice stays inside Stage 07's 1..8 s video range
    expect(config.sample.videoSliceSec).toBeGreaterThanOrEqual(config.holds.video.min);
    expect(config.sample.videoSliceSec).toBeLessThanOrEqual(config.holds.video.max);
  });

  it("preset fallbacks: push-in to 1.12, fade over 0.5 s (M2, Stage 07/10)", () => {
    expect(config.presets).toEqual({ pushInZoom: 1.12, fadeSec: 0.5 });
  });
});

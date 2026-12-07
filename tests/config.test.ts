import { describe, expect, it } from "vitest";
import { config } from "../src/config";

/**
 * M0: every tunable number in config.ts must match the brief.
 * Stage 15 lists these under Unit tests; each milestone that introduces
 * a number adds it here so the brief and the config cannot drift apart.
 */
describe("config: values from the brief", () => {
  it("canvas is 1080x1920 at 30 fps (FR-24, FR-29)", () => {
    expect(config.canvas).toMatchObject({ width: 1080, height: 1920, fps: 30 });
    // M12: the Canvas drawer's ratio set (FR-24 names 9:16 the default) and
    // the blurred background fill's blur (FR-24) live on the canvas too.
    expect(config.canvas.ratios.map((ratio) => ratio.id)).toEqual(["9:16", "1:1", "16:9"]);
    expect(config.canvas.backgroundBlur.radiusRatio).toBeGreaterThan(0);
  });

  it("preview budget is about 405x720 (Stage 10)", () => {
    expect(config.preview).toEqual({ width: 405, height: 720 });
  });

  it("export: 1080p/720p at 30/60 fps, defaults 1080p30, AAC 128k at 48 kHz (FR-29, M3)", () => {
    expect(config.export).toEqual({
      defaultWidth: 1080,
      defaultHeight: 1920,
      defaultFps: 30,
      resolutions: [
        { label: "720p", width: 720, height: 1280 },
        { label: "1080p", width: 1080, height: 1920 },
      ],
      fpsOptions: [30, 60],
      videoBitratesBps: {
        "720p30": 8_000_000,
        "720p60": 10_000_000,
        "1080p30": 12_000_000,
        "1080p60": 16_000_000,
      },
      audioBitrateBps: 128_000,
      audioSampleRate: 48000,
      maxPhotoSidePx: 4096,
      revokeUrlDelayMs: 10_000,
    });
  });

  it("length options are 30/60/1:30/2:00 with 2:00 max, plus 10s/15s for little footage (FR-4, FR-6)", () => {
    expect(config.length.optionsSeconds).toEqual([30, 60, 90, 120]);
    expect(config.length.shortOptionsSeconds).toEqual([10, 15]);
    expect(config.length.maxSeconds).toBe(120);
    // M6: the FR-6 "very little footage" threshold and the plain-pick fit
    // mode are ours (the brief fixes only the suggestion defaults).
    expect(config.length.shortDefaultMaxSeconds).toBe(15);
    expect(config.length.defaultFitMode).toBe("best");
  });

  it("holds: photo 2/3/5 s, video 1/3/8 s (Stage 07)", () => {
    expect(config.holds.photo).toEqual({ min: 2, default: 3, max: 5 });
    // video.default is ours: the brief gives no video default for Auto's
    // "sum of default holds" (M6 call, DEFAULT 3 s — Stage 16 tunes).
    expect(config.holds.video).toEqual({ min: 1, default: 3, max: 8 });
  });

  it("analysis: Stage 07 sampling plus the M4 scoring and window values (Stage 07)", () => {
    expect(config.analysis).toEqual({
      sampleWidthPx: 144,
      sampleIntervalSec: 0.33,
      edgeTrimSec: 1,
      windowAlternatives: 5,
      windowOverlapMax: 0.5,
      weights: { sharp: 0.4, luma: 0.2, motion: 0.2, sound: 0.2 },
      sharpRef: 800,
      luma: { fullMin: 64, fullMax: 192 },
      motion: { ideal: 6, max: 30, still: 0.25 },
      sound: { floorDb: -40, fullDb: -14, speechBoost: 0.35 },
      speech: {
        bandLoHz: 300,
        bandHiHz: 3400,
        ratioMin: 0.25,
        loudFloorDb: -50,
        minSec: 0.4,
        hangoverSec: 0.5,
      },
      fftSize: 2048,
      loudMinDb: -100,
    });
    // The brief names the first three; the rest are DEFAULT for Stage 16.
    expect(config.analysis.sampleWidthPx).toBe(144);
    expect(config.analysis.sampleIntervalSec).toBeCloseTo(0.33, 10);
    expect(config.analysis.edgeTrimSec).toBe(1);
    const weights = config.analysis.weights;
    expect(weights.sharp + weights.luma + weights.motion + weights.sound).toBeCloseTo(1, 10);
    expect(config.analysis.fftSize).toBeGreaterThanOrEqual(256);
    expect(config.analysis.fftSize & (config.analysis.fftSize - 1)).toBe(0); // power of two
  });

  it("default tempo grids are 120 and 70 BPM (Stage 07)", () => {
    expect(config.defaultBpm.energetic).toBe(120);
    expect(config.defaultBpm.cinematic).toBe(70);
  });

  it("beats: Stage 07 detection tunables, all DEFAULT for Stage 16 (M5, M7)", () => {
    expect(config.beats).toEqual({
      hopSec: 0.01,
      lowPassHz: 150,
      highPassHz: 2000,
      bandPoles: 2,
      onsetWindowSec: 1,
      onsetFactor: 2.5,
      onsetFloor: 0.01,
      minGapSec: 0.06,
      bpm: { min: 60, max: 200 },
      minOnsets: 4,
      beatsPerBar: 4,
      barsBack: 4,
      dropMinRise: 0.3,
      dropMinGapBars: 2,
      curvePointsPerSec: 25,
      displayBars: 96,
      onsetMergeSec: 0.05,
      bandWinRatio: 0.9,
      tiers: { t1LowStrength: 0.12, t2Strength: 0.04 },
      speechGuard: { voiceRatio: 0.5, sustainSec: 0.4, hangoverSec: 0.3 },
    });
    // Sanity: a positive search range that brackets musical tempos, a
    // kick-band low-pass below the speech band (Stage 07 isolates kicks),
    // and the P2-M7 three-band split ordering low < high (2 kHz crossover).
    expect(config.beats.bpm.min).toBeLessThan(config.beats.bpm.max);
    expect(config.beats.hopSec).toBeGreaterThan(0);
    expect(config.beats.lowPassHz).toBeLessThan(config.analysis.speech.bandLoHz);
    expect(config.beats.highPassHz).toBeGreaterThan(config.beats.lowPassHz);
    expect(config.beats.speechGuard.voiceRatio).toBeGreaterThan(0);
  });

  it("cuts: P2-M7 beat-cut engine tunables (lead, energy gap, impacts, ladder)", () => {
    expect(config.cuts).toEqual({
      cutLeadFrames: 1,
      minGapSecAt0: 1.4,
      minGapSecAt100: 1,
      impactMinStrength: 0.3,
      minRate: 0.5,
    });
    // Sanity: higher Energy allows closer cuts, the gap never goes below
    // the video hold floor, and the ladder floor cannot reach zero.
    expect(config.cuts.minGapSecAt100).toBeLessThanOrEqual(config.cuts.minGapSecAt0);
    expect(config.cuts.minGapSecAt100).toBeGreaterThanOrEqual(config.holds.video.min);
    expect(config.cuts.minRate).toBeGreaterThan(0);
    expect(config.cuts.minRate).toBeLessThan(1);
  });

  it("ducking: 25% level, 150 ms attack, 500 ms release (Stage 07)", () => {
    expect(config.ducking.level).toBeCloseTo(0.25, 10);
    expect(config.ducking.attackMs).toBe(150);
    expect(config.ducking.releaseMs).toBe(500);
  });

  it("sound: 0.5 balance on attach, sfx at 0.8, 25 peaks/sec, 24 px row (M10, Stage 07/08)", () => {
    expect(config.sound).toEqual({
      balanceWithMusic: 0.5,
      // P2-M10: the Sound drawer's effects switch + volume join the defaults.
      defaults: {
        ducking: false,
        balance: 0,
        muteOriginal: false,
        sfxEnabled: true,
        sfxVolume: 1,
      },
      sfxGain: 0.8,
      sfxVariants: 4, // P2-M3: seeded variants per synthesised sound
      peaksPerSec: 25,
      waveformRowHeightPx: 24,
    });
    // The drawer's auto-ducking switch starts off; a fresh project is
    // original-sound-only until a track attaches (flagged owner calls).
    expect(config.sound.defaults.ducking).toBe(false);
    expect(config.sound.defaults.balance).toBe(0);
    expect(config.sound.defaults.muteOriginal).toBe(false);
    // P2-M10: effects play by default, full volume (flagged owner call).
    expect(config.sound.defaults.sfxEnabled).toBe(true);
    expect(config.sound.defaults.sfxVolume).toBe(1);
    // The waveform rides the same bucket grid the beat curve uses (Stage 08).
    expect(config.sound.peaksPerSec).toBe(config.beats.curvePointsPerSec);
    expect(config.sound.sfxGain).toBeGreaterThan(0);
    expect(config.sound.sfxGain).toBeLessThanOrEqual(1);
    expect(config.sound.waveformRowHeightPx).toBeGreaterThan(0);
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
      // P2-M8: elements follow the slot's speed, clamped to the browser-safe range
      minRate: 1 / 16,
      maxRate: 16,
    });
    expect(config.playback.minRate).toBeLessThan(1);
    expect(config.playback.maxRate).toBeGreaterThan(1);
  });

  it("sample project: 6 slots, 3 s video slice, seed 1 (M2, Stage 13)", () => {
    expect(config.sample).toEqual({ maxSlots: 6, videoSliceSec: 3, seed: 1 });
    // the slice stays inside Stage 07's 1..8 s video range
    expect(config.sample.videoSliceSec).toBeGreaterThanOrEqual(config.holds.video.min);
    expect(config.sample.videoSliceSec).toBeLessThanOrEqual(config.holds.video.max);
  });

  it("preset fallbacks: zooms 1.12, fade 0.5 s, whip 0.18 s, slow 0.8, fast 1.6 (M2/M7/M14, Stage 07/10)", () => {
    expect(config.presets).toEqual({
      pushInZoom: 1.12,
      pullOutZoom: 1.12,
      fadeSec: 0.5,
      whipSec: 0.18, // P2-M4 whip cross-slot length
      slowRate: 0.8,
      fastRate: 1.6,
    });
    // the speed curves stay inside a sane range (Stage 07: stretch is slower, montage faster)
    expect(config.presets.slowRate).toBeLessThan(1);
    expect(config.presets.fastRate).toBeGreaterThan(1);
  });

  it("velocity edits: 0.4× before the drop, 2× snap on it, ramp to normal (P2-M8, ER-11)", () => {
    expect(config.velocity).toEqual({
      enabled: true,
      slowRate: 0.4,
      snapRate: 2,
      snap: "fast",
      rampTo: 1,
    });
    // The brief's own words: "slow (about 0.4x) before the drop … then fast
    // (about 2x) or normal on the drop" — slow under the flat slow preset,
    // the snap above the flat fast one, so velocity reads over flat speeds.
    expect(config.velocity.slowRate).toBeLessThan(config.presets.slowRate);
    expect(config.velocity.snapRate).toBeGreaterThan(config.presets.fastRate);
    expect(config.velocity.rampTo).toBe(1);
    expect(["fast", "normal"]).toContain(config.velocity.snap);
  });

  it("engine v1 building: seed 1, 1% fill tolerance, beat/drop weights, step hold (M7, Stage 07)", () => {
    expect(config.build).toEqual({
      defaultSeed: 1,
      fillTolerance: 0.01,
      beatWeight: 1.5,
      dropWeight: 2,
      minStepMs: 150,
    });
    expect(config.build.dropWeight).toBeGreaterThan(config.build.beatWeight);
    // each named building step is on screen long enough to be read (Flow A step 5)
    expect(config.build.minStepMs).toBeGreaterThan(0);
  });

  it("energetic style: 1–2 beats a slot, one beat on drops, 30% heavy cap (M7, Stage 07)", () => {
    expect(config.styles.energetic).toEqual({
      beatsPerSlotMin: 1,
      beatsPerSlotMax: 2,
      beatsPerSlotOnDrop: 1,
      maxHeavyEffectRatio: 0.3,
    });
    expect(config.styles.energetic.beatsPerSlotMin).toBeLessThanOrEqual(
      config.styles.energetic.beatsPerSlotMax,
    );
    expect(config.defaultBpm.energetic).toBe(120); // no music: default tempo grid
  });

  it("cinematic style: 4-beat cuts, 70 BPM, 20% heavy cap (M8, Stage 07)", () => {
    expect(config.styles.cinematic).toEqual({
      beatsPerSlotMin: 4,
      beatsPerSlotMax: 4,
      beatsPerSlotOnDrop: 4,
      maxHeavyEffectRatio: 0.2,
    });
    expect(config.defaultBpm.cinematic).toBe(70); // no music: default tempo grid
    // a drop never pulls the steady 4-beat cut shorter than the slowest pace
    expect(config.styles.cinematic.beatsPerSlotOnDrop).toBe(
      config.styles.cinematic.beatsPerSlotMax,
    );
  });

  it("undo history is capped (M8, one shuffle is one step)", () => {
    expect(config.history.limit).toBeGreaterThan(0);
    expect(Number.isInteger(config.history.limit)).toBe(true);
  });

  it("P2-M9: kinetic tiers ascend with energy; the end card's rows and logo box fit", () => {
    const tiers = config.text.kinetic.tiers;
    expect(config.text.kinetic.enabled).toBe(true);
    expect(config.text.kinetic.maxWords).toBeGreaterThan(0);
    expect(tiers.map((tier) => tier.beatsPerWord)).toEqual([4, 2, 1]);
    expect(tiers.map((tier) => tier.animation)).toEqual(["typewriter", "slide", "pop"]);
    // Energy scales intensity: the last tier whose minEnergy clears wins.
    for (let i = 1; i < tiers.length; i += 1) {
      expect(tiers[i].minEnergy).toBeGreaterThan(tiers[i - 1].minEnergy);
    }
    expect(config.text.endCard.enabled).toBe(true);
    expect(config.text.endCard.maxSec).toBeGreaterThan(0);
    expect(config.text.endCard.fallbackSec).toBeGreaterThan(0);
    // Layout sanity: the logo box (centred at logo.y) never reaches the title row.
    expect(config.text.endCard.logo.heightRatio / 2).toBeLessThan(config.text.endCard.logo.y);
    expect(config.text.endCard.logo.y + config.text.endCard.logo.heightRatio / 2).toBeLessThan(
      config.text.endCard.title.y,
    );
    expect(config.text.endCard.title.y).toBeLessThan(config.text.endCard.cta.y);
  });
});

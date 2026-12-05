import { describe, expect, it } from "vitest";
import { config } from "../src/config";
import type { TextItem } from "../src/engine/types";
import { fillFor } from "../src/engine/build";
import { glitchEffect, grainEffect, shakeEffect, vignetteEffect } from "../src/presets/effects";
import { resolveEffect, resolveTextAnimation } from "../src/presets/registry";
import { textFadeUp, textPop, textSlide, textTypewriter } from "../src/presets/text";
import { exportSizeFor, previewSizeFor } from "../src/render/canvasFit";
import { activeTexts } from "../src/render/textLayer";

/**
 * M12 (FR-24/FR-27 + Stage 15): "Presets: output stays within expected
 * ranges over time and starts and ends cleanly", plus the pure helpers the
 * text layer, the renderer and the Canvas drawer are built on.
 */

const DURATION = 2.5;
const TIMES = Array.from({ length: 51 }, (_, i) => (i * DURATION) / 50);
const PRESETS = [textFadeUp, textPop, textSlide, textTypewriter];

describe("text animation presets (FR-27)", () => {
  it("stay in range over time and start and end cleanly", () => {
    for (const preset of PRESETS) {
      for (const time of TIMES) {
        const values = preset(time, { durationSec: DURATION });
        expect(Number.isFinite(values.alpha)).toBe(true);
        expect(Number.isFinite(values.scale)).toBe(true);
        expect(values.alpha).toBeGreaterThanOrEqual(0);
        expect(values.alpha).toBeLessThanOrEqual(1);
        expect(values.scale).toBeGreaterThan(0);
        expect(values.typeProgress).toBeGreaterThanOrEqual(0);
        expect(values.typeProgress).toBeLessThanOrEqual(1);
      }
      // Nothing shows on the first frame: the three fades begin at alpha 0
      // and the typewriter has typed nothing yet.
      const first = preset(0, { durationSec: DURATION });
      expect(first.alpha === 0 || first.typeProgress === 0).toBe(true);
      // Nothing left on the last frame, whatever the preset.
      expect(preset(DURATION, { durationSec: DURATION }).alpha).toBe(0);
      // Outside the item: hidden, whatever the time.
      expect(preset(-1, { durationSec: DURATION }).alpha).toBe(0);
      expect(preset(DURATION + 1, { durationSec: DURATION }).alpha).toBe(0);
    }
  });

  it("fade-up rises from below, holds, then lifts away", () => {
    const rise = config.text.animations.riseRatio;
    expect(textFadeUp(0, { durationSec: DURATION }).dy).toBeCloseTo(rise, 10);
    expect(textFadeUp(DURATION / 2, { durationSec: DURATION }).dy).toBeCloseTo(0, 10);
    expect(textFadeUp(DURATION / 2, { durationSec: DURATION }).alpha).toBeCloseTo(1, 10);
    expect(textFadeUp(DURATION, { durationSec: DURATION }).dy).toBeCloseTo(-rise, 10);
  });

  it("pop springs from its start scale and settles at 1", () => {
    const start = textPop(0, { durationSec: DURATION });
    expect(start.scale).toBeCloseTo(config.text.animations.popFrom, 10);
    expect(textPop(DURATION / 2, { durationSec: DURATION }).scale).toBeCloseTo(1, 10);
  });

  it("slide sweeps in from the right and exits left", () => {
    const travel = config.text.animations.slideRatio;
    expect(textSlide(0, { durationSec: DURATION }).dx).toBeCloseTo(travel, 10);
    expect(textSlide(DURATION / 2, { durationSec: DURATION }).dx).toBeCloseTo(0, 10);
    expect(textSlide(DURATION, { durationSec: DURATION }).dx).toBeCloseTo(-travel, 10);
  });

  it("typewriter fully types before the out phase", () => {
    const reveal = DURATION * config.text.animations.typeRevealRatio;
    expect(textTypewriter(reveal, { durationSec: DURATION }).typeProgress).toBeCloseTo(1, 10);
    expect(textTypewriter(reveal / 2, { durationSec: DURATION }).typeProgress).toBeCloseTo(0.5, 10);
  });

  it("resolve their four registered ids (Stage 14) and reject others", () => {
    for (const id of ["fade-up", "pop", "slide", "typewriter"]) {
      expect(resolveTextAnimation(id)).toBeTypeOf("function");
    }
    expect(resolveTextAnimation("typewritter")).toBeNull();
    expect(resolveTextAnimation("")).toBeNull();
  });
});

describe("effect presets (Stage 07: pure functions of time)", () => {
  it("shake stays within its amplitude and decays toward stillness", () => {
    const amplitude = config.effects.shake.amplitudeRatio;
    for (const time of Array.from({ length: 101 }, (_, i) => i * 0.05)) {
      const values = shakeEffect(time, {});
      expect(Math.abs(values.offsetX)).toBeLessThanOrEqual(amplitude + 1e-12);
      expect(Math.abs(values.offsetY)).toBeLessThanOrEqual(amplitude + 1e-12);
    }
    // The impact tremor is gone seconds later — the effect ends cleanly.
    expect(Math.abs(shakeEffect(5, {}).offsetY)).toBeLessThan(amplitude * 0.01);
  });

  it("glitch rides smooth bounded bursts and is deterministic", () => {
    for (const time of TIMES) {
      const values = glitchEffect(time, {});
      expect(values.amount).toBeGreaterThan(0);
      expect(values.amount).toBeLessThanOrEqual(1);
      expect(Number.isInteger(values.seed)).toBe(true);
      expect(glitchEffect(time, {})).toEqual(values); // same inputs, same frame
    }
  });

  it("grain is a constant look with stepping seeds", () => {
    expect(grainEffect(0, {}).amount).toBe(config.effects.grain.amount);
    expect(grainEffect(1.2, {}).amount).toBe(config.effects.grain.amount);
    expect(grainEffect(0, {}).seed).toBeLessThan(grainEffect(1, {}).seed);
    expect(Number.isInteger(grainEffect(1.2, {}).seed)).toBe(true);
  });

  it("vignette is a steady strength inside (0, 1]", () => {
    for (const time of TIMES) {
      const { strength } = vignetteEffect(time, {});
      expect(strength).toBeGreaterThan(0);
      expect(strength).toBeLessThanOrEqual(1);
    }
  });

  it("resolve their four registered ids (Stage 14) and reject others", () => {
    for (const id of ["shake", "glitch", "grain", "vignette"]) {
      expect(resolveEffect(id)).toBeTypeOf("function");
    }
    expect(resolveEffect("halation")).toBeNull();
  });
});

describe("activeTexts (FR-27 timing window)", () => {
  const item = (id: string, start: number, duration: number): TextItem => ({
    id,
    text: "x",
    start,
    duration,
    animation: { id: "fade-up" },
    position: { x: 0.5, y: 0.5 },
    fontId: "modern",
    color: "#ffffff",
  });

  it("includes a title from its start (inclusive) to its end (exclusive)", () => {
    const items = [item("a", 1, 2), item("b", 3.5, 1)];
    expect(activeTexts(items, 0).map((t) => t.id)).toEqual([]);
    expect(activeTexts(items, 1).map((t) => t.id)).toEqual(["a"]);
    expect(activeTexts(items, 2.9).map((t) => t.id)).toEqual(["a"]);
    expect(activeTexts(items, 3).map((t) => t.id)).toEqual([]);
    expect(activeTexts(items, 3.5).map((t) => t.id)).toEqual(["b"]);
    expect(activeTexts(items, 4.5).map((t) => t.id)).toEqual([]);
  });
});

describe("canvasFit (FR-24 default 9:16, FR-29 resolution)", () => {
  it("fits every canvas aspect inside the preview budget", () => {
    expect(previewSizeFor({ width: 1080, height: 1920 })).toEqual({ width: 405, height: 720 });
    expect(previewSizeFor({ width: 1080, height: 1080 })).toEqual({ width: 405, height: 405 });
    expect(previewSizeFor({ width: 1920, height: 1080 })).toEqual({ width: 405, height: 228 });
  });

  it("puts the chosen resolution on the canvas's short side", () => {
    expect(exportSizeFor({ width: 1080, height: 1920 }, 1080)).toEqual({ width: 1080, height: 1920 });
    expect(exportSizeFor({ width: 1080, height: 1920 }, 720)).toEqual({ width: 720, height: 1280 });
    expect(exportSizeFor({ width: 1080, height: 1080 }, 1080)).toEqual({ width: 1080, height: 1080 });
    expect(exportSizeFor({ width: 1920, height: 1080 }, 1080)).toEqual({ width: 1920, height: 1080 });
    expect(exportSizeFor({ width: 1920, height: 1080 }, 720)).toEqual({ width: 1280, height: 720 });
  });
});

describe("fillFor follows the canvas aspect it is given (FR-24)", () => {
  it("keeps matching shapes sharp and fills mismatched ones", () => {
    const square = { width: 800, height: 800 };
    expect(fillFor(square, 1)).toBe("none");
    expect(fillFor(square, 16 / 9)).toBe("blur");
    expect(fillFor(square, 9 / 16)).toBe("blur");
    const wide = { width: 1600, height: 900 };
    expect(fillFor(wide, 16 / 9)).toBe("none");
    // Unknown shape (no dimensions) never claims a blur it cannot draw.
    expect(fillFor({ width: 0, height: 0 }, 1)).toBe("none");
  });
});

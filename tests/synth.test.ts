/**
 * M10 (Stage 14 rule 8): the transition sound effects are deterministic
 * DSP — same file + sample rate always yields the same PCM — and every
 * effect is a real, bounded, non-silent signal (FR-23, Stage 07: "whoosh
 * and hit" for energetic, "soft risers and impacts" for cinematic).
 * No DOM and no Web Audio here: synthSfx is a pure function of its inputs.
 */
import { describe, expect, it } from "vitest";
import { SFX_FILES, isSfxFile, sfxSeconds, synthSfx } from "@/audio/synth";

const SR = 48000;

describe("synthSfx", () => {
  it("renders every shipped file at its documented length", () => {
    // v1 set: 4 transition sounds (Phase 1) + 5 accent sounds (P2-M3, M15).
    expect(SFX_FILES).toEqual([
      "whoosh.wav",
      "hit.wav",
      "riser.wav",
      "impact.wav",
      "shutter.wav",
      "click.wav",
      "pop.wav",
      "swell.wav",
      "sting.wav",
    ]);
    for (const file of SFX_FILES) {
      const pcm = synthSfx(file, SR);
      expect(pcm).not.toBeNull();
      expect(pcm?.length).toBe(Math.ceil(sfxSeconds(file) * SR));
      expect(sfxSeconds(file)).toBeGreaterThan(0);
    }
  });

  it("is deterministic: two renders are bit-identical", () => {
    for (const file of SFX_FILES) {
      const a = synthSfx(file, SR);
      const b = synthSfx(file, SR);
      expect(a).not.toBeNull();
      expect(Array.from(b ?? [])).toEqual(Array.from(a ?? []));
    }
  });

  it("produces finite, in-range, non-silent audio with a fixed peak", () => {
    for (const file of SFX_FILES) {
      const pcm = synthSfx(file, SR);
      expect(pcm).not.toBeNull();
      if (!pcm) continue;
      let max = 0;
      let energy = 0;
      let ok = true;
      for (const sample of pcm) {
        if (!Number.isFinite(sample) || sample < -1 || sample > 1) ok = false;
        max = Math.max(max, Math.abs(sample));
        energy += sample * sample;
      }
      expect(ok).toBe(true);
      // Normalised to the module's 0.9 peak and clearly audible.
      expect(max).toBeCloseTo(0.9, 3);
      expect(energy / pcm.length).toBeGreaterThan(1e-4);
    }
  });

  it("a lower sample rate scales the length with it", () => {
    const pcm = synthSfx("hit.wav", 24000);
    expect(pcm?.length).toBe(Math.ceil(sfxSeconds("hit.wav") * 24000));
  });

  it("refuses unknown files and bad rates instead of inventing sound", () => {
    expect(synthSfx("laugh.wav", SR)).toBeNull();
    expect(synthSfx("whoosh.wav", 0)).toBeNull();
    expect(isSfxFile("laugh.wav")).toBe(false);
    expect(isSfxFile("hit.wav")).toBe(true);
    expect(sfxSeconds("laugh.wav")).toBe(0);
  });
});

describe("sfx variants (P2-M3: never the same twice)", () => {
  it("a variant is deterministic but genuinely different from the base", () => {
    for (const file of SFX_FILES) {
      const base = synthSfx(file, SR, 0);
      const v1 = synthSfx(file, SR, 1);
      const v1Again = synthSfx(file, SR, 1);
      expect(Array.from(v1 ?? [])).toEqual(Array.from(v1Again ?? []));
      expect(Array.from(v1 ?? [])).not.toEqual(Array.from(base ?? []));
    }
  });

  it("every variant stays bounded, normalised and audible", () => {
    for (const file of SFX_FILES) {
      for (const variant of [0, 2, 3]) {
        const pcm = synthSfx(file, SR, variant);
        expect(pcm).not.toBeNull();
        if (!pcm) continue;
        let max = 0;
        let energy = 0;
        let ok = true;
        for (const sample of pcm) {
          if (!Number.isFinite(sample) || sample < -1 || sample > 1) ok = false;
          max = Math.max(max, Math.abs(sample));
          energy += sample * sample;
        }
        expect(ok).toBe(true);
        expect(max).toBeCloseTo(0.9, 3);
        expect(energy / pcm.length).toBeGreaterThan(1e-4);
      }
    }
  });

  it("omitting the variant renders the base exactly", () => {
    expect(Array.from(synthSfx("shutter.wav", SR) ?? [])).toEqual(
      Array.from(synthSfx("shutter.wav", SR, 0) ?? []),
    );
  });
});

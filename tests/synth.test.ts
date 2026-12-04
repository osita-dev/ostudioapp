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
    expect(SFX_FILES).toEqual(["whoosh.wav", "hit.wav", "riser.wav", "impact.wav"]);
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
      for (const sample of pcm) {
        expect(Number.isFinite(sample)).toBe(true);
        expect(sample).toBeGreaterThanOrEqual(-1);
        expect(sample).toBeLessThanOrEqual(1);
        max = Math.max(max, Math.abs(sample));
        energy += sample * sample;
      }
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

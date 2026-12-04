/**
 * Seeded random (M7, Stage 15): the generator every Engine v1 style choice
 * runs through, so its determinism and range are the builder's floor.
 */
import { describe, expect, it } from "vitest";
import { createRng, pick, weightedPick } from "../src/engine/random";

describe("createRng (mulberry32)", () => {
  it("same seed gives the same sequence, different seeds differ", () => {
    const a = createRng(1);
    const b = createRng(1);
    const c = createRng(2);
    const seqA = Array.from({ length: 16 }, () => a());
    const seqB = Array.from({ length: 16 }, () => b());
    const seqC = Array.from({ length: 16 }, () => c());
    expect(seqA).toEqual(seqB);
    expect(seqA).not.toEqual(seqC);
    for (const value of seqA) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});

describe("pick and weightedPick", () => {
  it("picks inside the list", () => {
    const rng = createRng(7);
    const items = ["a", "b", "c"];
    for (let i = 0; i < 50; i += 1) expect(items).toContain(pick(rng, items));
  });

  it("weights shift the odds toward the heavier item", () => {
    const rng = createRng(3);
    const items = ["light", "heavy"] as const;
    const weight = (item: string) => (item === "heavy" ? 5 : 1);
    let heavy = 0;
    for (let i = 0; i < 200; i += 1) {
      if (weightedPick(rng, items, weight) === "heavy") heavy += 1;
    }
    expect(heavy).toBeGreaterThan(130); // ~5:6 odds of heavy would sit near 167
  });

  it("falls back to uniform when every weight is zero", () => {
    const rng = createRng(5);
    const items = ["a", "b"];
    for (let i = 0; i < 20; i += 1) expect(items).toContain(weightedPick(rng, items, () => 0));
  });
});

/**
 * Hit system (P2-M2, addendum M14, Stage 12/15): every hit is a pure
 * function of time with an attack/decay envelope — bounded over the whole
 * window, exactly at rest outside it, and byte-identical across two calls
 * (what preview and export both walk). Freeze is proven through
 * sourceTimeAt, the one rule both render paths read for source frames.
 */
import { describe, expect, it } from "vitest";
import { config } from "../src/config";
import type { Hit, HitType, Slot } from "../src/engine/types";
import {
  activeHits,
  evaluateHit,
  hitEnvelope,
  hitRest,
  isHitActive,
  resolveHit,
} from "../src/presets/hits";
import { sourceTimeAt } from "../src/render/timeline";

const HIT_TYPES: HitType[] = ["flash", "snap-zoom", "zoom-punch", "shake", "glitch", "freeze"];

function makeHit(over: Partial<Hit> = {}): Hit {
  return { id: "hit-1", type: "flash", time: 1, duration: 0.5, intensity: 1, ...over };
}

describe("hitEnvelope: attack and decay (Stage 10, M14)", () => {
  it("is exactly 0 outside (0, duration) — clean start and end", () => {
    expect(hitEnvelope(0, 0.5, 0.03, 1.6)).toBe(0);
    expect(hitEnvelope(-1, 0.5, 0.03, 1.6)).toBe(0);
    expect(hitEnvelope(0.5, 0.5, 0.03, 1.6)).toBe(0);
    expect(hitEnvelope(2, 0.5, 0.03, 1.6)).toBe(0);
    // Degenerate windows (no duration, negative duration) stay safe.
    expect(hitEnvelope(0.1, 0, 0.03, 1.6)).toBe(0);
    expect(hitEnvelope(0.1, -1, 0.03, 1.6)).toBe(0);
  });

  it("rises linearly through the attack and decays monotonically to 0", () => {
    const at = (t: number) => hitEnvelope(t, 0.5, 0.05, 2);
    expect(at(0.025)).toBeCloseTo(0.5, 10); // half the attack
    expect(at(0.05)).toBeCloseTo(1, 10); // peak at the end of the attack
    let previous = at(0.05);
    for (let t = 0.06; t < 0.5; t += 0.01) {
      const value = at(t);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
      expect(value).toBeLessThanOrEqual(previous + 1e-12);
      previous = value;
    }
    expect(at(0.499999)).toBeCloseTo(0, 6);
  });
});

describe("evaluateHit: every registered type over time (Stage 15 ranges)", () => {
  it("stays bounded, finite and identical across calls for the whole window", () => {
    for (const type of HIT_TYPES) {
      const hit = makeHit({ type, duration: 1, intensity: 0.8 });
      for (let local = -0.2; local <= 1.2; local += 0.033) {
        const time = hit.time + local;
        const first = evaluateHit(hit, time);
        const second = evaluateHit(hit, time);
        expect(second).toEqual(first); // deterministic: preview === export
        for (const value of Object.values(first)) expect(Number.isFinite(value)).toBe(true);

        if (local < 0 || local >= 1) {
          expect(first).toEqual(hitRest);
          continue;
        }
        expect(first.flash).toBeGreaterThanOrEqual(0);
        expect(first.flash).toBeLessThanOrEqual(1);
        expect(first.glitch).toBeGreaterThanOrEqual(0);
        expect(first.glitch).toBeLessThanOrEqual(1);
        expect(first.scale).toBeGreaterThanOrEqual(1);
        expect(first.scale).toBeLessThanOrEqual(1 + config.hits.zoomPunch.peak);
        const bound = config.hits.shake.amplitudeRatio * hit.intensity + 1e-12;
        expect(Math.abs(first.offsetX)).toBeLessThanOrEqual(bound);
        expect(Math.abs(first.offsetY)).toBeLessThanOrEqual(bound);
        expect(Number.isInteger(first.seed)).toBe(true);
        expect(first.seed).toBeGreaterThanOrEqual(0);
        expect(first.frozen).toBe(type === "freeze" ? 1 : 0);
      }
    }
  });

  it("flash peaks with intensity and never exceeds 1", () => {
    const attack = config.hits.flash.attackSec; // envelope peak sits at the attack edge
    const strong = evaluateHit(makeHit({ type: "flash", intensity: 1 }), 1 + attack);
    const weak = evaluateHit(makeHit({ type: "flash", intensity: 0.3 }), 1 + attack);
    expect(strong.flash).toBeCloseTo(1, 6); // full intensity at end of attack
    expect(weak.flash).toBeCloseTo(0.3, 6);
    const pinned = evaluateHit(makeHit({ type: "flash", intensity: 2 }), 1 + attack);
    expect(pinned.flash).toBe(1);
  });

  it("two different glitch hits seed differently but repeatably", () => {
    const a = evaluateHit(makeHit({ id: "a", type: "glitch" }), 1.2);
    const b = evaluateHit(makeHit({ id: "b", type: "glitch" }), 1.2);
    expect(a.seed).not.toBe(b.seed);
    expect(evaluateHit(makeHit({ id: "a", type: "glitch" }), 1.2).seed).toBe(a.seed);
  });

  it("treats an unregistered type as rest (whip resolved to a transition)", () => {
    expect(resolveHit("whip")).toBeNull();
    const stray = makeHit({ type: "whip" as HitType });
    expect(evaluateHit(stray, 1.2)).toEqual(hitRest);
    expect(evaluateHit(makeHit(), 1.2)).not.toEqual(hitRest); // flash resolves
  });
});

describe("activeHits: the window rule (start inclusive, end exclusive)", () => {
  const hits = [makeHit({ time: 1, duration: 0.5 }), makeHit({ id: "h2", time: 3, duration: 0.5 })];

  it("filters by time and keeps project order", () => {
    expect(activeHits(hits, 0.99).map((h) => h.id)).toEqual([]);
    expect(activeHits(hits, 1).map((h) => h.id)).toEqual(["hit-1"]);
    expect(activeHits(hits, 1.499).map((h) => h.id)).toEqual(["hit-1"]);
    expect(activeHits(hits, 1.5).map((h) => h.id)).toEqual([]);
    expect(activeHits(hits, 3).map((h) => h.id)).toEqual(["h2"]);
    expect(isHitActive(hits[0] as Hit, 1.5)).toBe(false);
  });

  it("freezes through sourceTimeAt — the rule preview and export share", () => {
    const slot: Slot = {
      id: "slot-0",
      mediaId: "m1",
      start: 0,
      duration: 5,
      sourceIn: 2,
      sourceOut: 7,
      locked: false,
      speed: { id: "normal" },
      camera: { id: "none" },
      effect: null,
      transitionOut: null,
      sfx: null,
      fill: "none",
      sectionRole: null,
      beatRole: null,
    };
    const freeze = makeHit({ type: "freeze", time: 1, duration: 0.5 });

    // Without hits: plain linear source time (2 s trim + 1.25 s).
    expect(sourceTimeAt(slot, 1.25)).toBe(3.25);
    // Inside the freeze window: every frame holds the source frame the
    // freeze started on (2 + 1).
    for (const t of [1, 1.2, 1.4999]) {
      expect(sourceTimeAt(slot, t, [freeze])).toBe(3);
    }
    // Outside it: unchanged, hit or no hit.
    expect(sourceTimeAt(slot, 0.5, [freeze])).toBe(2.5);
    expect(sourceTimeAt(slot, 1.5, [freeze])).toBe(3.5);
    // A non-freeze hit never touches source time.
    const flash = makeHit({ type: "flash", time: 1, duration: 0.5 });
    expect(sourceTimeAt(slot, 1.2, [flash])).toBe(3.2);
    // A freeze starting before the slot still clamps to its trim.
    const early = makeHit({ type: "freeze", time: -1, duration: 3 });
    expect(sourceTimeAt(slot, 0.5, [early])).toBe(2);
  });
});

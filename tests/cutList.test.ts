/**
 * P2-M7 — the cut-based engine (agreed-adjustments §3/§5, done-when line):
 * a fixture track with a known three-hit drop produces a cut list whose
 * ratio, gap, bass-hit and fallback rules all hold, deterministically.
 *
 * Rule tests drive `buildCutList` with hand-built sections and tiered
 * onsets so every expected number is computable by hand; the headline test
 * runs the real three-band detector on synthesised percussion (no music is
 * downloaded, Stage 14 rule 7) and then builds the cut list from what the
 * detector actually found.
 */
import { describe, expect, it } from "vitest";
import { detectBeats, EnergyExtractor, type BeatDetection } from "../src/analysis/beats";
import { config } from "../src/config";
import type { PlannedSection } from "../src/engine/arc";
import type { BeatGrid } from "../src/engine/build";
import {
  buildCutList,
  cutTiers,
  leadSec,
  minGapSec,
  type CutListInput,
  type CutPoint,
} from "../src/engine/cutList";
import { videoFloorSec } from "../src/engine/cutPatterns";
import { getRecipe } from "../src/engine/recipes";
import type { OnsetEvent, Recipe } from "../src/engine/types";
import { SAMPLE_RATE, synthesizePercussion } from "./helpers/kickTrack";

const hype = getRecipe("hype") as Recipe;
const lead = leadSec();
const round6 = (value: number): number => Math.round(value * 1e6) / 1e6;
/** Where a cut landing on `t` ends up (engine lead applied). */
const at = (t: number): number => round6(t - lead);

const sectionOf = (over: Partial<PlannedSection> & { start: number; end: number }): PlannedSection => ({
  role: "peak",
  label: "Peak",
  cutPattern: "steady",
  beatsPerCut: [4, 4],
  beatScale: 1,
  hitDensity: 0.6,
  ...over,
});

const gridOf = (beatSec: number, until: number): BeatGrid => {
  const beats: number[] = [];
  for (let i = 0; i * beatSec <= until + 1e-9; i += 1) beats.push(round6(i * beatSec));
  return { bpm: 60 / beatSec, beatSec, origin: 0, beats, drops: [] };
};

const ev = (t: number, tier: 1 | 2 | 3, strength: number): OnsetEvent => ({
  t: round6(t),
  band: tier === 1 ? "low" : "mid",
  strength,
  tier,
});

const inputOf = (
  over: Partial<CutListInput> & { sections: readonly PlannedSection[]; target: number },
): CutListInput => ({
  grid: gridOf(0.5, over.target),
  events: [],
  recipe: hype,
  energy: 50,
  drop: null,
  ...over,
});

/** Gaps including the implicit start at 0 and the final slot to `target`. */
const gapsOf = (cuts: readonly CutPoint[], target: number): number[] => {
  const points = [0, ...cuts.map((c) => c.t), target];
  const gaps: number[] = [];
  for (let i = 1; i < points.length; i += 1) gaps.push((points[i] as number) - (points[i - 1] as number));
  return gaps;
};

const tiersOf = (cuts: readonly CutPoint[], tier: 1 | 2): number =>
  cuts.filter((c) => c.tier === tier).length;

/** Feed PCM through the streaming detector in fixed-size chunks. */
function analyse(data: Float32Array, seconds: number): BeatDetection {
  const extractor = new EnergyExtractor();
  for (let offset = 0; offset < data.length; offset += 4096) {
    const chunk = data.subarray(offset, Math.min(offset + 4096, data.length));
    extractor.addInterleaved(chunk, 1, offset / SAMPLE_RATE, SAMPLE_RATE);
  }
  return detectBeats(extractor.finish(), seconds);
}

// ---------------------------------------------------------------------------
// Ratio, gap and fallback rules
// ---------------------------------------------------------------------------

describe("cut list: ratio, gap and fallback rules (P2-M7)", () => {
  it("Tier-1 quota first, Tier-2 fills the last slot (hype 0.9/0.1)", () => {
    // 22 s section, 4 beats/cut at 0.5 s -> planned 10; gap 1.2 s -> n = 10,
    // quota1 = round(10 × 0.9) = 9. Tier-1 events every 2.4 s (all legal),
    // Tier-2 in the 1.2 s holes: 9 + 1 = 10 cuts, 9 of them Tier 1.
    const section = sectionOf({ start: 0, end: 22 });
    const events: OnsetEvent[] = [];
    for (let k = 0; k < 9; k += 1) events.push(ev(1.25 + 2.4 * k, 1, 0.5));
    for (let k = 0; k < 8; k += 1) events.push(ev(2.45 + 2.4 * k, 2, 0.2));

    const cuts = buildCutList(inputOf({ sections: [section], target: 22, events }));

    expect(cuts).toHaveLength(10);
    expect(tiersOf(cuts, 1)).toBe(9);
    expect(tiersOf(cuts, 2)).toBe(1);
    for (const c of cuts) expect(c.source).toBe("onset");
    for (const gap of gapsOf(cuts, 22)) expect(gap).toBeGreaterThanOrEqual(minGapSec(50) - 1e-6);
  });

  it("no usable onsets: the section fills from its own grid (fallback)", () => {
    const section = sectionOf({ start: 0, end: 22 });
    const cuts = buildCutList(inputOf({ sections: [section], target: 22, events: [] }));

    expect(cuts.map((c) => c.t)).toEqual([2, 4, 6, 8, 10, 12, 14, 16, 18, 20]);
    for (const c of cuts) expect(c.source).toBe("grid");
    for (const gap of gapsOf(cuts, 22)) expect(gap).toBeGreaterThanOrEqual(minGapSec(50) - 1e-6);
  });

  it("bass-poor sections promote Tier-2 onsets instead of going bare", () => {
    // Same section, no Tier-1 at all: the Tier-2 pool carries the section.
    const events: OnsetEvent[] = [];
    for (let k = 0; k < 9; k += 1) events.push(ev(1.25 + 2.4 * k, 2, 0.2));
    const cuts = buildCutList(inputOf({ sections: [sectionOf({ start: 0, end: 22 })], target: 22, events }));

    expect(tiersOf(cuts, 1)).toBe(0);
    expect(tiersOf(cuts, 2)).toBe(9);
    for (const c of cuts) expect(c.source).toBe("onset");
    for (const gap of gapsOf(cuts, 22)) expect(gap).toBeGreaterThanOrEqual(minGapSec(50) - 1e-6);
  });

  it("the Energy-scaled gap holds at both extremes", () => {
    expect(minGapSec(0)).toBeCloseTo(1.4, 6);
    expect(minGapSec(50)).toBeCloseTo(1.2, 6);
    expect(minGapSec(100)).toBeCloseTo(1.0, 6);
    expect(minGapSec(100)).toBeGreaterThanOrEqual(config.holds.video.min);

    for (const energy of [0, 100]) {
      const g = minGapSec(energy);
      // Dense kicks: the selector may only keep every gap-legal one.
      const events: OnsetEvent[] = [];
      for (let k = 0; k * 0.6 < 29.5; k += 1) events.push(ev(0.65 + 0.6 * k, 1, 0.5));
      const cuts = buildCutList(
        inputOf({ sections: [sectionOf({ start: 0, end: 30 })], target: 30, events, energy }),
      );
      expect(cuts.length).toBeGreaterThan(4);
      for (const gap of gapsOf(cuts, 30)) expect(gap).toBeGreaterThanOrEqual(g - 1e-6);
    }
  });

  it("burst sections keep frame slices — the one gated min-gap exception", () => {
    const burst = sectionOf({ role: "hook", cutPattern: "burst", beatsPerCut: [1, 2], start: 0, end: 3 });
    const cuts = buildCutList(inputOf({ sections: [burst], target: 3 }));

    expect(cuts.length).toBeGreaterThanOrEqual(6);
    for (const c of cuts) expect(c.source).toBe("burst");
    const frame = config.planner.cuts.burst.framesMin / config.canvas.fps;
    const maxSlice = config.planner.cuts.burst.framesMax / config.canvas.fps;
    const gaps = gapsOf(cuts, 3);
    expect(gaps[0]).toBeCloseTo(frame, 6);
    for (const gap of gaps.slice(0, -1)) expect(gap).toBeLessThanOrEqual(maxSlice + 1e-6);
    // The tail absorbs the remainder — it stays even under holds.video.min.
    expect(gaps[gaps.length - 1]).toBeLessThan(config.holds.video.min);
    expect(gaps[gaps.length - 1]).toBeGreaterThanOrEqual(videoFloorSec() - 1e-6);
  });
});

// ---------------------------------------------------------------------------
// Repair passes
// ---------------------------------------------------------------------------

describe("cut list: repair passes (A min gap, B long gap, C final slot)", () => {
  it("the exact drop cut takes no lead and survives the min-gap pass", () => {
    // Drop at 1.0 s: legal for a drop-cut section (video.min bounds) but
    // 1.0 s from the implicit start — under the 1.2 s gap. Stage 07 wants a
    // cut and a hit on the same frame, so it stays, exactly, leadless.
    const section = sectionOf({ cutPattern: "drop-cut", start: 0, end: 24 });
    const events = [ev(4.05, 1, 0.5), ev(6.45, 1, 0.5), ev(8.85, 1, 0.5)];
    const cuts = buildCutList(inputOf({ sections: [section], target: 24, events, drop: 1.0 }));

    expect(cuts[0]?.t).toBe(1.0);
    expect(cuts[0]?.source).toBe("onset");
    expect(cuts[0]?.tier).toBe(1);
    // and the onset-derived cuts keep their lead
    expect(cuts.some((c) => c.t === at(4.05))).toBe(true);
    for (const gap of gapsOf(cuts, 24).slice(1)) expect(gap).toBeGreaterThanOrEqual(minGapSec(50) - 1e-6);
  });

  it("an over-long gap splits at a beat; a long tail splits on an onset", () => {
    // n = 3 (16-beat windows over 30 s): picks 2 Tier-1 + 1 Tier-2 and then
    // hands two long gaps to the repair passes.
    const section = sectionOf({ start: 0, end: 30, beatsPerCut: [16, 16] });
    const events = [ev(2.05, 1, 0.5), ev(6.05, 1, 0.5), ev(20.05, 2, 0.2), ev(26.05, 2, 0.2)];
    const cuts = buildCutList(inputOf({ sections: [section], target: 30, events }));

    // B: the 6 -> 20 hole has no Tier-2 inside, so it lands on the beat
    // nearest its midpoint (grid source).
    expect(cuts.some((c) => c.t === 13 && c.source === "grid")).toBe(true);
    // C: the 20 -> 30 tail is over holds.video.max, so the ladder takes the
    // strongest usable onset inside the window — engine lead applied.
    expect(cuts.some((c) => c.t === at(26.05) && c.source === "split" && c.tier === 2)).toBe(true);
    // and the final slot is a normal hold
    const gaps = gapsOf(cuts, 30);
    for (const gap of gaps) expect(gap).toBeLessThanOrEqual(config.holds.video.max + 1e-6);
    expect(gaps[gaps.length - 1]).toBeGreaterThanOrEqual(config.holds.video.min - 1e-6);
    expect(gaps[gaps.length - 1]).toBeLessThanOrEqual(config.holds.video.max + 1e-6);
  });
});

// ---------------------------------------------------------------------------
// Impacts (grid sections) and determinism
// ---------------------------------------------------------------------------

describe("cut list: impacts in grid sections (bass only for impacts)", () => {
  const gridSection = sectionOf({ role: "breathe", start: 0, end: 24, beatsPerCut: [8, 8] });
  const baseline = buildCutList(inputOf({ sections: [gridSection], target: 24, events: [] }));

  it("follows the pattern without events (all grid, gaps legal)", () => {
    expect(baseline.map((c) => c.t)).toEqual([4, 8, 12, 16, 20]);
    for (const c of baseline) expect(c.source).toBe("grid");
    for (const gap of gapsOf(baseline, 24)) expect(gap).toBeGreaterThanOrEqual(minGapSec(50) - 1e-6);
  });

  it("a strong Tier-1 hit snaps the nearest grid cut onto itself", () => {
    const p = at(8.05); // 17 ms from the cut at 8.0 — inside half a beat
    const cuts = buildCutList(
      inputOf({ sections: [gridSection], target: 24, events: [ev(8.05, 1, 0.9)] }),
    );
    expect(cuts).toHaveLength(baseline.length); // snapped, not added
    const snapped = cuts.find((c) => c.t === p);
    expect(snapped?.source).toBe("onset");
    expect(snapped?.tier).toBe(1);
  });

  it("a strong Tier-1 hit with no grid cut nearby adds one (gap-gated)", () => {
    const p = at(10.05); // between 8 and 12, over min gap from both
    const cuts = buildCutList(
      inputOf({ sections: [gridSection], target: 24, events: [ev(10.05, 1, 0.9)] }),
    );
    expect(cuts).toHaveLength(baseline.length + 1);
    const added = cuts.find((c) => c.t === p);
    expect(added?.source).toBe("onset");
    expect(added?.tier).toBe(1);
    for (const gap of gapsOf(cuts, 24)) expect(gap).toBeGreaterThanOrEqual(minGapSec(50) - 1e-6);
  });

  it("a weak hit is no impact: the grid section is untouched", () => {
    const weak = buildCutList(
      inputOf({ sections: [gridSection], target: 24, events: [ev(10.05, 1, 0.2)] }),
    );
    expect(weak).toEqual(baseline);
  });

  it("is deterministic: same inputs, identical cuts (seed never enters)", () => {
    const again = buildCutList(inputOf({ sections: [gridSection], target: 24, events: [] }));
    expect(again).toEqual(baseline);
    const dense = [ev(8.05, 1, 0.9), ev(10.05, 1, 0.9), ev(16.4, 2, 0.3)];
    const a = buildCutList(inputOf({ sections: [gridSection], target: 24, events: dense }));
    const b = buildCutList(inputOf({ sections: [gridSection], target: 24, events: dense }));
    expect(a).toEqual(b);
  });
});

// ---------------------------------------------------------------------------
// The done-when line: one fixture track with a known three-hit drop
// ---------------------------------------------------------------------------

describe("known three-hit drop: the cuts land on the bass (P2-M7 done-when)", () => {
  const seconds = 12;
  const hits: readonly number[] = [6, 7.6, 9]; // spaced over the min gap
  const detection = analyse(
    synthesizePercussion({ bpm: 100, seconds, threeHitDrop: [6, 7.6, 9], hats: true }),
    seconds,
  );

  const sections: PlannedSection[] = [
    sectionOf({
      role: "build",
      label: "Build",
      cutPattern: "accelerating",
      beatsPerCut: [1, 4],
      start: 0,
      end: 6,
    }),
    sectionOf({ start: 6, end: 12, beatsPerCut: [1, 1] }),
  ];
  const grid: BeatGrid = {
    bpm: detection.bpm,
    beatSec: 60 / detection.bpm,
    origin: 0,
    beats: detection.beats,
    drops: detection.drops,
  };
  const buildList = (): CutPoint[] =>
    buildCutList(
      inputOf({ sections, target: seconds, grid, events: detection.events, energy: 50, drop: 6 }),
    );
  const cuts = buildList();

  it("the detector reads every drop hit as a Tier-1 bass hit", () => {
    for (const hit of hits) {
      const event = detection.events.find((e) => Math.abs(e.t - hit) <= 0.05);
      expect(event, `no event on the hit at ${hit}`).toBeDefined();
      expect(event?.band).toBe("low");
      expect(event?.tier).toBe(1);
    }
  });

  it("a cut lands on each of the three hits (lead before the sound)", () => {
    for (const hit of hits) {
      const landed = cuts.some((c) => c.t <= hit + 1e-9 && hit - c.t <= 0.06);
      expect(landed, `no cut on the hit at ${hit} (cuts: ${cuts.map((c) => c.t).join(", ")})`).toBe(true);
    }
    // The bass cuts are Tier 1, so the tier map feeds the hit planner.
    const tiers = cutTiers(cuts);
    expect(tiers.get(at(7.6))).toBe(1);
    expect(tiers.get(at(9.0))).toBe(1);
  });

  it("keeps the gap, slot and section rules over the whole list", () => {
    expect(cuts.length).toBeGreaterThan(3);
    expect(cuts.find((c) => c.t === 6)?.source).toBe("boundary"); // sections never merge
    const gaps = gapsOf(cuts, seconds);
    for (const gap of gaps) {
      expect(gap).toBeGreaterThanOrEqual(minGapSec(50) - 1e-6);
      expect(gap).toBeLessThanOrEqual(config.holds.video.max + 1e-6);
    }
    expect(gaps[gaps.length - 1]).toBeGreaterThanOrEqual(config.holds.video.min - 1e-6);
  });

  it("is deterministic: same track, same cuts", () => {
    expect(buildList()).toEqual(cuts);
  });
});

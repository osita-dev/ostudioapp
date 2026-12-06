/**
 * P2-M8 velocity edits (addendum "Velocity edits" / ER-11): slow ≈0.4×
 * before the drop, a ramp in the slot running into it, a snap ~2× on the
 * drop — while every slot keeps its duration and the beat grid never moves.
 * The spine is the done-when: "a Hype edit shows a clean ramp around the
 * drop in preview and export, with a parity test and the beat grid
 * unbroken." Preview and export agree because both read ONE integral of the
 * speed curve (sourceTimeAt → integrateRate), the same rule the freeze
 * tests already pin (tests/hits.test.ts "the rule preview and export share").
 */
import { describe, expect, it } from "vitest";
import { config } from "../src/config";
import { exportFrameTime } from "../src/render/exportSchedule";
import { buildProject, refRate, type BuildInputs, type BuildMediaInput } from "../src/engine/build";
import { getRecipe, listRecipes } from "../src/engine/recipes";
import type { BeatMap, Hit, OnsetEvent, Slot } from "../src/engine/types";
import { resolveSpeed } from "../src/presets/registry";
import { integrateRate } from "../src/presets/speed";
import { freezeCovering, sourceTimeAt, speedRateAt } from "../src/render/timeline";

const DROP = 10;
const on = (t: number, target: number) => Math.abs(t - target) < 1e-3;

const video = (id: string, duration = 30): BuildMediaInput => ({
  id,
  kind: "video",
  duration,
  width: 1920,
  height: 1080,
});

const beatMapOf = (bpm: number, firstBeat: number, beats: number, drops: number[] = []): BeatMap => {
  const beatSec = 60 / bpm;
  const list: number[] = [];
  for (let i = 0; i < beats; i += 1) list.push(firstBeat + i * beatSec);
  return { mediaId: "track-1", bpm, beats: list, onsets: [...list], drops, energyCurve: [] };
};

const media = Array.from({ length: 40 }, (_, i) => video(`v${i}`));

const hypeInputs = (over: Partial<BuildInputs> = {}): BuildInputs => ({
  media,
  recipeId: "hype",
  length: { targetLength: 30, fitMode: "best" },
  beatMap: beatMapOf(120, 0, 60, [DROP]),
  seed: 1,
  now: 1_700_000_000_000,
  projectId: "velocity-fixture",
  ...over,
});

/** The same build with the kill switch off (restored in the same breath). */
const buildWithoutVelocity = (inputs: BuildInputs): ReturnType<typeof buildProject> => {
  const was = config.velocity.enabled;
  try {
    config.velocity.enabled = false;
    return buildProject(inputs);
  } finally {
    config.velocity.enabled = was;
  }
};

describe("velocity around the drop (P2-M8, ER-11)", () => {
  const project = buildProject(hypeInputs());

  it("the build runs slow, the slot into the drop ramps, the drop slot snaps", () => {
    // A boundary sits on the drop (the arc pins Peak to it, Stage 08) …
    const snap = project.slots.find((slot) => on(slot.start, DROP));
    expect(snap).toBeDefined();
    // … and the slot before it ramps across its own duration.
    const ramp = project.slots.find((slot) => on(slot.start + slot.duration, DROP));
    expect(ramp).toBeDefined();
    expect(ramp?.speed.id).toBe("ramp");
    expect(ramp?.speed.params?.from).toBe(config.velocity.slowRate);
    expect(ramp?.speed.params?.to).toBe(config.velocity.rampTo);
    expect(ramp?.speed.params?.sweepSec).toBeCloseTo(ramp?.duration ?? -1, 6);

    // The snap on the drop is fast (DEFAULT), at the brief's ~2×.
    expect(snap?.speed.id).toBe("fast");
    expect(snap?.speed.params?.rate).toBe(config.velocity.snapRate);
    expect(config.velocity.snapRate).toBeGreaterThan(config.velocity.rampTo);

    // Everything else in the build section plays the slow rate.
    const buildSlots = project.slots.filter((slot) => slot.sectionRole === "build");
    expect(buildSlots.length).toBeGreaterThan(1);
    for (const slot of buildSlots) {
      if (slot.id === ramp?.id) continue;
      expect(slot.speed.id).toBe("slow");
      expect(slot.speed.params?.rate).toBe(config.velocity.slowRate);
    }
    // Outside the pre-drop stretch nothing carries the velocity rate —
    // hook, peak and the rest keep their seeded style picks.
    for (const slot of project.slots) {
      if (slot.sectionRole === "build") continue;
      expect(slot.speed.params?.rate).not.toBe(config.velocity.slowRate);
      expect(slot.speed.id).not.toBe("ramp");
    }
  });

  it("the beat grid is unbroken: velocity moves speed, never a cut", () => {
    const off = buildWithoutVelocity(hypeInputs());
    // Starts, durations and trims are byte-identical with the pass on or
    // off — the velocity work is a pure speed overlay after placement.
    expect(project.slots.map((slot) => slot.start)).toEqual(off.slots.map((slot) => slot.start));
    expect(project.slots.map((slot) => slot.duration)).toEqual(
      off.slots.map((slot) => slot.duration),
    );
    expect(project.slots.map((slot) => slot.sourceIn)).toEqual(
      off.slots.map((slot) => slot.sourceIn),
    );
    // The only thing it changed: the speeds (and the windows sized from them).
    expect(project.slots.map((slot) => slot.speed)).not.toEqual(
      off.slots.map((slot) => slot.speed),
    );
    expect(project.slots.some((slot) => slot.speed.id === "ramp")).toBe(true);
    expect(off.slots.some((slot) => slot.speed.id === "ramp")).toBe(false);
    // The slots still tile the target exactly.
    const total = project.slots.reduce((sum, slot) => sum + slot.duration, 0);
    expect(total).toBeCloseTo(30, 6);
  });

  it("durations are preserved and every window covers the curve's integral", () => {
    const velocitySlots = project.slots.filter(
      (slot) =>
        slot.speed.id === "ramp" ||
        slot.speed.params?.rate === config.velocity.slowRate ||
        slot.speed.params?.rate === config.velocity.snapRate,
    );
    expect(velocitySlots.length).toBeGreaterThan(1);
    for (const slot of velocitySlots) {
      // The window holds exactly what the curve consumes over the slot —
      // duration untouched, only which source seconds play changes.
      expect(slot.sourceOut - slot.sourceIn).toBeCloseTo(slot.duration * refRate(slot.speed), 6);
      expect(slot.duration).toBeGreaterThan(0);
    }
    const ramp = project.slots.find((slot) => slot.speed.id === "ramp");
    expect(refRate(ramp?.speed ?? { id: "ramp" })).toBeCloseTo(
      (config.velocity.slowRate + config.velocity.rampTo) / 2,
      9,
    );
  });
});

describe("cut mode keeps the grid (P2-M8)", () => {
  const events: OnsetEvent[] = [
    { t: 8, band: "low", strength: 0.7, tier: 1 },
    { t: 9, band: "mid", strength: 0.2, tier: 2 },
    { t: DROP, band: "low", strength: 0.8, tier: 1 }, // the drop cut itself
    { t: 11, band: "mid", strength: 0.2, tier: 2 },
    { t: 13, band: "low", strength: 0.7, tier: 1 },
    { t: 20, band: "low", strength: 0.7, tier: 1 },
    { t: 24, band: "low", strength: 0.7, tier: 1 },
  ];
  const cutInputs = (over: Partial<BuildInputs> = {}): BuildInputs =>
    hypeInputs({ beatMap: { ...beatMapOf(120, 0, 60, [DROP]), events }, ...over });

  it("identical starts and durations on/off, with the ramp/snap pair on the drop", () => {
    const onVelocity = buildProject(cutInputs());
    const offVelocity = buildWithoutVelocity(cutInputs());
    expect(onVelocity.slots.map((slot) => slot.start)).toEqual(
      offVelocity.slots.map((slot) => slot.start),
    );
    expect(onVelocity.slots.map((slot) => slot.duration)).toEqual(
      offVelocity.slots.map((slot) => slot.duration),
    );
    // The cut list still lands the drop cut, and velocity hangs its pair on it.
    const snap = onVelocity.slots.find((slot) => on(slot.start, DROP));
    expect(snap?.speed.id).toBe("fast");
    expect(snap?.speed.params?.rate).toBe(config.velocity.snapRate);
    const ramp = onVelocity.slots.find((slot) => on(slot.start + slot.duration, DROP));
    expect(ramp?.speed.id).toBe("ramp");
    expect(ramp?.speed.params?.sweepSec).toBeCloseTo(ramp?.duration ?? -1, 6);
  });
});

describe("the speed integral is the rule preview and export share (P2-M8 parity)", () => {
  const rampSlot = (over: Partial<Slot> = {}): Slot => ({
    id: "slot-0",
    mediaId: "m1",
    start: 0,
    duration: 4,
    sourceIn: 2,
    sourceOut: 4.8,
    locked: false,
    speed: { id: "ramp", params: { from: 0.4, to: 1, sweepSec: 4 } },
    camera: { id: "none" },
    effect: null,
    transitionOut: null,
    sfx: null,
    fill: "none",
    sectionRole: "build",
    beatRole: "fill",
    ...over,
  });

  // Closed form of the builder's ramp: rate(u) = 0.4 + (1 − 0.4)·u/4, so
  // ∫₀^τ = 0.4τ + 0.075τ² added to the trim start.
  const analytic = (tau: number) => 2 + 0.4 * tau + 0.075 * tau * tau;

  it("a ramp integrates exactly and flat rates stay Phase 1", () => {
    const slot = rampSlot();
    expect(sourceTimeAt(slot, 0)).toBe(2); // exact, as every flat rate is
    for (const t of [0.25, 1, 1.75, 2.5, 3.33, 4]) {
      expect(sourceTimeAt(slot, t)).toBeCloseTo(analytic(t), 9);
    }
    // The integral lands exactly on the window the builder sized for it.
    expect(sourceTimeAt(slot, 4)).toBeCloseTo(4.8, 6);

    const flat = rampSlot({ speed: { id: "normal" }, sourceOut: 10 });
    expect(sourceTimeAt(flat, 1.25)).toBe(3.25); // the Phase 1 line, untouched
    const slow = rampSlot({ speed: { id: "slow", params: { rate: 0.8 } }, sourceOut: 10 });
    expect(sourceTimeAt(slow, 1.25)).toBeCloseTo(3, 9);
  });

  it("preview's continuous times and export's frame walk read the same curve", () => {
    const slot = rampSlot();
    let previous = -1;
    // Export walks exportFrameTime(i, fps); preview asks at arbitrary t.
    // Both land in sourceTimeAt, so the same t gives the same source time
    // and the ramp only ever moves forward (no rewinding frames on screen).
    for (let i = 0; i <= 120; i += 1) {
      const t = exportFrameTime(i, 30);
      if (t > 4) break;
      const at = sourceTimeAt(slot, t);
      expect(at).toBeCloseTo(analytic(t), 9);
      expect(at).toBeGreaterThanOrEqual(previous);
      previous = at;
    }
    expect(previous).toBeGreaterThan(2); // it really travelled the ramp
  });

  it("freeze composes with the ramp — one rule for both paths", () => {
    const slot = rampSlot();
    const freeze: Hit = { id: "freeze-1", type: "freeze", time: 1, duration: 0.5, intensity: 1 };
    expect(freezeCovering([freeze], 1.25)?.id).toBe("freeze-1");
    expect(freezeCovering([freeze], 1.6)).toBeNull();
    expect(freezeCovering(undefined, 1.25)).toBeNull();
    for (const t of [1, 1.25, 1.4999]) {
      expect(sourceTimeAt(slot, t, [freeze])).toBeCloseTo(analytic(1), 9);
    }
    expect(sourceTimeAt(slot, 1.6, [freeze])).toBeCloseTo(analytic(1.6), 9);
  });

  it("the shared rate: preview's playbackRate and export's blend gate", () => {
    const slot = rampSlot();
    expect(speedRateAt(slot, 0)).toBeCloseTo(0.4, 9);
    expect(speedRateAt(slot, 2)).toBeCloseTo(0.7, 9);
    expect(speedRateAt(slot, 4)).toBeCloseTo(1, 9);
    // Export blends only while slower than real time; 1× never blends, so
    // ordinary exports keep their exact Phase 1 pixels.
    expect(speedRateAt(slot, 0) < 1).toBe(true);
    expect(speedRateAt(rampSlot({ speed: { id: "normal" } }), 2) < 1).toBe(false);
    expect(speedRateAt(rampSlot({ speed: { id: "fast", params: { rate: 2 } } }), 0) < 1).toBe(
      false,
    );
  });

  it("integrateRate: constants exact, unknown ids render at 1×", () => {
    expect(integrateRate(resolveSpeed("normal"), {}, 2)).toBe(2);
    expect(integrateRate(resolveSpeed("slow"), {}, 2)).toBeCloseTo(1.6, 9);
    expect(integrateRate(null, {}, 1.5)).toBe(1.5); // registry fallback rule
    expect(integrateRate(resolveSpeed("slow"), {}, 0)).toBe(0);
    expect(integrateRate(resolveSpeed("slow"), {}, -1)).toBe(0); // before the slot
    expect(resolveSpeed("ramp")).not.toBeNull(); // registered like every preset
  });
});

describe("recipe allowance (P2-M8)", () => {
  it("only Hype opts into velocity", () => {
    expect(getRecipe("hype")?.velocity).toBe(true);
    for (const recipe of listRecipes()) {
      if (recipe.id === "hype") continue;
      expect(recipe.velocity).toBeFalsy();
    }
  });

  it("no drop or no allowance → nothing is wired", () => {
    const noDrop = buildProject(hypeInputs({ beatMap: beatMapOf(120, 0, 60) }));
    expect(noDrop.slots.some((slot) => slot.speed.id === "ramp")).toBe(false);
    expect(noDrop.slots.some((slot) => slot.speed.params?.rate === config.velocity.slowRate)).toBe(
      false,
    );

    // Promo has a drop too, but its brief never names velocity edits.
    const promo = buildProject(
      hypeInputs({ recipeId: "promo", beatMap: beatMapOf(120, 0, 60, [DROP]) }),
    );
    expect(promo.slots.some((slot) => slot.speed.id === "ramp")).toBe(false);
    expect(promo.slots.some((slot) => slot.speed.params?.rate === config.velocity.slowRate)).toBe(
      false,
    );
    expect(promo.slots.some((slot) => slot.speed.params?.rate === config.velocity.snapRate)).toBe(
      false,
    );
  });
});

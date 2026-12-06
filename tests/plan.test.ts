/**
 * P2-M4 — arc planner, cut patterns and hit placement (Stage 07 rules, the
 * done-when line): same inputs always give an identical plan; a build shows
 * build -> drop -> release on a track with a known drop; the hook, peak,
 * no-repeat and contrast rules hold. Everything runs through pure engine
 * functions plus `buildProject` with a fixture recipe — the app's own recipe
 * flow lands in P2-M5, so no-recipe builds are asserted to stay Phase 1.
 */
import { describe, expect, it } from "vitest";
import { config } from "../src/config";
import { buildProject, makeGrid, type BuildInputs, type BuildMediaInput } from "../src/engine/build";
import { planArc, sectionAt, storedSections } from "../src/engine/arc";
import { cutPace, videoFloorSec } from "../src/engine/cutPatterns";
import { planHits } from "../src/engine/hits";
import { getStyle } from "../src/engine/styles";
import type { BeatMap, MediaAnalysis, Recipe } from "../src/engine/types";

// ---------------------------------------------------------------------------
// Fixtures (same shape the builder's own tests use)
// ---------------------------------------------------------------------------

const video = (id: string, duration = 30): BuildMediaInput => ({
  id,
  kind: "video",
  duration,
  width: 1080,
  height: 1920,
});

const analysis = (id: string, windows: Array<[number, number, number]>): MediaAnalysis => ({
  mediaId: id,
  samples: [],
  windows: windows.map(([start, end, score]) => ({ start, end, score })),
  speechRanges: [],
});

const beatMapOf = (bpm: number, firstBeat: number, beats: number, drops: number[] = []): BeatMap => {
  const beatSec = 60 / bpm;
  const list: number[] = [];
  for (let i = 0; i < beats; i += 1) list.push(firstBeat + i * beatSec);
  return { mediaId: "track-1", bpm, beats: list, onsets: [...list], drops, energyCurve: [] };
};

/** A Hype-shaped recipe: burst hook, accelerating build, peak, breathe, outro. */
const fixtureRecipe: Recipe = {
  id: "fixture-hype",
  label: "Fixture Hype",
  description: "Test recipe shaped like Stage 05 Hype",
  flavors: [{ id: "fixture-forte", label: "Forte", baseStyleId: "energetic" }],
  defaultEnergy: 80,
  musicRequired: true,
  fallbackBpm: 128,
  keepOrderDefault: false,
  sections: [
    { role: "hook", label: "Hook", share: [0.05, 0.1], cutPattern: "burst", beatsPerCut: [1, 2], hitDensity: 0.8 },
    { role: "build", label: "Build", share: [0.2, 0.3], cutPattern: "accelerating", beatsPerCut: [1, 4], hitDensity: 0.5, repeatOnLong: true },
    { role: "peak", label: "Peak", share: [0.4, 0.6], cutPattern: "steady", beatsPerCut: [1, 1], hitDensity: 0.7, repeatOnLong: true },
    { role: "breathe", label: "Breathe", share: [0.1, 0.15], cutPattern: "hold-then-hit", beatsPerCut: [2, 6], hitDensity: 0.3 },
    { role: "outro", label: "Outro", share: [0.1, 0.15], cutPattern: "drop-cut", beatsPerCut: [2, 4], hitDensity: 0.5 },
  ],
  hits: [
    { type: "flash", weight: 3, sfxIds: ["shutter.wav"], heavy: false },
    { type: "snap-zoom", weight: 2, sfxIds: [], heavy: false }, // empty -> type default sound
    { type: "zoom-punch", weight: 3, sfxIds: ["punch.wav"], heavy: true },
    { type: "shake", weight: 2, sfxIds: ["impact.wav"], heavy: true },
    { type: "glitch", weight: 1, sfxIds: ["glitch.wav"], heavy: false },
    { type: "freeze", weight: 1, sfxIds: ["riser.wav"], heavy: false },
  ],
  look: [],
  text: { kinetic: true, endCard: true },
  sound: { sfxEnabled: true, crowdLevel: 0.5 },
};

const media = Array.from({ length: 12 }, (_, i) => video(`v${i}`, 30));

const buildInputs = (over: Partial<BuildInputs> = {}): BuildInputs => ({
  media,
  // "reuse": Hype-style edits recycle footage across sections — best-fit's
  // one-pass rule would stop the walk after the burst hook (12 items, ~2.4s).
  length: { targetLength: 30, fitMode: "reuse" },
  seed: 1,
  now: 1_700_000_000_000,
  projectId: "plan-fixture",
  analyses: new Map(media.map((m) => [m.id, analysis(m.id, [[1, 14, 0.9]])])),
  recipe: fixtureRecipe,
  ...over,
});

const cutTimes = (slots: readonly { start: number }[]) =>
  slots.map((s) => s.start).filter((t) => t > 1e-6);

// ---------------------------------------------------------------------------
// Arc planner
// ---------------------------------------------------------------------------

describe("arc planner (Stage 07, P6 floors/repeat)", () => {
  const arcOf = (duration: number, over: Partial<Parameters<typeof planArc>[0]> = {}) =>
    planArc({
      recipe: fixtureRecipe,
      duration,
      energy: 50,
      grid: makeGrid(getStyle("energetic"), duration),
      ...over,
    });

  it("is deterministic: the same inputs give an identical plan", () => {
    expect(arcOf(30)).toEqual(arcOf(30));
    expect(arcOf(60, { energy: 90 })).toEqual(arcOf(60, { energy: 90 }));
  });

  it("sections tile the whole timeline in order, non-negative", () => {
    const plan = arcOf(30);
    expect(plan.sections[0]?.start).toBe(0);
    expect(plan.sections[plan.sections.length - 1]?.end).toBe(30);
    for (let i = 0; i < plan.sections.length; i += 1) {
      const s = plan.sections[i]!;
      expect(s.end).toBeGreaterThanOrEqual(s.start);
      if (i > 0) expect(s.start).toBe(plan.sections[i - 1]!.end);
    }
    expect(plan.sections.map((s) => s.role)).toEqual(["hook", "build", "peak", "breathe", "outro"]);
  });

  it("P6: every section keeps its minimum floor and the parts re-normalize", () => {
    // 15 s: 5 sections x 2 s floor fits, nominal shares overshoot, floors win.
    const plan = arcOf(15);
    const total = plan.sections.reduce((sum, s) => sum + (s.end - s.start), 0);
    expect(total).toBeCloseTo(15, 6);
    for (const s of plan.sections) expect(s.end - s.start).toBeGreaterThanOrEqual(config.planner.arc.floorSec - 1e-6);
    // infeasible floors (sum of floors > length): every section still tiles
    // the whole with a positive length — no zero-width section appears.
    const tiny = arcOf(8);
    expect(tiny.sections.reduce((sum, s) => sum + (s.end - s.start), 0)).toBeCloseTo(8, 6);
    for (const s of tiny.sections) expect(s.end - s.start).toBeGreaterThan(0);
  });

  it("repeat-on-long: Build+Peak run twice total for 45 s or more", () => {
    const long = arcOf(60).sections.map((s) => s.role);
    expect(long).toEqual(["hook", "build", "peak", "build", "peak", "breathe", "outro"]);
    expect(arcOf(44).sections.map((s) => s.role)).toEqual(["hook", "build", "peak", "breathe", "outro"]);
    // and the long plan still tiles exactly
    const plan = arcOf(60);
    expect(plan.sections[plan.sections.length - 1]?.end).toBe(60);
  });

  it("drop alignment: Peak starts exactly on the drop, before = build, after = release", () => {
    const plan = arcOf(30, { drop: 10 });
    const peak = plan.sections.find((s) => s.role === "peak")!;
    expect(peak.start).toBeCloseTo(10, 6);
    expect(plan.drop).toBe(10);
    const total = plan.sections.reduce((sum, s) => sum + (s.end - s.start), 0);
    expect(total).toBeCloseTo(30, 6);
    let prevEnd = 0;
    for (const s of plan.sections) {
      expect(s.start).toBeCloseTo(prevEnd, 6); // no gaps or inversions
      prevEnd = s.end;
    }
  });

  it("snaps interior boundaries to beat-grid points (drop boundary excepted)", () => {
    const grid = makeGrid(getStyle("energetic"), 30);
    const plan = planArc({
      recipe: fixtureRecipe,
      duration: 30,
      energy: 50,
      drop: 10,
      grid,
    });
    plan.sections.forEach((s, i) => {
      if (i === 0) return;
      if (i === plan.sections.findIndex((p) => p.role === "peak")) {
        expect(s.start).toBe(10); // drop pinned, not snapped
        return;
      }
      expect(grid.beats.some((b) => Math.abs(b - s.start) < 1e-6)).toBe(true);
    });
  });

  it("Energy scales cuts and densities: high Energy = shorter cuts, more hits", () => {
    const calm = arcOf(30, { energy: 0 });
    const hype = arcOf(30, { energy: 100 });
    for (let i = 0; i < calm.sections.length; i += 1) {
      const c = calm.sections[i]!;
      const h = hype.sections[i]!;
      expect(h.beatsPerCut[0]).toBeLessThan(c.beatsPerCut[0]);
      expect(h.hitDensity).toBeGreaterThan(c.hitDensity);
      // contrast ceiling (Stage 12: some cuts must stay hit-free)
      expect(h.hitDensity).toBeLessThanOrEqual(1 - config.planner.hits.minNoHitShare + 1e-6);
    }
  });

  it("sectionAt is start-inclusive / end-exclusive", () => {
    const plan = arcOf(30);
    expect(sectionAt(plan.sections, 0)?.role).toBe("hook");
    const boundary = plan.sections[1]!.start;
    expect(sectionAt(plan.sections, boundary)?.role).toBe("build");
    expect(sectionAt(plan.sections, boundary - 1e-3)?.role).toBe("hook");
  });

  it("storedSections keeps the schema slice (role/start/end only)", () => {
    const stored = storedSections(arcOf(30));
    expect(Object.keys(stored[0]!)).toEqual(["role", "start", "end"]);
  });
});

// ---------------------------------------------------------------------------
// Cut patterns
// ---------------------------------------------------------------------------

describe("cut patterns (Stage 07)", () => {
  const section = (cutPattern: import("../src/engine/types").CutPattern, beats: [number, number], beatScale = 1) => ({
    role: "build" as const,
    label: "Build",
    start: 0,
    end: 20,
    cutPattern,
    beatsPerCut: beats,
    beatScale,
    hitDensity: 0.5,
  });

  it("steady and drop-cut return their scaled beat range", () => {
    const steady = cutPace(section("steady", [1, 2]), 0);
    expect(steady).toEqual({ kind: "range", beats: [1, 2] });
    const drop = cutPace(section("drop-cut", [2, 4]), 0, 12);
    expect(drop.kind).toBe("range");
    if (drop.kind === "range") expect(drop.forceAt).toBe(12);
    const noDrop = cutPace(section("drop-cut", [2, 4]), 0, null);
    expect(noDrop.kind === "range" && noDrop.forceAt).toBeUndefined();
  });

  it("accelerating walks the 4-then-2-then-1 sequence, Energy-scaled", () => {
    const sec = section("accelerating", [1, 4]);
    const seq = config.planner.cuts.acceleratingBeats;
    expect(cutPace(sec, 0)).toEqual({ kind: "beats", beats: seq[0] });
    expect(cutPace(sec, 1)).toEqual({ kind: "beats", beats: seq[1] });
    expect(cutPace(sec, 2)).toEqual({ kind: "beats", beats: seq[2] });
    expect(cutPace(sec, 3)).toEqual({ kind: "beats", beats: seq[0] });
    const half = { ...sec, beatScale: 0.5 };
    expect(cutPace(half, 0)).toEqual({ kind: "beats", beats: seq[0]! * 0.5 });
  });

  it("hold-then-hit alternates a full-range hold and the shortest cut", () => {
    const sec = section("hold-then-hit", [2, 6]);
    expect(cutPace(sec, 0)).toEqual({ kind: "beats", beats: 6 });
    expect(cutPace(sec, 1)).toEqual({ kind: "beats", beats: 2 });
    expect(cutPace(sec, 2)).toEqual({ kind: "beats", beats: 6 });
  });

  it("burst is the gated off-grid exception: 3-8 frames below the comfort floor", () => {
    expect(cutPace(section("burst", [1, 2]), 0)).toEqual({ kind: "burst" });
    const burst = config.planner.cuts.burst;
    expect(burst.framesMin).toBe(3);
    expect(burst.framesMax).toBe(8);
    expect(videoFloorSec()).toBeCloseTo(burst.framesMin / config.canvas.fps, 6);
    expect(videoFloorSec()).toBeLessThan(config.holds.video.min);
    // gate off: the normal floor is back — every clamp honours holds.video.min
    const was = burst.enabled;
    try {
      burst.enabled = false;
      expect(videoFloorSec()).toBe(config.holds.video.min);
    } finally {
      burst.enabled = was;
    }
  });
});

// ---------------------------------------------------------------------------
// Builder integration: build -> drop -> release
// ---------------------------------------------------------------------------

describe("slot builder consumes the plan (Stage 09)", () => {
  it("same inputs + seed give an identical plan-carrying project", () => {
    const a = buildProject(buildInputs());
    const b = buildProject(buildInputs());
    expect(a).toEqual(b);
    expect(a.sections.length).toBeGreaterThan(0);
    expect(a.hits.length).toBeGreaterThan(0);
  });

  it("build -> drop -> release on a track with a known drop", () => {
    const drop = 10;
    const project = buildProject(
      buildInputs({ beatMap: beatMapOf(120, 0, 100, [drop]) }),
    );
    const peak = project.sections.find((s) => s.role === "peak")!;
    const build = project.sections.find((s) => s.role === "build")!;
    expect(peak.start).toBeCloseTo(drop, 6);
    expect(build.end).toBeCloseTo(drop, 6); // build runs into the drop
    const breathe = project.sections.find((s) => s.role === "breathe")!;
    expect(breathe.start).toBeGreaterThan(drop); // release comes after it
    // a slot boundary sits exactly on the drop, with the drop beat role
    const atDrop = project.slots.find((s) => Math.abs(s.start - drop) < 1e-3);
    expect(atDrop).toBeDefined();
    expect(atDrop?.beatRole).toBe("drop");
    // and every later slot falls inside its own section
    for (const slot of project.slots) {
      expect(slot.sectionRole).not.toBeNull();
      expect(slot.beatRole).not.toBeNull();
    }
  });

  it("sections are stored on the project and slots get roles everywhere", () => {
    const project = buildProject(buildInputs());
    expect(project.sections.map((s) => s.role)).toEqual(["hook", "build", "peak", "breathe", "outro"]);
    for (const slot of project.slots) expect(slot.sectionRole).not.toBeNull();
    expect(new Set(project.slots.map((s) => s.beatRole)).size).toBeGreaterThan(1);
  });

  it("burst hook slots are frame-locked below the comfort floor", () => {
    const project = buildProject(buildInputs());
    const hook = project.sections.find((s) => s.role === "hook")!;
    const burstSlots = project.slots.filter(
      (s) => s.start >= hook.start - 1e-6 && s.start < hook.end - 1e-6,
    );
    expect(burstSlots.length).toBeGreaterThan(1);
    for (const slot of burstSlots) {
      const frames = slot.duration * config.canvas.fps;
      expect(frames).toBeLessThanOrEqual(config.planner.cuts.burst.framesMax + 1e-4);
      // The section-finishing stub may be shorter than a planned burst cut —
      // the boundary wins there; everything else is a real 3-8 frame draw.
      const endsAtBoundary = Math.abs(slot.start + slot.duration - hook.end) < 1e-6;
      if (!endsAtBoundary) {
        expect(frames).toBeGreaterThanOrEqual(config.planner.cuts.burst.framesMin - 1e-4);
      }
    }
  });

  it("records what ran: resolved, flavor and energy from the recipe", () => {
    const project = buildProject(buildInputs());
    expect(project.recipeId).toBe("auto"); // P4: user setting; resolution UI in P2-M5
    expect(project.resolved).toEqual({ recipeId: "fixture-hype", reason: "explicit" });
    expect(project.flavorId).toBe("fixture-forte");
    expect(project.energy).toBe(fixtureRecipe.defaultEnergy);
  });

  it("without a recipe the builder stays exactly Phase 1 (no sections, no hits)", () => {
    const inputs = buildInputs();
    delete inputs.recipe;
    const project = buildProject(inputs);
    expect(project.sections).toEqual([]);
    expect(project.hits).toEqual([]);
    expect(project.resolved).toBeNull();
    expect(project.energy).toBe(config.recipes.defaultEnergy);
    for (const slot of project.slots) {
      expect(slot.sectionRole).toBeNull();
      expect(slot.beatRole).toBeNull();
    }
  });

  it("the recipe's fallback BPM drives the grid when there is no music", () => {
    const grid = makeGrid(getStyle("cinematic"), 10, null, fixtureRecipe.fallbackBpm);
    expect(grid.bpm).toBe(fixtureRecipe.fallbackBpm);
    // music still wins when present
    const withMusic = makeGrid(getStyle("cinematic"), 10, beatMapOf(96, 0.2, 40), fixtureRecipe.fallbackBpm);
    expect(withMusic.bpm).toBe(96);
  });
});

// ---------------------------------------------------------------------------
// Hit planner
// ---------------------------------------------------------------------------

describe("hit planner (Stage 07 hook / drop / contrast / no-repeat)", () => {
  const project = buildProject(buildInputs({ beatMap: beatMapOf(120, 0, 100, [10]) }));
  const cuts = cutTimes(project.slots);

  it("hook: the first hit lands within the 2 s window", () => {
    expect(project.hits.length).toBeGreaterThan(0);
    const first = Math.min(...project.hits.map((h) => h.time));
    expect(first).toBeLessThanOrEqual(config.planner.hits.hookFirstHitSec + 1e-6);
  });

  it("peak/drop: flash + zoom punch exactly on the drop with one impact sound", () => {
    const at = project.hits.filter((h) => Math.abs(h.time - 10) < 1e-3);
    expect(at.map((h) => h.type)).toContain("flash");
    expect(at.map((h) => h.type)).toContain("zoom-punch");
    for (const h of at) expect(h.intensity).toBe(1);
    // exactly one of them carries the impact; the other is explicitly silent
    const sounds = at.map((h) => h.sfxId);
    expect(sounds.filter((s) => s === "impact.wav").length).toBe(1);
    expect(sounds.filter((s) => s === "").length).toBe(1);
  });

  it("no repeat: never the same hit type twice in a row", () => {
    const hits = [...project.hits].sort((a, b) => a.time - b.time);
    for (let i = 1; i < hits.length; i += 1) {
      expect(hits[i]!.type).not.toBe(hits[i - 1]!.type);
    }
  });

  it("contrast: at least minNoHitShare of the cuts carry no hit", () => {
    const hitTimes = new Set(
      project.hits.filter((h) => h.time > 1e-6).map((h) => Math.round(h.time * 1e6)),
    );
    const withHit = cuts.filter((t) => hitTimes.has(Math.round(t * 1e6))).length;
    const forced = 3; // drop pair + possible hook fallback
    const share = 1 - withHit / cuts.length;
    expect(share).toBeGreaterThanOrEqual(config.planner.hits.minNoHitShare - forced / cuts.length);
  });

  it("density rises with Energy", () => {
    const ratio = (energy: number) => {
      const p = buildProject(buildInputs({ energy }));
      const c = cutTimes(p.slots).length;
      const withHit = new Set(p.hits.filter((h) => h.time > 1e-6).map((h) => Math.round(h.time * 1e6)));
      return withHit.size / Math.max(c, 1);
    };
    expect(ratio(100)).toBeGreaterThan(ratio(0));
  });

  it("every placed hit carries its sound (rule accent or type default)", () => {
    for (const hit of project.hits) {
      if (hit.sfxId === "") continue; // explicitly silent accent (drop composite)
      const sound = hit.sfxId ?? config.hits.sfx[hit.type];
      expect(sound).toBeTruthy();
    }
    // and the compiled timeline placed the drop's impact
    const impacts = project.sfx.filter((e) => e.sfxId === "impact.wav" && Math.abs(e.time - 10) < 1e-3);
    expect(impacts.length).toBeGreaterThanOrEqual(1);
  });

  it("planHits is deterministic and empty without hit rules", () => {
    const sections = planArc({
      recipe: fixtureRecipe,
      duration: 30,
      energy: 50,
      drop: 10,
      grid: makeGrid(getStyle("energetic"), 30, beatMapOf(120, 0, 100, [10])),
    });
    const input = {
      recipe: fixtureRecipe,
      sections: sections.sections,
      slots: project.slots,
      grid: makeGrid(getStyle("energetic"), 30, beatMapOf(120, 0, 100, [10])),
      drop: 10,
      energy: 50,
      seed: 1,
    };
    expect(planHits(input)).toEqual(planHits(input));
    expect(planHits({ ...input, recipe: { ...fixtureRecipe, hits: [] } })).toEqual([]);
    expect(planHits({ ...input, sections: [] })).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// P2-M7: hit rules follow the onset tier of the slot's cut
// ---------------------------------------------------------------------------

describe("hit tiers (P2-M7): onset cuts take tier-fitting rules", () => {
  const tierProject = buildProject(buildInputs({ beatMap: beatMapOf(120, 0, 100) }));
  const tierGrid = makeGrid(getStyle("energetic"), 30, beatMapOf(120, 0, 100));
  const tierSections = planArc({
    recipe: fixtureRecipe,
    duration: 30,
    energy: 50,
    drop: null,
    grid: tierGrid,
  }).sections;
  const starts = cutTimes(tierProject.slots);
  const heavyTypes = new Set(fixtureRecipe.hits.filter((r) => r.heavy).map((r) => r.type));
  const lightTypes = new Set(fixtureRecipe.hits.filter((r) => !r.heavy).map((r) => r.type));
  const tierInput = {
    recipe: fixtureRecipe,
    sections: tierSections,
    slots: tierProject.slots,
    grid: tierGrid,
    drop: null as number | null,
    energy: 50,
    seed: 1,
  };
  // Alternate the tiers across every cut so both pools are exercised.
  const tiers = new Map<number, 1 | 2>(
    starts.map((t, i): [number, 1 | 2] => [t, i % 2 === 0 ? 1 : 2]),
  );

  it("Tier-1 cuts only take heavy rules, Tier-2 cuts only light ones", () => {
    const hits = planHits({ ...tierInput, onsetTiers: tiers });
    expect(hits.length).toBeGreaterThan(2);
    let seen1 = 0;
    let seen2 = 0;
    for (const hit of hits) {
      // the hook's first hit may be forced — its rule ignores the tiers.
      if (hit.time <= config.planner.hits.hookFirstHitSec + 1e-6) continue;
      const match = starts.find((t) => Math.abs(t - hit.time) <= 1e-3);
      expect(match, `hit at ${hit.time} is not on a cut`).toBeDefined();
      const tier = tiers.get(match as number);
      if (tier === 1) {
        seen1 += 1;
        expect(heavyTypes.has(hit.type)).toBe(true);
      } else {
        seen2 += 1;
        expect(lightTypes.has(hit.type)).toBe(true);
      }
    }
    expect(seen1).toBeGreaterThan(0);
    expect(seen2).toBeGreaterThan(0);
  });

  it("an emptied tier pool plans no hit; the forced hook hit is exempt", () => {
    const heavyOnly: Recipe = { ...fixtureRecipe, hits: fixtureRecipe.hits.filter((r) => r.heavy) };
    const allTier2 = new Map<number, 1 | 2>(starts.map((t): [number, 1 | 2] => [t, 2]));
    const planned = planHits({ ...tierInput, recipe: heavyOnly, onsetTiers: allTier2 });
    // Tier 2 allows light rules only and heavyOnly has none left — every
    // planned pick empties out, so only the hook's forced first hit can live.
    expect(planned.length).toBeLessThanOrEqual(1);
    for (const hit of planned) {
      expect(heavyTypes.has(hit.type)).toBe(true);
      expect(hit.time).toBeLessThanOrEqual(config.planner.hits.hookFirstHitSec + 1e-6);
    }
    // the same recipe without the tiers plans plenty of hits
    expect(planHits({ ...tierInput, recipe: heavyOnly }).length).toBeGreaterThan(planned.length);
  });

  it("the forced drop pair ignores the tier (music cue, not a cut pick)", () => {
    const dropProject = buildProject(buildInputs({ beatMap: beatMapOf(120, 0, 100, [10]) }));
    const dropGrid = makeGrid(getStyle("energetic"), 30, beatMapOf(120, 0, 100, [10]));
    const dropSections = planArc({
      recipe: fixtureRecipe,
      duration: 30,
      energy: 50,
      drop: 10,
      grid: dropGrid,
    }).sections;
    const dropStarts = cutTimes(dropProject.slots);
    expect(dropStarts.some((t) => Math.abs(t - 10) <= 1e-3)).toBe(true); // boundary cut on the drop
    // Mark the drop cut Tier 2 on purpose: a light-only pool would never
    // choose zoom-punch, yet the composition still places it.
    const dropTiers = new Map<number, 1 | 2>(
      dropStarts.map((t, i): [number, 1 | 2] => [
        t,
        Math.abs(t - 10) <= 1e-3 ? 2 : i % 2 === 0 ? 1 : 2,
      ]),
    );
    const hits = planHits({
      recipe: fixtureRecipe,
      sections: dropSections,
      slots: dropProject.slots,
      grid: dropGrid,
      drop: 10,
      energy: 50,
      seed: 1,
      onsetTiers: dropTiers,
    });
    const at = hits.filter((h) => Math.abs(h.time - 10) <= 1e-3);
    expect(at.map((h) => h.type)).toContain("flash");
    expect(at.map((h) => h.type)).toContain("zoom-punch");
  });
});

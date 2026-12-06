/**
 * P2-M5 - recipe catalog, Auto picker and the look renderer (the done-when
 * line): every recipe is valid pure data the planner and builder consume;
 * the same footage and music produce clearly different Hype and Party edits
 * (arc shape, cut rate, hit density, order policy, energy, grade); the Auto
 * hint rules fire in the addendum's order; looks resolve, stay bounded and
 * are pure functions of their inputs. All recipe numbers are DEFAULT values
 * pinned here so Stage 16 tuning goes through this suite.
 *
 * P2-M6 - section and density checks (M18's done-when): each of the eight
 * recipes is checked against its own Stage 05 line - exact share
 * midpoints, cut patterns and beat ranges, the brief's hit-density range,
 * forbidden hits, labels, looks, sound mappings and order flags - and the
 * built timeline sounds like the recipe (shutters in Hype's burst hook, on
 * every Fashion cut).
 */
import { describe, expect, it } from "vitest";
import { isSfxFile } from "../src/audio/synth";
import { config } from "../src/config";
import { buildProject, recipeSetup, type BuildInputs, type BuildMediaInput } from "../src/engine/build";
import { autoPick, getRecipe, listRecipes, recipeHints } from "../src/engine/recipes";
import { getStyle } from "../src/engine/styles";
import { projectLook } from "../src/presets/looks";
import { resolveLook } from "../src/presets/registry";
import type { BeatMap } from "../src/engine/types";

// ---------------------------------------------------------------------------
// Fixtures (the same shapes plan.test/build.test use)
// ---------------------------------------------------------------------------

const video = (id: string, duration = 30): BuildMediaInput => ({
  id,
  kind: "video",
  duration,
  width: 1080,
  height: 1920,
});

const photo = (id: string): BuildMediaInput => ({
  id,
  kind: "photo",
  duration: 0,
  width: 1080,
  height: 1920,
});

const beatMapOf = (bpm: number, beats = 80): BeatMap => {
  const beatSec = 60 / bpm;
  const list: number[] = [];
  for (let i = 0; i < beats; i += 1) list.push(i * beatSec);
  return { mediaId: "track-1", bpm, beats: list, onsets: [...list], drops: [], energyCurve: [] };
};

/** 14 videos of mixed lengths - the footage both recipes cut from. */
const mix: BuildMediaInput[] = [
  video("v1", 40),
  video("v2", 12),
  video("v3", 8),
  video("v4", 25),
  video("v5", 3),
  video("v6", 2),
  video("v7", 33),
  video("v8", 18),
  video("v9", 1.5),
  video("v10", 27),
  video("v11", 60),
  video("v12", 9),
  video("v13", 21),
  video("v14", 16),
];

const baseInputs = (patch: Partial<BuildInputs> = {}): BuildInputs => ({
  media: mix,
  length: { targetLength: 30, fitMode: "reuse" },
  seed: 21,
  ...patch,
});

const HIT_TYPES = ["flash", "snap-zoom", "zoom-punch", "shake", "glitch", "freeze"];
const ROLES = ["hook", "build", "peak", "breathe", "body", "outro"];
const PATTERNS = ["steady", "accelerating", "burst", "hold-then-hit", "drop-cut"];

// ---------------------------------------------------------------------------
// A. The catalog is valid pure data
// ---------------------------------------------------------------------------

describe("the v1 recipe catalog (Stage 05)", () => {
  it("ships eight recipes in the brief's display order, ids unique", () => {
    expect(listRecipes().map((row) => row.id)).toEqual([
      "hype",
      "promo",
      "event-highlight",
      "party",
      "fashion",
      "showcase",
      "cinematic",
      "slideshow",
    ]);
    for (const recipe of listRecipes()) {
      expect(getRecipe(recipe.id)).toEqual(recipe);
      // chips carry at most two words (ER-1's labels stay chip-sized)
      expect(recipe.label.split(" ").length).toBeLessThanOrEqual(2);
      expect(recipe.description.length).toBeGreaterThan(0);
    }
    expect(getRecipe("does-not-exist")).toBeNull();
  });

  it("every recipe's rule ranges are inside the engine's vocabularies", () => {
    const ceiling = 1 - config.planner.hits.minNoHitShare;
    for (const recipe of listRecipes()) {
      // share midpoints tile the timeline (the planner takes midpoints)
      const mid = recipe.sections.reduce((sum, sec) => sum + (sec.share[0] + sec.share[1]) / 2, 0);
      expect(mid).toBeCloseTo(1, 2);
      expect(recipe.sections.length).toBeGreaterThanOrEqual(3);
      for (const sec of recipe.sections) {
        expect(ROLES).toContain(sec.role);
        expect(PATTERNS).toContain(sec.cutPattern);
        expect(sec.label.length).toBeGreaterThan(0);
        expect(sec.share[0]).toBeGreaterThan(0);
        expect(sec.share[0]).toBeLessThanOrEqual(sec.share[1]);
        expect(sec.beatsPerCut[0]).toBeGreaterThan(0);
        expect(sec.beatsPerCut[0]).toBeLessThanOrEqual(sec.beatsPerCut[1]);
        expect(sec.hitDensity).toBeGreaterThan(0);
        expect(sec.hitDensity).toBeLessThanOrEqual(ceiling + 1e-9);
      }
      // hits: engine types only, and every sound is one the synth ships
      expect(recipe.hits.length).toBeGreaterThan(0);
      for (const rule of recipe.hits) {
        expect(HIT_TYPES).toContain(rule.type);
        expect(rule.weight).toBeGreaterThan(0);
        expect(rule.sfxIds.length).toBeGreaterThan(0);
        for (const file of rule.sfxIds) expect(isSfxFile(file)).toBe(true);
      }
      // defaults stay in range and every recipe is ER-3 flavoured
      expect(recipe.defaultEnergy).toBeGreaterThanOrEqual(0);
      expect(recipe.defaultEnergy).toBeLessThanOrEqual(100);
      expect(recipe.fallbackBpm).toBeGreaterThanOrEqual(60);
      expect(recipe.fallbackBpm).toBeLessThanOrEqual(200);
      expect(recipe.sound.crowdLevel).toBeGreaterThanOrEqual(0);
      expect(recipe.sound.crowdLevel).toBeLessThanOrEqual(1);
      expect(recipe.flavors.length).toBeGreaterThanOrEqual(1);
      expect(recipe.look.length).toBeGreaterThan(0);
      for (const ref of recipe.look) expect(resolveLook(ref.id)).not.toBeNull();
      for (const flavor of recipe.flavors) expect(getStyle(flavor.baseStyleId ?? "energetic")).toBeTruthy();
    }
  });

  it("Auto's hint thresholds are pinned DEFAULT values", () => {
    expect(config.recipes.picker).toEqual({
      photoShare: 0.8,
      oneClipSec: 30,
      fastBpm: 120,
      calmBpm: 90,
      shortClipSec: 3,
      shortShare: 0.5,
    });
  });
});

// ---------------------------------------------------------------------------
// B. Every recipe drives a full arc and build
// ---------------------------------------------------------------------------

describe("every recipe drives a full build (recipe range)", () => {
  it("produces sections, hits, sfx and its own defaults", () => {
    for (const recipe of listRecipes()) {
      const project = buildProject(baseInputs({ recipe }));
      expect(project.resolved).toEqual({ recipeId: recipe.id, reason: "explicit" });
      expect(project.recipeId).toBe("auto"); // no setting given: P4 default
      expect(project.flavorId).toBe(recipe.flavors[0]?.id);
      expect(project.style).toBe(getStyle(recipe.flavors[0]?.baseStyleId ?? "energetic").id);
      expect(project.keepOrder).toBe(recipe.keepOrderDefault);
      expect(project.energy).toBe(recipe.defaultEnergy);

      // sections partition [0, target): ordered, contiguous, non-empty
      expect(project.sections.length).toBeGreaterThanOrEqual(3);
      let cursor = 0;
      for (const section of project.sections) {
        expect(section.start).toBeGreaterThanOrEqual(cursor - 1e-6);
        expect(section.end).toBeGreaterThan(section.start);
        cursor = section.end;
      }
      expect(cursor).toBeCloseTo(30, 1);

      expect(project.slots.length).toBeGreaterThan(0);
      expect(project.hits.length).toBeGreaterThan(0);
      expect(project.sfx.length).toBeGreaterThan(0);
      for (const event of project.sfx) expect(isSfxFile(event.sfxId)).toBe(true);
      // the recipe's grade is what the shared stage renders
      expect(projectLook(project)?.id).toBe(recipe.look[0]?.id);
    }
  });
});

// ---------------------------------------------------------------------------
// C. The done-when: the same inputs, Hype vs Party
// ---------------------------------------------------------------------------

describe("the same footage and music: Hype vs Party (done-when)", () => {
  const build = (recipeId: string): ReturnType<typeof buildProject> =>
    buildProject(baseInputs({ recipeId, beatMap: beatMapOf(110) }));
  const hype = build("hype");
  const party = build("party");

  it("resolves each chip with its own order policy and energy", () => {
    expect(hype.resolved).toEqual({ recipeId: "hype", reason: "explicit" });
    expect(party.resolved).toEqual({ recipeId: "party", reason: "explicit" });
    expect(hype.recipeId).toBe("hype");
    expect(party.recipeId).toBe("party");
    expect(hype.keepOrder).toBe(false); // Stage 05.1: best windows, random
    expect(party.keepOrder).toBe(true); // Stage 05.4: capture order
    expect(hype.energy).toBe(80);
    expect(party.energy).toBe(60);
    // both flavours ride the energetic style, so only the recipe differs
    expect(hype.style).toBe(party.style);
  });

  it("plans a different arc: Hype's peak starts near 30%, Party's near 75%", () => {
    const peakStart = (project: ReturnType<typeof buildProject>): number =>
      project.sections.find((section) => section.role === "peak")?.start ?? -1;
    // Hype's hook+build share: 0.05 + 0.25 of the timeline
    expect(peakStart(hype)).toBeLessThan(12);
    // Party's arrival+celebration: 0.20 + 0.55 of the timeline
    expect(peakStart(party)).toBeGreaterThan(18);
    expect(hype.sections.some((section) => section.role === "build")).toBe(true);
    expect(party.sections.some((section) => section.role === "body")).toBe(true);
    expect(party.sections.some((section) => section.role === "build")).toBe(false);
  });

  it("cuts at different rates: Party holds twice as long per slot", () => {
    const meanDuration = (project: ReturnType<typeof buildProject>): number =>
      project.slots.reduce((sum, slot) => sum + slot.duration, 0) / project.slots.length;
    expect(party.slots.length).toBeLessThan(hype.slots.length);
    expect(meanDuration(party)).toBeGreaterThan(meanDuration(hype));
  });

  it("hits at very different densities (60-80% vs 20-35% sections)", () => {
    const perSlot = (project: ReturnType<typeof buildProject>): number =>
      project.hits.length / project.slots.length;
    expect(hype.hits.length).toBeGreaterThan(party.hits.length);
    expect(perSlot(hype)).toBeGreaterThan(perSlot(party));
  });

  it("renders a different grade: punchy (saturated) vs warm", () => {
    const hypeRef = projectLook(hype);
    const partyRef = projectLook(party);
    expect(hypeRef?.id).toBe("punchy");
    expect(partyRef?.id).toBe("warm");
    const hypeGrade = resolveLook(hypeRef!.id)!(0, hypeRef?.params ?? {});
    const partyGrade = resolveLook(partyRef!.id)!(0, partyRef?.params ?? {});
    expect(hypeGrade).not.toEqual(partyGrade);
    expect(hypeGrade.saturate).toBeGreaterThan(partyGrade.saturate);
    expect(partyGrade.warmth).toBeGreaterThan(hypeGrade.warmth);
  });
});

// ---------------------------------------------------------------------------
// D. The Auto picker (ER-2)
// ---------------------------------------------------------------------------

describe("Auto picks a recipe from hints (ER-2, DEFAULT rules)", () => {
  it("derives the hints from footage and music", () => {
    const media = [photo("p1"), photo("p2"), video("v1", 40), video("v2", 1.5), video("v3", 2), video("v4", 25)];
    expect(recipeHints(media, beatMapOf(90))).toEqual({
      total: 6,
      photos: 2,
      videos: 4,
      shortVideos: 2,
      photoShare: 2 / 6,
      shortShare: 0.5,
      longestSec: 40,
      bpm: 90,
    });
    expect(recipeHints([], null).total).toBe(0);
    expect(recipeHints([], null).bpm).toBeNull();
  });

  it("photos only -> Slideshow ('mostly photos')", () => {
    const photos = Array.from({ length: 10 }, (_, i) => photo(`p${i}`));
    const pick = autoPick(photos, beatMapOf(128));
    expect(pick?.recipe.id).toBe("slideshow");
    expect(pick?.reason).toBe("mostly photos");
  });

  it("one long clip -> Event Highlight ('one long clip')", () => {
    const pick = autoPick([video("only", 95)], beatMapOf(120));
    expect(pick?.recipe.id).toBe("event-highlight");
    expect(pick?.reason).toBe("one long clip");
  });

  it("fast music with many short clips -> Hype ('fast music')", () => {
    const shorts = Array.from({ length: 8 }, (_, i) => video(`s${i}`, 1 + (i % 2)));
    const pick = autoPick(shorts, beatMapOf(128));
    expect(pick?.recipe.id).toBe("hype");
    expect(pick?.reason).toBe("fast music");
    // just under the BPM threshold falls through to Party (default)
    expect(autoPick(shorts, beatMapOf(119))?.recipe.id).toBe("party");
  });

  it("calm music -> Cinematic ('calm music')", () => {
    const pick = autoPick([video("a", 20), video("b", 15)], beatMapOf(75));
    expect(pick?.recipe.id).toBe("cinematic");
    expect(pick?.reason).toBe("calm music");
  });

  it("anything else -> Party ('default'); no footage -> nothing", () => {
    const mixed = [...Array.from({ length: 5 }, (_, i) => photo(`p${i}`)), video("v1", 20), video("v2", 12), video("v3", 9)];
    const pick = autoPick(mixed, null);
    expect(pick?.recipe.id).toBe("party");
    expect(pick?.reason).toBe("default");
    expect(autoPick([], null)).toBeNull();
  });

  it("is deterministic: the same inputs always pick the same recipe", () => {
    const a = autoPick(mix, beatMapOf(110));
    const b = autoPick(mix, beatMapOf(110));
    expect(a?.recipe.id).toBe(b?.recipe.id);
    expect(a?.reason).toBe(b?.reason);
  });

  it("records what ran on the project (P4: resolution stored at build)", () => {
    const photos = Array.from({ length: 10 }, (_, i) => photo(`p${i}`));
    const project = buildProject(
      baseInputs({ media: photos, recipeId: "auto" }),
    );
    expect(project.recipeId).toBe("auto"); // the user's setting rides along
    expect(project.resolved).toEqual({ recipeId: "slideshow", reason: "mostly photos" });
    // no footage: the picker resolves nothing (Flow J stays recipe-less)
    const empty = buildProject(baseInputs({ media: [], recipeId: "auto" }));
    expect(empty.resolved).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// E. The build's Video Type wiring (recipeSetup, shared with the grid step)
// ---------------------------------------------------------------------------

describe("recipeSetup: what the Video Type setting resolves to", () => {
  it("an absent setting keeps Phase 1: no recipe, no flavor, default style", () => {
    const setup = recipeSetup(baseInputs());
    expect(setup.recipe).toBeNull();
    expect(setup.flavor).toBeNull();
    expect(setup.styleId).toBeNull();
  });

  it("an explicit id resolves as 'explicit' with its first flavour's style", () => {
    const setup = recipeSetup(baseInputs({ recipeId: "cinematic" }));
    expect(setup.recipe?.id).toBe("cinematic");
    expect(setup.reason).toBe("explicit");
    expect(setup.flavor?.id).toBe("film"); // Stage 05.7 first flavour
    expect(setup.styleId).toBe("cinematic");
  });

  it("an unknown id falls back to the no-recipe behavior", () => {
    const setup = recipeSetup(baseInputs({ recipeId: "ghost-recipe" }));
    expect(setup.recipe).toBeNull();
    expect(setup.flavor).toBeNull();
  });

  it("'auto' runs the picker; an explicit recipe object beats the setting", () => {
    const auto = recipeSetup(baseInputs({ media: [photo("p1"), photo("p2")], recipeId: "auto" }));
    expect(auto.recipe?.id).toBe("slideshow");
    expect(auto.reason).toBe("mostly photos");

    const explicit = recipeSetup(
      baseInputs({ recipeId: "party", recipe: getRecipe("hype"), recipeReason: "auto: fast music" }),
    );
    expect(explicit.recipe?.id).toBe("hype");
    expect(explicit.reason).toBe("auto: fast music");
  });

  it("an unknown flavour id falls back to the recipe's first flavour", () => {
    const setup = recipeSetup(baseInputs({ recipeId: "party", flavorId: "no-such-flavour" }));
    expect(setup.flavor?.id).toBe("classic");
    expect(setup.styleId).toBe("energetic");
  });
});

// ---------------------------------------------------------------------------
// F. The look renderer (presets/looks.ts over config.looks)
// ---------------------------------------------------------------------------

describe("the look renderer (Stage 05 look + config.looks)", () => {
  const IDS = ["punchy", "warm", "clean", "natural", "filmic"];

  it("registers five looks with bounded, finite values", () => {
    for (const id of IDS) {
      const fn = resolveLook(id);
      expect(fn).not.toBeNull();
      const grade = fn!(0, {});
      expect(Number.isFinite(grade.saturate)).toBe(true);
      expect(grade.saturate).toBeGreaterThanOrEqual(0.5);
      expect(grade.saturate).toBeLessThanOrEqual(2);
      expect(grade.contrast).toBeGreaterThanOrEqual(0.8);
      expect(grade.contrast).toBeLessThanOrEqual(1.5);
      expect(Math.abs(grade.warmth)).toBeLessThanOrEqual(0.3);
      expect(grade.desaturate).toBeGreaterThanOrEqual(0);
      expect(grade.desaturate).toBeLessThanOrEqual(1);
    }
    expect(resolveLook("not-a-look")).toBeNull();
  });

  it("is a pure function of time (steady grade) with params overriding config", () => {
    const fn = resolveLook("punchy")!;
    expect(fn(0, {})).toEqual(fn(12.75, {}));
    expect(fn(0, {})).toEqual(config.looks.punchy);
    expect(fn(0, { saturate: 1.9 })).toEqual({ ...config.looks.punchy, saturate: 1.9 });
  });

  it("picks the recipe's grade first, then the style's own look", () => {
    const withRecipe = buildProject(baseInputs({ recipeId: "party" }));
    expect(projectLook(withRecipe)?.id).toBe("warm");

    const noRecipe = buildProject(baseInputs()); // Phase 1 behavior
    expect(projectLook(noRecipe)?.id).toBe(getStyle("energetic").look[0]?.id);

    const cinematic = buildProject(baseInputs({ styleId: "cinematic" }));
    expect(projectLook(cinematic)?.id).toBe("filmic");

    // every style look is registered too (the audit's empty-list gap)
    for (const id of ["energetic", "cinematic"]) {
      for (const ref of getStyle(id).look) expect(resolveLook(ref.id)).not.toBeNull();
    }
  });
});

// ---------------------------------------------------------------------------
// G. P2-M6 (M18): each recipe passes its section and density checks
// ---------------------------------------------------------------------------

describe("each recipe passes its section and density checks (P2-M6, M18)", () => {
  const recipe = (id: string) => getRecipe(id)!;
  const mids = (id: string): number[] =>
    recipe(id).sections.map((sec) => (sec.share[0] + sec.share[1]) / 2);
  const densities = (id: string): number[] => recipe(id).sections.map((sec) => sec.hitDensity);
  const labels = (id: string): string[] => recipe(id).sections.map((sec) => sec.label);
  const mean = (list: number[]): number => list.reduce((a, b) => a + b, 0) / list.length;
  const expectMids = (id: string, expected: number[]): void => {
    const actual = mids(id);
    expect(actual).toHaveLength(expected.length);
    expected.forEach((value, i) => expect(actual[i]).toBeCloseTo(value, 5));
  };

  it("Hype: 5/25/50/10/10, high density (60-80%), burst hook and a 128 grid", () => {
    const hype = recipe("hype");
    expect(labels("hype")).toEqual(["Hook", "Build", "Peak", "Breathe", "Outro"]);
    expectMids("hype", [0.05, 0.25, 0.5, 0.1, 0.1]);
    const dens = densities("hype");
    expect(Math.min(...dens)).toBeGreaterThanOrEqual(0.5);
    expect(Math.max(...dens)).toBeLessThanOrEqual(0.8); // contrast ceiling too
    expect(mean(dens)).toBeGreaterThanOrEqual(0.6); // "high density, 60-80%"
    expect(mean(dens)).toBeLessThanOrEqual(0.8);
    const hook = hype.sections[0]!;
    expect(hook.cutPattern).toBe("burst"); // burst of flash cuts (ER-10)
    expect(hype.sections[1]!.cutPattern).toBe("accelerating"); // 4 then 2 then 1
    expect(config.planner.cuts.acceleratingBeats).toEqual([4, 2, 1]);
    expect(hype.sections[2]!.beatsPerCut).toEqual([1, 1]); // cuts every beat
    expect(hype.fallbackBpm).toBe(128); // "use a 128 BPM tempo grid"
    expect(hype.musicRequired).toBe(true); // only Hype requires music
    expect(hype.keepOrderDefault).toBe(false); // best windows, not capture
    expect(hype.defaultEnergy).toBe(80); // the highest of the catalog
    expect(hype.sound.sectionSfx).toEqual({ hook: "shutter.wav", build: "riser.wav" });
    expect(hype.look[0]?.id).toBe("punchy");
  });

  it("Promo: 10/55/20/15, hits 25-40%, 2-4 beat body, no glitch or shake", () => {
    const promo = recipe("promo");
    expect(labels("promo")).toEqual(["Hook", "Body", "Proof", "Call to action"]);
    expectMids("promo", [0.1, 0.55, 0.2, 0.15]);
    const dens = densities("promo");
    for (const value of dens) {
      expect(value).toBeGreaterThanOrEqual(0.25); // "moderate, 25 to 40 percent"
      expect(value).toBeLessThanOrEqual(0.4);
    }
    const body = promo.sections.find((sec) => sec.role === "body")!;
    expect(body.beatsPerCut).toEqual([2, 4]); // "cut every 2 to 4 beats"
    expect(body.cutPattern).toBe("steady");
    expect(promo.sections[2]!.cutPattern).toBe("accelerating"); // proof montage
    for (const rule of promo.hits) expect(["glitch", "shake"]).not.toContain(rule.type); // avoid
    expect(promo.sound.sfx).toEqual({ cut: "click.wav", fade: "whoosh.wav" });
    expect(promo.text).toEqual({ kinetic: true, endCard: true }); // headline + CTA
    expect(promo.look[0]?.id).toBe("clean");
  });

  it("Event Highlight: 10/75/15, hits 15-30%, capture order, audible crowd", () => {
    const event = recipe("event-highlight");
    expect(labels("event-highlight")).toEqual(["Hook", "Body", "Closing"]);
    expectMids("event-highlight", [0.1, 0.75, 0.15]);
    const dens = densities("event-highlight");
    for (const value of dens) {
      expect(value).toBeGreaterThanOrEqual(0.15); // "light to moderate, 15 to 30"
      expect(value).toBeLessThanOrEqual(0.3);
    }
    const body = event.sections.find((sec) => sec.role === "body")!;
    expect(body.cutPattern).toBe("steady");
    expect(body.beatsPerCut).toEqual([2, 3]); // medium-fast cuts
    expect(event.keepOrderDefault).toBe(true); // "capture order"
    expect(event.look[0]?.id).toBe("natural"); // "warm and natural"
    expect(event.sound.crowdLevel).toBeGreaterThanOrEqual(0.5); // cheers stay in
    expect(event.sound.sfx).toBeUndefined(); // brief overrides nothing here
    expect(event.text.endCard).toBe(true); // date and title
  });

  it("Party: 20/55/15/10, hits 20-35%, 2-beat cuts, no heavy hits, light pops", () => {
    const party = recipe("party");
    expect(labels("party")).toEqual(["Arrival", "Celebration", "Finale", "Warm outro"]);
    expectMids("party", [0.2, 0.55, 0.15, 0.1]);
    const dens = densities("party");
    for (const value of dens) {
      expect(value).toBeGreaterThanOrEqual(0.2); // "light to moderate, 20 to 35"
      expect(value).toBeLessThanOrEqual(0.35);
    }
    const body = party.sections.find((sec) => sec.role === "body")!;
    expect(body.beatsPerCut).toEqual([2, 2]); // "cuts every 2 beats"
    for (const rule of party.hits) {
      expect(["glitch", "shake"]).not.toContain(rule.type); // no harsh, no heavy
      expect(rule.heavy).toBe(false);
    }
    expect(party.keepOrderDefault).toBe(true);
    expect(party.look[0]?.id).toBe("warm");
    expect(party.sound.crowdLevel).toBeGreaterThanOrEqual(0.7); // crowd audible
    expect(party.sound.sfx).toEqual({ cut: "pop.wav", fade: "whoosh.wav", whip: "whoosh.wav" });
    // the flavors are complete (P2-M6): each base style reads differently
    expect(recipeSetup(baseInputs({ recipeId: "party", flavorId: "classic" })).styleId).toBe("energetic");
    expect(recipeSetup(baseInputs({ recipeId: "party", flavorId: "sweet" })).styleId).toBe("cinematic");
  });

  it("Fashion: 10/70/20, selective hits led by freeze, shutter on each cut", () => {
    const fashion = recipe("fashion");
    expect(labels("fashion")).toEqual(["Hook", "Looks", "Outro"]);
    expectMids("fashion", [0.1, 0.7, 0.2]);
    const dens = densities("fashion");
    for (const value of dens) expect(value).toBeLessThanOrEqual(0.3); // selective
    const body = fashion.sections.find((sec) => sec.role === "body")!;
    expect(body.beatsPerCut).toEqual([2, 4]); // beats with slow motion
    const weights = Object.fromEntries(fashion.hits.map((rule) => [rule.type, rule.weight]));
    expect(weights.freeze).toBeGreaterThan(weights.flash ?? 0); // freeze carries it
    const flash = fashion.hits.find((rule) => rule.type === "flash")!;
    expect(flash.sfxIds).toContain("shutter.wav");
    expect(fashion.sound.sfx).toEqual({ cut: "shutter.wav" }); // shutter on each cut
    expect(fashion.look[0]?.id).toBe("filmic"); // contrast, desat, grain
    expect(fashion.text).toEqual({ kinetic: false, endCard: false }); // minimal
  });

  it("Showcase: 15/60/15/10, hits 10% or less, 3-6 s holds, light whooshes", () => {
    const showcase = recipe("showcase");
    expect(labels("showcase")).toEqual(["Intro", "Tour", "Details", "End card"]);
    expectMids("showcase", [0.15, 0.6, 0.15, 0.1]);
    for (const value of densities("showcase")) {
      expect(value).toBeLessThanOrEqual(0.1); // "10 percent or less"
    }
    const tour = showcase.sections.find((sec) => sec.role === "body")!;
    expect(tour.cutPattern).toBe("hold-then-hit"); // long holds
    // the holds land in the brief's 3-6 s at the recipe's own tempo
    const holdSec = tour.beatsPerCut.map((beats) => (beats * 60) / showcase.fallbackBpm);
    expect(Math.min(...holdSec)).toBeGreaterThanOrEqual(3);
    expect(Math.max(...holdSec)).toBeLessThanOrEqual(6);
    for (const rule of showcase.hits) expect(rule.type).not.toBe("flash"); // no flashes
    expect(showcase.keepOrderDefault).toBe(true); // "Tour: in order"
    expect(showcase.sound.sfx).toEqual({ cut: "whoosh.wav", fade: "whoosh.wav" });
    expect(showcase.text.endCard).toBe(true); // price, location, contact
  });

  it("Cinematic: 15/35/30/20, low-moderate hits, 4-8 beat peak, style sounds", () => {
    const cinematic = recipe("cinematic");
    expect(labels("cinematic")).toEqual(["Opening", "Build", "Peak", "Resolve"]);
    expectMids("cinematic", [0.15, 0.35, 0.3, 0.2]);
    const dens = densities("cinematic");
    for (const value of dens) expect(value).toBeLessThanOrEqual(0.35); // low-mod
    expect(mean(dens)).toBeLessThanOrEqual(0.3);
    const peak = cinematic.sections.find((sec) => sec.role === "peak")!;
    expect(peak.beatsPerCut).toEqual([4, 8]); // "cuts every 4 to 8 beats"
    expect(cinematic.fallbackBpm).toBe(70); // the style's own grid
    // "risers and soft impacts" is the Cinematic style's map verbatim, so
    // the recipe deliberately overrides nothing
    expect(cinematic.sound.sfx).toBeUndefined();
    expect(cinematic.sound.sectionSfx).toBeUndefined();
    expect(getStyle("cinematic").allowed.sfx).toEqual({ cut: "impact.wav", fade: "riser.wav" });
    expect(cinematic.look[0]?.id).toBe("filmic"); // warm grade + grain/vignette style
    expect(cinematic.text.endCard).toBe(true); // title card
  });

  it("Slideshow: low hits, photos hold 3-4 s, memories in order, warm and gentle", () => {
    const slideshow = recipe("slideshow");
    expect(labels("slideshow")).toEqual(["Intro", "Memories", "Outro"]);
    for (const value of densities("slideshow")) expect(value).toBeLessThanOrEqual(0.15); // hits low
    // "Photos hold 3 to 4 seconds"
    expect(config.holds.photo.default).toBeGreaterThanOrEqual(3);
    expect(config.holds.photo.default).toBeLessThanOrEqual(4);
    expect(slideshow.keepOrderDefault).toBe(true); // memories read in order
    expect(slideshow.look[0]?.id).toBe("warm");
    expect(slideshow.sound.sfx).toEqual({ cut: "whoosh.wav", fade: "swell.wav" });
    // "a more energetic flavor uses punch moves"
    expect(slideshow.flavors.map((flavor) => flavor.baseStyleId)).toEqual([
      "cinematic",
      "energetic",
    ]);
  });

  it("every sound mapping - accents, recipe maps, section maps - is one of the nine synth sounds", () => {
    for (const entry of listRecipes()) {
      for (const rule of entry.hits) for (const file of rule.sfxIds) expect(isSfxFile(file)).toBe(true);
      for (const file of Object.values(entry.sound.sfx ?? {})) expect(isSfxFile(file)).toBe(true);
      for (const file of Object.values(entry.sound.sectionSfx ?? {})) expect(isSfxFile(file)).toBe(true);
    }
  });

  it("brief order flags, music requirement, crowd levels and Energy defaults", () => {
    // capture order where the brief says so; Hype randomizes
    for (const id of ["event-highlight", "party", "showcase", "slideshow"]) {
      expect(recipe(id).keepOrderDefault).toBe(true);
    }
    expect(recipe("hype").keepOrderDefault).toBe(false);
    // music is required for Hype alone ("With none, use a 128 BPM grid")
    expect(listRecipes().filter((entry) => entry.musicRequired).map((entry) => entry.id)).toEqual(["hype"]);
    // crowd: the party is loudest, the event's cheers audible, rooms quiet
    expect(recipe("party").sound.crowdLevel).toBeGreaterThan(recipe("event-highlight").sound.crowdLevel);
    expect(recipe("event-highlight").sound.crowdLevel).toBeGreaterThanOrEqual(0.5);
    for (const id of ["promo", "fashion", "showcase", "slideshow"]) {
      expect(recipe(id).sound.crowdLevel).toBeLessThanOrEqual(0.2);
    }
    // Energy defaults: Hype tops the catalog, Showcase bottoms it (ER-14)
    const energies = listRecipes().map((entry) => entry.defaultEnergy);
    expect(Math.max(...energies)).toBe(80);
    expect(Math.min(...energies)).toBe(30);
    for (const value of energies) {
      expect(value).toBeGreaterThanOrEqual(30);
      expect(value).toBeLessThanOrEqual(80);
    }
  });

  it("the built timeline sounds like the recipe (shutters, risers, pops)", () => {
    // Fashion: every cut transition carries the camera shutter (Stage 05.5)
    const fashion = buildProject(baseInputs({ recipeId: "fashion" }));
    const cuts = fashion.slots.filter((slot) => slot.transitionOut?.id === "cut");
    expect(cuts.length).toBeGreaterThan(0);
    for (const slot of cuts) expect(slot.sfx).toBe("shutter.wav");
    expect(fashion.sfx.some((event) => event.sfxId === "shutter.wav")).toBe(true);

    // Hype: each hook (burst) transition is the same shutter (ER-10) and the
    // build carries the riser (Stage 05.1)
    const hype = buildProject(baseInputs({ recipeId: "hype" }));
    const hook = hype.slots.filter((slot) => slot.sectionRole === "hook" && slot.transitionOut);
    expect(hook.length).toBeGreaterThan(1); // a burst is several cuts
    for (const slot of hook) expect(slot.sfx).toBe("shutter.wav");
    const build = hype.slots.filter((slot) => slot.sectionRole === "build" && slot.transitionOut);
    expect(build.length).toBeGreaterThan(0);
    for (const slot of build) expect(slot.sfx).toBe("riser.wav");

    // Party: light pops on cuts, never the style's hard hit
    const party = buildProject(baseInputs({ recipeId: "party" }));
    for (const slot of party.slots) {
      if (slot.transitionOut?.id === "cut") expect(slot.sfx).toBe("pop.wav");
      if (slot.transitionOut?.id === "whip") expect(slot.sfx).toBe("whoosh.wav");
    }
  });
});

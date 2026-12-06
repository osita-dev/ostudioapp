/**
 * Engine v1 (M7, Stage 15). The spine is Stage 13's done-when line: "same
 * inputs and seed always give the same Project, verified by tests". The rest
 * pins the Stage 07 building rules the builder claims: beat-grid cuts, the
 * music phase, capture-order placement, score selection, the fill modes, the
 * seeded style picks and their constraints (no repeated transition, heavy
 * cap), fill flags and the music field.
 */
import { describe, expect, it } from "vitest";
import { config } from "../src/config";
import { planArc } from "../src/engine/arc";
import {
  buildProject,
  findBestParts,
  makeGrid,
  resolveTargetLength,
  type BuildInputs,
  type BuildMediaInput,
} from "../src/engine/build";
import { buildCutList, type CutPoint } from "../src/engine/cutList";
import { autoSeconds } from "../src/engine/fitting";
import { getRecipe } from "../src/engine/recipes";
import { getStyle } from "../src/engine/styles";
import type { BeatMap, MediaAnalysis, OnsetEvent, StylePreset } from "../src/engine/types";

const photo = (id: string, width = 1080, height = 1920): BuildMediaInput => ({
  id,
  kind: "photo",
  duration: 0,
  width,
  height,
});

const video = (id: string, duration = 20, width = 1080, height = 1920): BuildMediaInput => ({
  id,
  kind: "video",
  duration,
  width,
  height,
});

const analysis = (id: string, windows: Array<[number, number, number]>): MediaAnalysis => ({
  mediaId: id,
  samples: [],
  windows: windows.map(([start, end, score]) => ({ start, end, score })),
  speechRanges: [],
});

const analysesOf = (...list: MediaAnalysis[]) => new Map(list.map((a) => [a.mediaId, a]));

const beatMapOf = (bpm: number, firstBeat: number, beats: number, drops: number[] = []): BeatMap => {
  const beatSec = 60 / bpm;
  const list: number[] = [];
  for (let i = 0; i < beats; i += 1) list.push(firstBeat + i * beatSec);
  return { mediaId: "track-1", bpm, beats: list, onsets: [...list], drops, energyCurve: [] };
};

const baseInputs = (media: BuildMediaInput[], over: Partial<BuildInputs> = {}): BuildInputs => ({
  media,
  length: { targetLength: "auto", fitMode: config.length.defaultFitMode },
  seed: 1,
  now: 1_700_000_000_000,
  projectId: "project-fixture",
  ...over,
});

const sumDurations = (project: { slots: { duration: number }[] }) =>
  project.slots.reduce((sum, slot) => sum + slot.duration, 0);

describe("determinism (Stage 13 M7 done-when)", () => {
  it("same inputs and seed give the same Project (music, analyses, drops)", () => {
    const media = [
      photo("p1"),
      video("v1", 30, 1920, 1080),
      photo("p2"),
      video("v2", 25, 1920, 1080),
      photo("p3"),
      photo("p4"),
    ];
    const inputs = baseInputs(media, {
      analyses: analysesOf(analysis("v1", [[2, 14, 0.9]]), analysis("v2", [[0, 9, 0.7]])),
      beatMap: beatMapOf(96, 0.3, 100, [4.3, 10.55]),
      length: { targetLength: 30, fitMode: "best" },
    });
    const a = buildProject(inputs);
    const b = buildProject(inputs);
    expect(a).toEqual(b);
    expect(a.slots.length).toBeGreaterThan(0);
  });

  it("same inputs and seed give the same Project without music", () => {
    const media = Array.from({ length: 8 }, (_, i) => (i % 2 ? video(`v${i}`) : photo(`p${i}`)));
    const inputs = baseInputs(media);
    expect(buildProject(inputs)).toEqual(buildProject(inputs));
  });

  it("a different seed gives a different Project", () => {
    const media = Array.from({ length: 10 }, (_, i) => photo(`p${i}`));
    const results = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) =>
      JSON.stringify(buildProject(baseInputs(media, { seed }))),
    );
    expect(new Set(results).size).toBeGreaterThan(1);
  });

  it("build(inputs) equals build(inputs, parts) for parts from the step functions", () => {
    const media = [photo("p1"), video("v1", 30), photo("p2"), video("v2", 30)];
    const inputs = baseInputs(media, {
      analyses: analysesOf(analysis("v1", [[1, 11, 0.8]]), analysis("v2", [[3, 13, 0.6]])),
      beatMap: beatMapOf(90, 0.4, 60),
      length: { targetLength: 24, fitMode: "best" },
    });
    const style = getStyle("energetic");
    const parts = {
      windows: findBestParts(media, inputs.analyses),
      grid: makeGrid(style, 24, inputs.beatMap ?? null),
    };
    expect(buildProject(inputs, parts)).toEqual(buildProject(inputs));
  });
});

describe("the beat grid (Stage 07)", () => {
  it("without music uses the style's default 120 BPM grid", () => {
    const grid = makeGrid(getStyle("energetic"), 3);
    expect(grid.bpm).toBe(config.defaultBpm.energetic);
    expect(grid.beatSec).toBeCloseTo(0.5, 6);
    expect(grid.origin).toBe(0);
    expect(grid.beats[0]).toBe(0);
    expect(grid.beats.length).toBe(7); // 0, 0.5 … 3.0
    expect(grid.beats[6]).toBe(3);
    expect(grid.drops).toEqual([]);
  });

  it("with music takes the BPM and phase from the track", () => {
    const beatMap = beatMapOf(90, 0.4, 50);
    const grid = makeGrid(getStyle("energetic"), 30, beatMap);
    expect(grid.bpm).toBe(90);
    expect(grid.origin).toBeGreaterThan(-grid.beatSec);
    expect(grid.origin).toBeLessThanOrEqual(0);
    const phase = (0.4 - grid.origin) / grid.beatSec; // grid passes through beat 1
    expect(phase - Math.round(phase)).toBeCloseTo(0, 6);
    expect((grid.beats[1] as number) - (grid.beats[0] as number)).toBeCloseTo(grid.beatSec, 6);
  });

  it("every cut after the first lands on the default grid", () => {
    const media = [
      photo("p1"),
      video("v1"),
      photo("p2"),
      video("v2"),
      photo("p3"),
      video("v3"),
      photo("p4"),
    ];
    const project = buildProject(baseInputs(media));
    const beatSec = 60 / config.defaultBpm.energetic;
    expect(project.slots[0]?.start).toBe(0);
    for (const slot of project.slots.slice(1)) {
      const n = slot.start / beatSec;
      expect(n - Math.round(n)).toBeCloseTo(0, 6);
    }
    // contiguous timeline: each slot starts where the previous one ended
    for (let i = 1; i < project.slots.length; i += 1) {
      const prev = project.slots[i - 1]!;
      const slot = project.slots[i]!;
      expect(slot.start).toBeCloseTo(prev.start + prev.duration, 6);
    }
  });

  it("a drop inside the comfortable window becomes the cut", () => {
    const media = [video("v1", 20, 1920, 1080), video("v2", 20, 1920, 1080)];
    const project = buildProject(
      baseInputs(media, {
        analyses: analysesOf(analysis("v1", [[0, 10, 0.9]]), analysis("v2", [[0, 10, 0.8]])),
        beatMap: beatMapOf(120, 0, 40, [4]),
        length: { targetLength: 5, fitMode: "best" },
      }),
    );
    expect(project.slots.length).toBe(2);
    expect(project.slots[0]?.duration).toBe(4); // first cut lands exactly on the drop
    expect(project.slots[1]?.start).toBe(4);
    expect(sumDurations(project)).toBeCloseTo(5, 6);
  });

  it("keeps every slot inside the item's comfortable range", () => {
    const media = [
      photo("p1"),
      video("v1", 30, 1920, 1080),
      photo("p2"),
      video("v2", 30, 1920, 1080),
      photo("p3"),
    ];
    const project = buildProject(
      baseInputs(media, { analyses: analysesOf(analysis("v1", [[2, 14, 0.9]])) }),
    );
    for (const slot of project.slots) {
      const isPhoto = slot.mediaId.startsWith("p");
      const hold = isPhoto ? config.holds.photo : config.holds.video;
      expect(slot.duration).toBeGreaterThanOrEqual(hold.min - 1e-6);
      expect(slot.duration).toBeLessThanOrEqual(hold.max + 1e-6);
    }
  });
});

describe("selection and fill (Stage 07)", () => {
  it("more items than slots: keep the highest-scoring, placed in capture order", () => {
    const media = Array.from({ length: 80 }, (_, i) => video(`v${i}`, 20));
    // later clips analyse better: the top 40 are v40..v79
    const analyses = analysesOf(...media.map((item, i) => analysis(item.id, [[0, 10, i]])));
    const project = buildProject(
      baseInputs(media, { analyses, length: { targetLength: 30, fitMode: "best" } }),
    );
    // 30s of paced 1s cuts, filled to the target exactly
    expect(project.slots.length).toBe(30);
    expect(sumDurations(project)).toBeCloseTo(30, 6);
    // selected = v40..v79; the walk placed the first 30 of them in capture order
    expect(project.mediaIds[0]).toBe("v40");
    expect(project.mediaIds[29]).toBe("v69");
    // skipped = the low-scoring tail plus the selected overflow
    expect(project.skippedMediaIds.length).toBe(50);
    expect(project.skippedMediaIds[0]).toBe("v0");
    expect(project.skippedMediaIds).toContain("v70");
    expect(project.mediaIds).not.toContain("v0");
  });

  it("fit extends holds toward the target inside comfort, never past the max", () => {
    const project = buildProject(
      baseInputs([photo("p1"), photo("p2")], {
        length: { targetLength: 15, fitMode: "fit" },
      }),
    );
    expect(project.slots.length).toBe(2);
    // 2×3s defaults grow beat-by-beat to the 5s photo max: 10s is all the footage has
    expect(project.slots.map((slot) => slot.duration)).toEqual([5, 5]);
    expect(sumDurations(project)).toBeCloseTo(10, 6);
    expect(sumDurations(project)).toBeLessThan(15);
  });

  it("reuse cycles items with alternative windows until the target", () => {
    const photos = buildProject(
      baseInputs([photo("p1"), photo("p2")], {
        length: { targetLength: 15, fitMode: "reuse" },
      }),
    );
    expect(photos.slots.length).toBe(5); // 3-3-3-3-3 with one more photo hold fitted
    expect(sumDurations(photos)).toBeCloseTo(15, 6);
    expect(photos.mediaIds).toEqual(["p1", "p2"]); // mediaIds stay unique

    const videoOnly = buildProject(
      baseInputs([video("v1", 30)], {
        analyses: analysesOf(analysis("v1", [[0, 10, 0.9], [12, 20, 0.8]])),
        length: { targetLength: 6, fitMode: "reuse" },
      }),
    );
    expect(videoOnly.slots.length).toBe(6);
    // instances alternate best window / alternative window: a different part each cycle
    expect(videoOnly.slots.map((slot) => slot.sourceIn)).toEqual([0, 12, 0, 12, 0, 12]);
  });

  it("stretch forces the slower rate and fills with longer holds", () => {
    const project = buildProject(
      baseInputs([video("v1", 30, 1920, 1080), video("v2", 30, 1920, 1080)], {
        length: { targetLength: 16, fitMode: "stretch" },
      }),
    );
    expect(project.slots.length).toBe(2);
    expect(sumDurations(project)).toBeCloseTo(16, 6);
    for (const slot of project.slots) {
      expect(slot.speed.id).toBe("slow");
      expect(slot.speed.params?.rate).toBe(config.presets.slowRate);
    }
  });

  it("all uses every item even past the target", () => {
    const media = Array.from({ length: 80 }, (_, i) => video(`v${i}`, 20));
    const project = buildProject(
      baseInputs(media, { length: { targetLength: 30, fitMode: "all" } }),
    );
    expect(project.slots.length).toBe(80);
    expect(project.skippedMediaIds).toEqual([]);
    expect(sumDurations(project)).toBeGreaterThan(30);
  });
});

describe("style picks (Stage 07)", () => {
  const twentyPhotos = Array.from({ length: 20 }, (_, i) => photo(`p${i}`));

  it("never repeats a transition in a row and the last slot has none", () => {
    const project = buildProject(baseInputs(twentyPhotos));
    const slots = project.slots;
    expect(slots.length).toBe(20);
    // every slot but the last carries a transition …
    for (let i = 0; i + 1 < slots.length; i += 1) {
      expect(slots[i]?.transitionOut).not.toBeNull();
    }
    // … and never the same one twice in a row
    for (let i = 0; i + 2 < slots.length; i += 1) {
      expect(slots[i]?.transitionOut?.id).not.toBe(slots[i + 1]?.transitionOut?.id);
    }
    expect(slots[slots.length - 1]?.transitionOut).toBeNull();
    expect(slots[slots.length - 1]?.sfx).toBeNull();
  });

  it("photos get a slow push or pull spanning the slot; videos stay as shot", () => {
    const photos = buildProject(baseInputs(twentyPhotos));
    for (const slot of photos.slots) {
      expect(["push-in", "pull-out"]).toContain(slot.camera.id);
      expect(slot.camera.params?.durationSec).toBe(slot.duration);
    }
    const videoProject = buildProject(
      baseInputs([video("v1", 30)], { length: { targetLength: 4, fitMode: "fit" } }),
    );
    expect(videoProject.slots[0]?.camera.id).toBe("none");
  });

  it("caps heavy effects to the style's fraction and maps sfx from the transition", () => {
    // A synthetic style: energetic's rules with effect and sfx entries the
    // renderer does not ship yet (the production style lists renderable ids only).
    const synthetic: StylePreset = {
      id: "synthetic",
      label: "Synthetic",
      defaultBpm: config.defaultBpm.energetic,
      beatsPerSlot: { normal: [1, 2], onDrop: 1 },
      allowed: {
        camera: [{ id: "none" }, { id: "push-in" }, { id: "pull-out" }],
        effects: [{ id: "light" }, { id: "glitch" }, { id: "shake" }],
        transitions: [{ id: "cut" }, { id: "fade" }],
        speed: [{ id: "normal" }],
        sfx: { fade: "whoosh.wav" },
      },
      look: [],
      maxHeavyEffectRatio: 0.3,
      heavyEffectIds: ["glitch", "shake"],
    };
    const project = buildProject(baseInputs(twentyPhotos, { style: synthetic }));
    expect(project.slots.length).toBe(20); // 14…20 photos at 3s: auto 60s fills exactly
    const heavy = project.slots.filter(
      (slot) => slot.effect && (slot.effect.id === "glitch" || slot.effect.id === "shake"),
    );
    expect(heavy.length).toBeLessThanOrEqual(Math.floor(0.3 * project.slots.length));
    expect(project.slots.some((slot) => slot.effect !== null)).toBe(true);
    for (const slot of project.slots.slice(0, -1)) {
      expect(slot.sfx).toBe(slot.transitionOut?.id === "fade" ? "whoosh.wav" : null);
    }
  });

  it("flags a fill for aspects away from 9:16", () => {
    const project = buildProject(
      baseInputs([video("wide", 20, 1920, 1080), photo("tall"), video("fixture", 6, 320, 568)]),
    );
    const byId = new Map(project.slots.map((slot) => [slot.mediaId, slot.fill]));
    expect(byId.get("wide")).toBe("blur");
    expect(byId.get("tall")).toBe("none");
    expect(byId.get("fixture")).toBe("none"); // 320×568 is within the tolerance
  });
});

describe("music and length (Flow G data)", () => {
  it("carries music exactly when the build had beats", () => {
    const media = [photo("p1"), photo("p2")];
    expect(buildProject(baseInputs(media)).music).toBeUndefined();
    const withMusic = buildProject(baseInputs(media, { beatMap: beatMapOf(100, 0, 50) }));
    expect(withMusic.music).toEqual({ mediaId: "track-1", offset: 0 });
  });

  it("resolves auto through the fitting rule and passes explicit lengths through", () => {
    const media = [photo("p1"), photo("p2")];
    expect(resolveTargetLength(media, { targetLength: "auto", fitMode: "fit" })).toBe(
      autoSeconds(media),
    );
    expect(resolveTargetLength(media, { targetLength: 45, fitMode: "fit" })).toBe(45);
  });
});

// ---------------------------------------------------------------------------
// P2-M7: cut mode — the slots ARE the cut gaps (§3/§5)
// ---------------------------------------------------------------------------

describe("cut mode (P2-M7): slots are built from the cuts", () => {
  const style = getStyle("energetic");
  const recipe = getRecipe("hype")!;
  const target = 30;
  const energy = 50;
  // Tiered onsets every 1.5 s: alternating Tier-1 (bass) and Tier-2 entries.
  const cutEvents: OnsetEvent[] = Array.from({ length: 20 }, (_, k) => ({
    t: Math.round((0.55 + k * 1.5) * 1e6) / 1e6,
    band: k % 2 === 0 ? "low" : "mid",
    strength: k % 2 === 0 ? 0.7 : 0.2,
    tier: k % 2 === 0 ? 1 : 2,
  }));
  const cutBeatMap = (): BeatMap => ({ ...beatMapOf(120, 0, 60), events: cutEvents });
  // Pool comfortably over planCount (cuts + 1) so nothing absorbs the tail.
  const cutMedia = Array.from({ length: 80 }, (_, i) => video(`c${i}`, 30));
  const cutInputs = (over: Partial<BuildInputs> = {}): BuildInputs =>
    baseInputs(cutMedia, {
      recipeId: "hype",
      style,
      energy,
      length: { targetLength: target, fitMode: "best" },
      beatMap: cutBeatMap(),
      ...over,
    });

  // The same derivation the builder runs, in the same order (mirror — §5).
  const expectedCuts = (): CutPoint[] => {
    const grid = makeGrid(style, target, cutBeatMap(), recipe.fallbackBpm);
    const arc = planArc({ recipe, duration: target, energy, drop: grid.drops[0] ?? null, grid });
    return buildCutList({
      sections: arc.sections,
      target,
      grid,
      events: cutEvents,
      recipe,
      energy,
      drop: arc.drop,
    });
  };

  it("cuts exist and every slot start after 0 is exactly one of them", () => {
    const cuts = expectedCuts();
    expect(cuts.length).toBeGreaterThan(5);
    const project = buildProject(cutInputs());
    expect(project.slots.map((s) => s.start)).toEqual([0, ...cuts.map((c) => c.t)]);
    expect(project.slots).toHaveLength(cuts.length + 1);
    // The gaps tile the target: no remainder, nothing past the end.
    expect(sumDurations(project)).toBeCloseTo(target, 6);
    const last = project.slots[project.slots.length - 1];
    expect(last.start + last.duration).toBeCloseTo(target, 6);
  });

  it("same seed → identical build; another seed moves clips but never a cut", () => {
    expect(buildProject(cutInputs({ seed: 7 }))).toEqual(buildProject(cutInputs({ seed: 7 })));
    const one = buildProject(cutInputs({ seed: 1 }));
    const two = buildProject(cutInputs({ seed: 2 }));
    expect(two.slots.map((s) => s.start)).toEqual(one.slots.map((s) => s.start));
    expect(two.slots.map((s) => s.duration)).toEqual(one.slots.map((s) => s.duration));
  });

  it("a BeatMap without tiered onsets stays on the legacy walk (gate)", () => {
    const legacy = buildProject(cutInputs({ beatMap: beatMapOf(120, 0, 60) }));
    expect(legacy.slots.map((s) => s.start)).not.toEqual([
      0,
      ...expectedCuts().map((c) => c.t),
    ]);
  });
});

/**
 * M8 (Stage 15 + Stage 13 done-when): shuffle, locks, the order toggle and
 * the second style. The spine is the M8 done-when line — "locked slots never
 * change their clip or trim, and shuffle is one undo step": the clip/trim
 * half lives here (including the checklist's 100 shuffles), the undo half in
 * tests/e2e/shuffle.spec.ts (the store's history machine is exercised
 * through the UI, node vitest has no DOM). Shuffle itself is the same pure
 * builder with a new seed, so every shuffle here also proves determinism:
 * same inputs, locks and seed → the same Project.
 */
import { describe, expect, it } from "vitest";
import { config } from "../src/config";
import {
  buildProject,
  makeGrid,
  type BuildInputs,
  type BuildMediaInput,
  type LockedSlot,
} from "../src/engine/build";
import { getStyle, listStyles } from "../src/engine/styles";
import type { BeatMap, MediaAnalysis, Project } from "../src/engine/types";
import { resolveCamera, resolveLook, resolveSpeed, resolveTransition } from "../src/presets/registry";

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

/**
 * Pin every slot of a project, by index — what the store's locksFrom() would
 * produce with all slots locked (Stage 08 Slot.locked, FR-16).
 */
function locksOf(project: Project): Map<number, LockedSlot> {
  const locks = new Map<number, LockedSlot>();
  project.slots.forEach((slot, index) => {
    locks.set(index, {
      mediaId: slot.mediaId,
      sourceIn: slot.sourceIn,
      sourceOut: slot.sourceOut,
      duration: slot.duration,
      speed: slot.speed,
    });
  });
  return locks;
}

const fixtureMedia = (): BuildMediaInput[] => [
  photo("p1"),
  video("v1", 20, 1920, 1080),
  photo("p2"),
  video("v2", 25, 1920, 1080),
  photo("p3"),
  photo("p4"),
  video("v3", 18),
  photo("p5"),
  photo("p6"),
  photo("p7"),
  photo("p8"),
];

const fixtureInputs = (over: Partial<BuildInputs> = {}): BuildInputs =>
  baseInputs(fixtureMedia(), {
    analyses: analysesOf(
      analysis("v1", [
        [1, 12, 0.9],
        [13, 20, 0.5],
      ]),
      analysis("v2", [
        [0, 10, 0.8],
        [11, 18, 0.6],
      ]),
      analysis("v3", [
        [2, 9, 0.7],
        [10, 17, 0.4],
      ]),
    ),
    length: { targetLength: 30, fitMode: "best" },
    ...over,
  });

describe("locks (Stage 15: a locked slot's clip, trim and duration never change)", () => {
  it("survive 100 shuffles of a fully locked edit", () => {
    const inputs = fixtureInputs();
    const original = buildProject(inputs);
    expect(original.slots.length).toBeGreaterThan(3);
    const locks = locksOf(original);

    for (let seed = 1; seed <= 100; seed += 1) {
      const shuffled = buildProject({
        ...inputs,
        seed,
        locks,
        keepOrder: true,
        shuffleWindows: true,
      });
      for (const [index, pin] of locks) {
        const slot = shuffled.slots[index];
        expect(slot, `seed ${seed}, slot ${index}`).toBeDefined();
        expect(slot.locked, `seed ${seed}, slot ${index}`).toBe(true);
        expect(slot.mediaId, `seed ${seed}, slot ${index}`).toBe(pin.mediaId);
        expect(slot.sourceIn, `seed ${seed}, slot ${index}`).toBe(pin.sourceIn);
        expect(slot.sourceOut, `seed ${seed}, slot ${index}`).toBe(pin.sourceOut);
        expect(slot.duration, `seed ${seed}, slot ${index}`).toBe(pin.duration);
      }
    }
  });

  it("hold their position in random order while unlocked clips permute", () => {
    const inputs = fixtureInputs();
    const original = buildProject(inputs);
    const pinnedIndices = [0, 2, 5];
    const locks = new Map<number, LockedSlot>();
    for (const index of pinnedIndices) {
      const slot = original.slots[index]!;
      locks.set(index, {
        mediaId: slot.mediaId,
        sourceIn: slot.sourceIn,
        sourceOut: slot.sourceOut,
        duration: slot.duration,
        speed: slot.speed,
      });
    }

    const shuffledSequences = new Set<string>();
    for (const seed of [3, 5, 7, 11, 13]) {
      const shuffled = buildProject({
        ...inputs,
        seed,
        locks,
        keepOrder: false,
        shuffleWindows: true,
      });
      for (const [index, pin] of locks) {
        const slot = shuffled.slots[index];
        expect(slot, `seed ${seed}, slot ${index}`).toBeDefined();
        expect(slot.mediaId, `seed ${seed}, slot ${index}`).toBe(pin.mediaId);
        expect(slot.sourceIn, `seed ${seed}, slot ${index}`).toBe(pin.sourceIn);
        expect(slot.sourceOut, `seed ${seed}, slot ${index}`).toBe(pin.sourceOut);
        expect(slot.duration, `seed ${seed}, slot ${index}`).toBe(pin.duration);
      }
      // The set of clips used stays stable (Stage 07), locked or not.
      expect(shuffled.slots.map((slot) => slot.mediaId).sort()).toEqual(
        original.slots.map((slot) => slot.mediaId).sort(),
      );
      shuffledSequences.add(JSON.stringify(shuffled.slots.map((slot) => slot.mediaId)));
    }
    // Random order really re-orders: more than one distinct sequence across seeds…
    expect(shuffledSequences.size).toBeGreaterThan(1);
    // …and none of them is the capture order the lock-free build produced.
    const captureOrder = JSON.stringify(original.slots.map((slot) => slot.mediaId));
    expect(shuffledSequences.has(captureOrder)).toBe(false);
  });

  it("are pinned again by a style change (Flow F: unlocked slots only)", () => {
    const inputs = fixtureInputs();
    const original = buildProject(inputs);
    const locks = locksOf(original);
    const rebuilt = buildProject({ ...inputs, styleId: "cinematic", locks });
    expect(rebuilt.style).toBe("cinematic");
    for (const [index, pin] of locks) {
      const slot = rebuilt.slots[index]!;
      expect(slot.mediaId).toBe(pin.mediaId);
      expect(slot.sourceIn).toBe(pin.sourceIn);
      expect(slot.sourceOut).toBe(pin.sourceOut);
      expect(slot.duration).toBe(pin.duration);
    }
  });

  it("make a shuffle deterministic: same inputs, locks and seed, same Project", () => {
    const inputs = fixtureInputs();
    const original = buildProject(inputs);
    const locks = locksOf(original);
    const run = () =>
      JSON.stringify(
        buildProject({ ...inputs, seed: 42, locks, keepOrder: false, shuffleWindows: true }),
      );
    expect(run()).toBe(run());
  });
});

describe("keep order and random order (FR-18)", () => {
  it("defaults to capture order and carries the toggle on the Project", () => {
    expect(buildProject(fixtureInputs()).keepOrder).toBe(true);
    expect(buildProject(fixtureInputs({ keepOrder: false })).keepOrder).toBe(false);
  });

  it("keep order leaves the clip sequence alone but re-rolls the looks", () => {
    const inputs = fixtureInputs();
    const original = buildProject(inputs);
    const seq = (p: typeof original) => p.slots.map((slot) => slot.mediaId);
    const windows = (p: typeof original) =>
      p.slots
        .filter((slot) => slot.mediaId.startsWith("v"))
        .map((slot) => `${slot.mediaId}:${slot.sourceIn}`);
    const originalWindows = windows(original);
    let looksChanged = false;
    let windowsChanged = false;
    for (const seed of [2, 3, 4, 5, 6, 7, 8, 9, 10]) {
      const shuffled = buildProject({ ...inputs, seed, keepOrder: true, shuffleWindows: true });
      // The clip sequence never moves (FR-18 keep order)…
      expect(seq(shuffled)).toEqual(seq(original));
      // …while the looks re-roll with the seed (Stage 07: camera/transition).
      if (JSON.stringify(shuffled) !== JSON.stringify(original)) looksChanged = true;
      // …and the stored windows are re-picked from the alternatives (Stage 07).
      if (JSON.stringify(windows(shuffled)) !== JSON.stringify(originalWindows)) {
        windowsChanged = true;
      }
    }
    expect(looksChanged).toBe(true);
    expect(windowsChanged).toBe(true);
  });

  it("random order permutes the unlocked clips but keeps the same set", () => {
    const inputs = fixtureInputs();
    const original = buildProject(inputs);
    const shuffled = buildProject({
      ...inputs,
      seed: 9,
      keepOrder: false,
      shuffleWindows: true,
    });
    expect(shuffled.keepOrder).toBe(false);
    expect(shuffled.slots.map((slot) => slot.mediaId).sort()).toEqual(
      original.slots.map((slot) => slot.mediaId).sort(),
    );
    expect(shuffled.slots.map((slot) => slot.mediaId)).not.toEqual(
      original.slots.map((slot) => slot.mediaId),
    );
  });
});

describe("the second style: cinematic (M8, Stage 07)", () => {
  const twentyPhotos = Array.from({ length: 20 }, (_, i) => photo(`p${i}`));

  it("is registered next to energetic, with renderable preset lists only", () => {
    expect(listStyles().map((style) => style.id)).toEqual(["energetic", "cinematic"]);
    const style = getStyle("cinematic");
    expect(style.label).toBe("Cinematic");
    expect(style.defaultBpm).toBe(config.defaultBpm.cinematic); // 70
    expect(style.beatsPerSlot).toEqual({ normal: [4, 4], onDrop: 4 });
    for (const ref of style.allowed.camera) expect(resolveCamera(ref.id)).not.toBeNull();
    for (const ref of style.allowed.transitions) expect(resolveTransition(ref.id)).not.toBeNull();
    for (const ref of style.allowed.speed) expect(resolveSpeed(ref.id)).not.toBeNull();
    // slow motion only — the fast montage is energetic's (Stage 07 examples)
    expect(style.allowed.speed.map((ref) => ref.id)).not.toContain("fast");
    // M12: the steady looks the renderer ships (both light, so the heavy
    // effect cap never touches them). P2-M5: the style's own grade is now
    // the fallback look for projects built without a recipe.
    expect(style.allowed.effects.map((ref) => ref.id)).toEqual(["grain", "vignette"]);
    expect(style.look).toEqual([{ id: "filmic" }]);
    for (const ref of style.look) expect(resolveLook(ref.id)).not.toBeNull();
    // M10 FR-23: cinematic ships the brief's "soft risers and impacts"
    // (Stage 07), pointing at audio/synth.ts's files.
    expect(style.allowed.sfx).toEqual({ cut: "impact.wav", fade: "riser.wav" });
  });

  it("without music, cuts snap to the style's 70 BPM grid", () => {
    const style = getStyle("cinematic");
    const grid = makeGrid(style, 10);
    expect(grid.bpm).toBe(70);
    expect(grid.origin).toBe(0);

    const project = buildProject(baseInputs(twentyPhotos, { styleId: "cinematic" }));
    const beatSec = 60 / 70;
    for (const slot of project.slots) {
      const n = slot.start / beatSec;
      // starts carry the builder's 6-decimal rounding, so allow a hair over 1e-6
      expect(n - Math.round(n)).toBeCloseTo(0, 5);
    }
  });

  it("paces slower than energetic on the same footage", () => {
    const length = { targetLength: 45, fitMode: "best" } as const;
    const energetic = buildProject(baseInputs(twentyPhotos, { length }));
    const cinematic = buildProject(baseInputs(twentyPhotos, { length, styleId: "cinematic" }));
    expect(cinematic.slots.length).toBeLessThan(energetic.slots.length);
    const avg = (p: typeof energetic) =>
      p.slots.reduce((sum, slot) => sum + slot.duration, 0) / p.slots.length;
    expect(avg(cinematic)).toBeGreaterThan(avg(energetic));
  });

  it("a drop does not pull the steady 4-beat cut short (energetic's does)", () => {
    const beatSec = 60 / 70;
    const media = [video("v1", 30, 1920, 1080), video("v2", 30, 1920, 1080)];
    const common = {
      analyses: analysesOf(analysis("v1", [[0, 15, 0.9]]), analysis("v2", [[0, 15, 0.8]])),
      beatMap: beatMapOf(70, 0, 40, [2 * beatSec]), // a drop on beat 3
    };
    // Each target ends exactly at its own first cut, so the fill stage has no
    // deficit to absorb and the assertion sees the raw cut, not a filled one.
    const energetic = buildProject(
      baseInputs(media, {
        ...common,
        styleId: "energetic",
        length: { targetLength: 2 * beatSec, fitMode: "best" },
      }),
    );
    const cinematic = buildProject(
      baseInputs(media, {
        ...common,
        styleId: "cinematic",
        length: { targetLength: 4 * beatSec, fitMode: "best" },
      }),
    );
    expect(energetic.slots[0]?.duration).toBeCloseTo(2 * beatSec, 5); // cut pulled to the drop
    expect(cinematic.slots[0]?.duration).toBeCloseTo(4 * beatSec, 5); // steady 4-beat cut
  });

  it("builds deterministically like every style (same inputs and seed)", () => {
    const inputs = baseInputs(twentyPhotos, { styleId: "cinematic", seed: 5 });
    expect(buildProject(inputs)).toEqual(buildProject(inputs));
  });
});

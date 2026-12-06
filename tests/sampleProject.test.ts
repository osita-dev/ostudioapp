import { describe, expect, it } from "vitest";
import { config } from "../src/config";
import { buildSampleProject, type SampleMediaInput } from "../src/engine/sampleProject";
import type { MediaAnalysis } from "../src/engine/types";

const media: SampleMediaInput[] = [
  { id: "v1", kind: "video", duration: 10 },
  { id: "p1", kind: "photo", duration: 0 },
  { id: "v2", kind: "video", duration: 1.5 },
  { id: "p2", kind: "photo", duration: 0 },
];

/**
 * M2, Stage 13: "a hand-written Project JSON plays with sound." Stage 15:
 * determinism — the same inputs and clock produce an identical Project.
 */
describe("sample project", () => {
  it("is deterministic: same input and clock give an identical Project", () => {
    const a = buildSampleProject(media, { now: 1_700_000_000_000 });
    const b = buildSampleProject(media, { now: 1_700_000_000_000 });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it("interleaves videos first so sound starts at frame one, up to maxSlots", () => {
    const project = buildSampleProject(media, { now: 0 });
    expect(project.slots.length).toBeLessThanOrEqual(config.sample.maxSlots);
    expect(project.slots.map((slot) => slot.mediaId)).toEqual(["v1", "p1", "v2", "p2"]);
  });

  it("lays slots back to back with contiguous timing", () => {
    const project = buildSampleProject(media, { now: 0 });
    let cursor = 0;
    for (const slot of project.slots) {
      expect(slot.start).toBeCloseTo(cursor, 10);
      expect(slot.duration).toBeGreaterThan(0);
      cursor += slot.duration;
    }
    const last = project.slots[project.slots.length - 1];
    expect(last.start + last.duration).toBeCloseTo(cursor, 10);
    expect(project.mediaIds).toEqual(project.slots.map((slot) => slot.mediaId));
  });

  it("trims videos to the sample slice and holds photos for the default hold", () => {
    const project = buildSampleProject(media, { now: 0 });
    const v1 = project.slots.find((slot) => slot.mediaId === "v1");
    expect(v1?.sourceIn).toBe(0);
    expect(v1?.sourceOut).toBeCloseTo(config.sample.videoSliceSec, 10);
    const v2 = project.slots.find((slot) => slot.mediaId === "v2");
    expect(v2?.sourceOut).toBeCloseTo(1.5, 10); // shorter than the slice: the whole clip
    const p1 = project.slots.find((slot) => slot.mediaId === "p1");
    expect(p1?.duration).toBeCloseTo(config.holds.photo.default, 10);
    expect(p1?.camera.id).toBe("push-in");
  });

  it("wires presets the way the render expects", () => {
    const project = buildSampleProject(media, { now: 0 });
    for (const [index, slot] of project.slots.entries()) {
      expect(slot.speed.id).toBe("normal");
      expect(slot.fill).toBe("none");
      expect(slot.effect).toBeNull();
      expect(slot.locked).toBe(false);
      if (index < project.slots.length - 1) expect(slot.transitionOut?.id).toBe("fade");
      else expect(slot.transitionOut).toBeNull(); // nothing follows the last slot
    }
    const videoSlot = project.slots.find((slot) => slot.mediaId === "v1");
    expect(videoSlot?.camera.id).toBe("none"); // video plays as shot
  });

  it("skips media it cannot place (no duration, or not photo/video)", () => {
    const project = buildSampleProject(
      [
        { id: "broken", kind: "video", duration: 0 },
        { id: "track", kind: "audio", duration: 30 },
        { id: "ok", kind: "photo", duration: 0 },
      ],
      { now: 0 },
    );
    expect(project.slots.map((slot) => slot.mediaId)).toEqual(["ok"]);
  });

  it("an empty batch gives an empty project, not a crash", () => {
    const project = buildSampleProject([], { now: 0 });
    expect(project.slots).toEqual([]);
    expect(project.mediaIds).toEqual([]);
    expect(project.version).toBe(2); // v2: Phase 2 fields (P2-M2)
  });

  it("starts a video at its analysed best window (M4, FR-9)", () => {
    const analyses: ReadonlyMap<string, MediaAnalysis> = new Map([
      [
        "v1",
        {
          mediaId: "v1",
          samples: [],
          windows: [{ start: 2, end: 5, score: 0.9 }],
          speechRanges: [],
        },
      ],
    ]);
    const project = buildSampleProject(media, { now: 0, analyses });
    const v1 = project.slots.find((slot) => slot.mediaId === "v1");
    expect(v1?.sourceIn).toBeCloseTo(2, 10);
    expect(v1?.sourceOut).toBeCloseTo(5, 10);
    expect(v1?.duration).toBeCloseTo(3, 10);
    // Unanalysed videos and photos keep the M2 behaviour.
    const v2 = project.slots.find((slot) => slot.mediaId === "v2");
    expect(v2?.sourceIn).toBe(0);
    expect(v2?.sourceOut).toBeCloseTo(1.5, 10);
  });

  it("caps the analysed window at the sample slice and at the clip end (M4)", () => {
    const long: SampleMediaInput[] = [{ id: "v1", kind: "video", duration: 10 }];
    const analysis = (start: number, end: number): MediaAnalysis => ({
      mediaId: "v1",
      samples: [],
      windows: [{ start, end, score: 0.8 }],
      speechRanges: [],
    });

    const capped = buildSampleProject(long, {
      now: 0,
      analyses: new Map([["v1", analysis(1, 9)]]),
    });
    expect(capped.slots[0].sourceIn).toBeCloseTo(1, 10);
    expect(capped.slots[0].sourceOut).toBeCloseTo(1 + config.sample.videoSliceSec, 10);

    const tail = buildSampleProject(long, {
      now: 0,
      analyses: new Map([["v1", analysis(8, 11)]]),
    });
    expect(tail.slots[0].sourceIn).toBeCloseTo(8, 10);
    expect(tail.slots[0].sourceOut).toBeCloseTo(10, 10); // never past the clip
    expect(tail.slots[0].duration).toBeCloseTo(2, 10);
  });

  it("stays deterministic with analyses (Stage 15)", () => {
    const analyses: ReadonlyMap<string, MediaAnalysis> = new Map([
      [
        "v1",
        { mediaId: "v1", samples: [], windows: [{ start: 4, end: 7, score: 0.7 }], speechRanges: [] },
      ],
    ]);
    const a = buildSampleProject(media, { now: 42, analyses });
    const b = buildSampleProject(media, { now: 42, analyses });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});

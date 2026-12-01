import { describe, expect, it } from "vitest";
import { config } from "../src/config";
import { buildSampleProject, type SampleMediaInput } from "../src/engine/sampleProject";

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
    const a = buildSampleProject(media, 1_700_000_000_000);
    const b = buildSampleProject(media, 1_700_000_000_000);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it("interleaves videos first so sound starts at frame one, up to maxSlots", () => {
    const project = buildSampleProject(media, 0);
    expect(project.slots.length).toBeLessThanOrEqual(config.sample.maxSlots);
    expect(project.slots.map((slot) => slot.mediaId)).toEqual(["v1", "p1", "v2", "p2"]);
  });

  it("lays slots back to back with contiguous timing", () => {
    const project = buildSampleProject(media, 0);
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
    const project = buildSampleProject(media, 0);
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
    const project = buildSampleProject(media, 0);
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
      0,
    );
    expect(project.slots.map((slot) => slot.mediaId)).toEqual(["ok"]);
  });

  it("an empty batch gives an empty project, not a crash", () => {
    const project = buildSampleProject([], 0);
    expect(project.slots).toEqual([]);
    expect(project.mediaIds).toEqual([]);
    expect(project.version).toBe(1);
  });
});

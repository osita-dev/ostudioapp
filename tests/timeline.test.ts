import { describe, expect, it } from "vitest";
import { buildSampleProject } from "../src/engine/sampleProject";
import {
  activeSlotIndex,
  projectDuration,
  sourceTimeAt,
  transitionOverlap,
} from "../src/render/timeline";

/**
 * M2: the player and the stage must agree on what is on screen at a given
 * time — these are the shared, pure helpers that guarantee it.
 */
const project = buildSampleProject(
  [
    { id: "v1", kind: "video", duration: 10 },
    { id: "p1", kind: "photo", duration: 0 },
    { id: "v2", kind: "video", duration: 10 },
    { id: "p2", kind: "photo", duration: 0 },
  ],
  0,
);

describe("timeline helpers", () => {
  it("finds the slot covering a time and none at or past the end", () => {
    const duration = projectDuration(project);
    expect(duration).toBeGreaterThan(0);
    expect(activeSlotIndex(project.slots, 0)).toBe(0);
    expect(activeSlotIndex(project.slots, duration - 0.01)).toBe(project.slots.length - 1);
    expect(activeSlotIndex(project.slots, duration)).toBe(-1);
    expect(activeSlotIndex(project.slots, -1)).toBe(-1);
    expect(activeSlotIndex([], 0)).toBe(-1);
    expect(projectDuration({ ...project, slots: [] })).toBe(0);
  });

  it("maps timeline time to source time inside the trim, clamped at both ends", () => {
    const first = project.slots[0];
    expect(sourceTimeAt(first, first.start)).toBeCloseTo(first.sourceIn, 10);
    expect(sourceTimeAt(first, first.start + first.duration / 2)).toBeCloseTo(
      first.sourceIn + first.duration / 2,
      10,
    );
    expect(sourceTimeAt(first, first.start + first.duration)).toBeCloseTo(first.sourceOut, 10);
    // past the end of the slot: clamped to the trim, never beyond the source
    expect(sourceTimeAt(first, first.start + first.duration + 5)).toBeCloseTo(first.sourceOut, 10);
    // photos have a zero-length source: always 0
    const photo = project.slots[1];
    expect(sourceTimeAt(photo, photo.start + 1)).toBe(0);
  });

  it("crossfades overlap but never eat more than half of either slot", () => {
    const [a, b] = project.slots;
    const overlap = transitionOverlap(a, b);
    expect(overlap).toBeGreaterThan(0);
    expect(overlap).toBeLessThanOrEqual(a.duration / 2);
    expect(overlap).toBeLessThanOrEqual(b.duration / 2);
    const last = project.slots[project.slots.length - 1];
    expect(transitionOverlap(last, last)).toBe(0); // last slot has no transitionOut
  });
});

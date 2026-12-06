/**
 * M9 (Stage 13 done-when inputs, Stage 15 "engine/fitting/presets/storage"):
 * the manual-edit helpers behind Flow E — trim clamping (FR-9), speed
 * refits, reorder/delete/append reflow and the trims a manually added or
 * replaced clip gets (FR-26). Everything here is pure, so the geometry a
 * finger drags is proven without a DOM.
 */
import { describe, expect, it } from "vitest";
import { config } from "@/config";
import {
  appendSlots,
  applyTrim,
  makeAddedSlot,
  moveSlot,
  removeSlot,
  reflow,
  speedRefit,
  toggleLock,
  trimAfterDrag,
  trimFor,
  withPreset,
  type EditMedia,
} from "@/engine/slotEdit";
import type { Slot } from "@/engine/types";

const PHOTO: EditMedia = { kind: "photo", duration: 0, width: 1080, height: 1920 };
const VIDEO10: EditMedia = { kind: "video", duration: 10, width: 1280, height: 720 };

function makeSlot(over: Partial<Slot> = {}): Slot {
  return {
    id: "slot-0",
    mediaId: "m1",
    start: 0,
    duration: 3,
    sourceIn: 2,
    sourceOut: 5,
    locked: false,
    speed: { id: "normal" },
    camera: { id: "none" },
    effect: null,
    transitionOut: null,
    sfx: null,
    fill: "none",
    sectionRole: null,
    beatRole: null,
    ...over,
  };
}

const { photo, video } = config.holds;

describe("reflow", () => {
  it("makes starts cumulative and keeps ids positional", () => {
    const slots = reflow([makeSlot({ duration: 2 }), makeSlot({ duration: 1.5 }), makeSlot({ duration: 3 })]);
    expect(slots.map((s) => s.start)).toEqual([0, 2, 3.5]);
    expect(slots.map((s) => s.id)).toEqual(["slot-0", "slot-1", "slot-2"]);
  });
});

describe("trimAfterDrag", () => {
  it("moves a photo's hold and clamps it to the comfortable range", () => {
    const slot = makeSlot({ sourceIn: 0, sourceOut: 0, duration: 3 });
    expect(trimAfterDrag(slot, PHOTO, "right", 1).duration).toBe(4);
    expect(trimAfterDrag(slot, PHOTO, "right", 10).duration).toBe(photo.max);
    expect(trimAfterDrag(slot, PHOTO, "right", -1).duration).toBe(photo.min);
    expect(trimAfterDrag(slot, PHOTO, "left", 0.5).duration).toBe(2.5);
    // Photos never carry a source timeline.
    expect(trimAfterDrag(slot, PHOTO, "right", 10)).toEqual({ sourceIn: 0, sourceOut: 0, duration: photo.max });
  });

  it("moves a video's source span at the slot's rate and derives the duration", () => {
    const slot = makeSlot({ sourceIn: 2, sourceOut: 5, duration: 3 });
    const right = trimAfterDrag(slot, VIDEO10, "right", 1);
    expect(right).toEqual({ sourceIn: 2, sourceOut: 6, duration: 4 });
    const left = trimAfterDrag(slot, VIDEO10, "left", 1);
    expect(left).toEqual({ sourceIn: 3, sourceOut: 5, duration: 2 });
  });

  it("spends wall time at the speed rate (fast drags further into the source)", () => {
    const rate = config.presets.fastRate;
    // The invariant holds in the fixture: span = duration × rate.
    const slot = makeSlot({ sourceIn: 2, sourceOut: 2 + 3 * rate, duration: 3, speed: { id: "fast" } });
    const right = trimAfterDrag(slot, VIDEO10, "right", 1);
    expect(right.sourceOut).toBeCloseTo(slot.sourceOut + rate, 6);
    expect(right.duration).toBeCloseTo(3 + 1, 6); // wall time moved by exactly the drag
  });

  it("clamps inside the comfortable range and the source's length", () => {
    const slot = makeSlot({ sourceIn: 0, sourceOut: 9, duration: 9 });
    // Beyond the video maximum: the head slides to hold exactly video.max.
    const clamped = trimAfterDrag(slot, VIDEO10, "right", 5);
    expect(clamped.duration).toBeCloseTo(video.max, 6);
    // The tail can never pass the source's end.
    expect(trimAfterDrag(slot, VIDEO10, "right", 5).sourceOut).toBeLessThanOrEqual(VIDEO10.duration);
    // A slice can never drop under video.min.
    const tiny = makeSlot({ sourceIn: 0, sourceOut: 10, duration: 10, speed: { id: "normal" } });
    expect(trimAfterDrag(tiny, VIDEO10, "left", 100).duration).toBeGreaterThanOrEqual(video.min);
  });

  it("uses what a too-short source has instead of a broken clamp", () => {
    const short: EditMedia = { ...VIDEO10, duration: 0.5 };
    const slot = makeSlot({ sourceIn: 0, sourceOut: 0.5, duration: 0.5 });
    const trimmed = trimAfterDrag(slot, short, "right", 5);
    expect(trimmed.sourceOut).toBeLessThanOrEqual(0.5);
    expect(trimmed.sourceOut).toBeGreaterThanOrEqual(0);
  });
});

describe("speedRefit", () => {
  it("keeps the trimmed footage and refits the wall duration", () => {
    const slot = makeSlot({ sourceIn: 2, sourceOut: 6, duration: 4 });
    const fast = speedRefit(slot, VIDEO10, { id: "fast" });
    expect(fast.sourceIn).toBe(2);
    expect(fast.sourceOut).toBe(6);
    expect(fast.duration).toBeCloseTo(4 / config.presets.fastRate, 6);

    const slow = speedRefit(slot, VIDEO10, { id: "slow" });
    expect(slow.duration).toBeCloseTo(4 / config.presets.slowRate, 6);
  });

  it("refits the span when the comfortable range would break", () => {
    const slot = makeSlot({ sourceIn: 0, sourceOut: 8, duration: 8 });
    const slow = speedRefit(slot, VIDEO10, { id: "slow" });
    // 8 s of source at 0.8 would be 10 s on screen: capped at video.max,
    // so the span shrinks to 8 × 0.8 and the invariant duration = span/rate holds.
    expect(slow.duration).toBeCloseTo(video.max, 6);
    expect(slow.sourceOut).toBeCloseTo(video.max * config.presets.slowRate, 6);
  });

  it("never points past the source", () => {
    const slot = makeSlot({ sourceIn: 8, sourceOut: 10, duration: 2 });
    const fast = speedRefit(slot, VIDEO10, { id: "fast" });
    expect(fast.sourceOut).toBeLessThanOrEqual(10);
    expect(fast.duration).toBeCloseTo((fast.sourceOut - fast.sourceIn) / config.presets.fastRate, 6);
  });

  it("leaves a photo's hold alone", () => {
    const slot = makeSlot({ sourceIn: 0, sourceOut: 0, duration: 3 });
    expect(speedRefit(slot, PHOTO, { id: "fast" }).duration).toBe(3);
  });
});

describe("withPreset", () => {
  it("writes the chosen preset and reflows (speed changes the duration)", () => {
    const slots = [makeSlot({ sourceIn: 0, sourceOut: 4, duration: 4 }), makeSlot({ start: 4, duration: 2 })];
    const faded = withPreset(slots, 0, "transitionOut", { id: "fade" }, VIDEO10);
    expect(faded[0]?.transitionOut).toEqual({ id: "fade" });
    expect(faded[1]?.start).toBe(4); // no duration change, no shift

    const fast = withPreset(slots, 0, "speed", { id: "fast" }, VIDEO10);
    const d0 = fast[0]?.duration ?? 0;
    expect(d0).toBeCloseTo(4 / config.presets.fastRate, 6);
    expect(fast[1]?.start).toBeCloseTo(d0, 6); // the next clip follows the refit
  });

  it("cleans the transition back to null and ignores a bad index", () => {
    const slots = [makeSlot({ transitionOut: { id: "fade" } })];
    expect(withPreset(slots, 0, "transitionOut", null, VIDEO10)[0]?.transitionOut).toBeNull();
    const untouched = withPreset(slots, 5, "transitionOut", { id: "cut" }, VIDEO10);
    expect(untouched[0]?.transitionOut).toEqual({ id: "fade" });
  });
});

describe("applyTrim", () => {
  it("commits the gesture and shifts the clips after it", () => {
    const slots = [makeSlot({ duration: 3 }), makeSlot({ duration: 2 })];
    const trimmed = applyTrim(slots, 0, { sourceIn: 2, sourceOut: 5, duration: 4.5 });
    expect(trimmed[0]?.duration).toBe(4.5);
    expect(trimmed[1]?.start).toBe(4.5);
  });
});

describe("moveSlot / removeSlot / appendSlots", () => {
  const build = () => [
    makeSlot({ mediaId: "a", duration: 3, locked: true }),
    makeSlot({ mediaId: "b", duration: 2 }),
    makeSlot({ mediaId: "c", duration: 1 }),
  ];

  it("moves the whole slot — clip, trim and lock travel; the rest reflow", () => {
    const moved = moveSlot(build(), 0, 2);
    expect(moved.map((s) => s.mediaId)).toEqual(["b", "c", "a"]);
    expect(moved[2]?.locked).toBe(true); // FR-18's lock is a property of the slot
    expect(moved.map((s) => s.start)).toEqual([0, 2, 3]); // b(2) + c(1) then a(3)
    expect(moved.map((s) => s.id)).toEqual(["slot-0", "slot-1", "slot-2"]);
  });

  it("ignores a no-op or out-of-range move", () => {
    const slots = build();
    expect(moveSlot(slots, 1, 1).map((s) => s.mediaId)).toEqual(["a", "b", "c"]);
    expect(moveSlot(slots, 0, 9).map((s) => s.mediaId)).toEqual(["a", "b", "c"]);
  });

  it("deletes a slot and closes the gap", () => {
    const removed = removeSlot(build(), 1);
    expect(removed.map((s) => s.mediaId)).toEqual(["a", "c"]);
    expect(removed.map((s) => s.start)).toEqual([0, 3]);
    expect(removeSlot(build(), 7)).toHaveLength(3);
  });

  it("appends at the end with fresh positions", () => {
    const added = appendSlots(build(), [makeSlot({ mediaId: "d", duration: 5 })]);
    expect(added.map((s) => s.mediaId)).toEqual(["a", "b", "c", "d"]);
    expect(added[3]?.start).toBe(6);
    expect(added[3]?.id).toBe("slot-3");
    expect(appendSlots(build(), [])).toHaveLength(3);
  });

  it("toggles one lock without moving anything", () => {
    const locked = toggleLock(build(), 1);
    expect(locked[1]?.locked).toBe(true);
    expect(toggleLock(locked, 1)[1]?.locked).toBe(false);
    expect(locked.map((s) => s.start)).toEqual(build().map((s) => s.start)); // nothing moves
  });
});

describe("trimFor / makeAddedSlot (add and replace media)", () => {
  it("clamps a photo's hold to the comfortable range", () => {
    expect(trimFor(PHOTO, null, null).duration).toBe(photo.default);
    expect(trimFor(PHOTO, null, 99).duration).toBe(photo.max);
    expect(trimFor(PHOTO, null, 0.1).duration).toBe(photo.min);
  });

  it("takes the analysis window for an added video", () => {
    const window = { start: 4, end: 7, score: 1 };
    const trim = trimFor(VIDEO10, window, null, 1);
    expect(trim.sourceIn).toBe(4);
    expect(trim.sourceOut).toBe(7);
    expect(trim.duration).toBe(3);
  });

  it("falls back to the head slice past the ignored edge (Flow J)", () => {
    const trim = trimFor(VIDEO10, null, null, 1);
    expect(trim.sourceIn).toBe(config.analysis.edgeTrimSec);
    expect(trim.duration).toBeLessThanOrEqual(video.max);
    expect(trim.duration).toBeGreaterThan(0);
  });

  it("plays a short clip in full instead of losing its head", () => {
    const short: EditMedia = { ...VIDEO10, duration: 2 };
    const trim = trimFor(short, null, null, 1);
    expect(trim.sourceIn).toBe(0);
    expect(trim.sourceOut).toBe(2);
  });

  it("keeps the old hold when replacing a clip", () => {
    const window = { start: 1, end: 10, score: 1 };
    expect(trimFor(VIDEO10, window, 4, 1).duration).toBe(4);
    expect(trimFor(VIDEO10, window, 99, 1).duration).toBeLessThanOrEqual(video.max);
  });

  it("builds an honest default slot (no lock, normal speed, blur when off-shape)", () => {
    const wide: EditMedia & { id: string } = { id: "m9", kind: "video", duration: 6, width: 1920, height: 1080 };
    const slot = makeAddedSlot(wide, { start: 0, end: 5, score: 1 });
    expect(slot.locked).toBe(false);
    expect(slot.speed).toEqual({ id: "normal" });
    expect(slot.effect).toBeNull();
    expect(slot.fill).toBe("blur"); // 16:9 is not 9:16 (Stage 07)
    expect(slot.sourceOut).toBeLessThanOrEqual(5);
    expect(makeAddedSlot({ ...wide, width: 1080, height: 1920, kind: "photo", duration: 0 }, null).fill).toBe("none");
  });
});

describe("withPreset: a transition carries its sound effect (M10, FR-23)", () => {
  const sfxMap = { fade: "whoosh.wav", cut: "hit.wav" };

  it("re-derives the slot's sfx from the style map when the transition changes", () => {
    const slots = [makeSlot({ sfx: "hit.wav" })];
    const swapped = withPreset(slots, 0, "transitionOut", { id: "fade" }, VIDEO10, sfxMap);
    expect(swapped[0]?.transitionOut).toEqual({ id: "fade" });
    expect(swapped[0]?.sfx).toBe("whoosh.wav");

    const cleared = withPreset(swapped, 0, "transitionOut", null, VIDEO10, sfxMap);
    expect(cleared[0]?.transitionOut).toBeNull();
    expect(cleared[0]?.sfx).toBeNull();
  });

  it("clears a stale effect when no map is supplied (never points at a dead file)", () => {
    const slots = [makeSlot({ sfx: "hit.wav" })];
    const noMap = withPreset(slots, 0, "transitionOut", { id: "fade" }, VIDEO10);
    expect(noMap[0]?.transitionOut).toEqual({ id: "fade" });
    expect(noMap[0]?.sfx).toBeNull();
  });

  it("leaves the sfx alone when another preset field changes", () => {
    const slots = [makeSlot({ sfx: "hit.wav" })];
    const recameraed = withPreset(slots, 0, "camera", { id: "push-in" }, VIDEO10, sfxMap);
    expect(recameraed[0]?.sfx).toBe("hit.wav");
  });
});

// ---------------------------------------------------------------------------
// P2-M8: the ramp's sweep always spans the slot it plays in
// ---------------------------------------------------------------------------

describe("velocity ramp refits (P2-M8)", () => {
  it("speedRefit re-times sweepSec to the refitted duration at the mean rate", () => {
    const refitted = speedRefit(makeSlot({ speed: { id: "ramp" } }), VIDEO10, { id: "ramp" });
    expect(refitted.speed.id).toBe("ramp");
    expect(refitted.speed.params?.sweepSec).toBeCloseTo(refitted.duration, 6);
    // The refit keeps the trimmed footage and moves at the ramp's mean —
    // sweepSec = duration is the builder's invariant, re-established here.
    const mean = (config.velocity.slowRate + config.velocity.rampTo) / 2;
    expect(refitted.duration).toBeCloseTo((5 - 2) / mean, 6);
    expect(refitted.speed.params?.from).toBe(config.velocity.slowRate);
    expect(refitted.speed.params?.to).toBe(config.velocity.rampTo);
  });

  it("applyTrim keeps sweepSec = duration after a manual re-trim", () => {
    const ramped = makeSlot({
      duration: 4,
      sourceIn: 2,
      sourceOut: 6,
      speed: { id: "ramp", params: { from: 0.4, to: 1, sweepSec: 4 } },
    });
    const trimmed = applyTrim([ramped], 0, { sourceIn: 2.5, sourceOut: 5.5, duration: 3 });
    expect(trimmed[0]?.duration).toBe(3);
    expect(trimmed[0]?.speed.params?.sweepSec).toBeCloseTo(3, 6);
    expect(trimmed[0]?.speed.params?.from).toBe(0.4); // the curve itself survives
    // A flat speed passes through untouched (a trim is not a speed change).
    const flat = makeSlot();
    const flatTrimmed = applyTrim([flat], 0, { sourceIn: 2.5, sourceOut: 5.5, duration: 3 });
    expect(flatTrimmed[0]?.speed).toEqual({ id: "normal" });
  });
});

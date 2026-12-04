/**
 * M10 (Stage 13 done-when inputs, Stage 15): the shared sound-mix core that
 * makes preview and export sound the same — balance gains (FR-21), the
 * speech→timeline mapping and single duck scheduler (FR-20), and the
 * transition-effect placement (FR-23). Everything here is pure maths over
 * a Project, so the done-when is provable without a browser.
 */
import { describe, expect, it } from "vitest";
import {
  balanceGains,
  duckSpansFor,
  scheduleDuck,
  sfxEvents,
  speechSpans,
} from "@/audio/mix";
import { SFX_FILES, isSfxFile } from "@/audio/synth";
import { config } from "@/config";
import { getStyle, listStyles } from "@/engine/styles";
import type { MediaAnalysis, MixSettings, Project, Slot } from "@/engine/types";

function makeMix(over: Partial<MixSettings> = {}): MixSettings {
  return { ducking: false, balance: 0, muteOriginal: false, ...over };
}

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
    ...over,
  };
}

function makeProject(over: Partial<Project> = {}): Project {
  return {
    version: 1,
    id: "p1",
    name: "Mix test",
    createdAt: 0,
    updatedAt: 0,
    canvas: { width: 1080, height: 1920, fps: 30 },
    seed: 1,
    style: "energetic",
    targetLength: 30,
    fitMode: "best",
    keepOrder: false,
    mediaIds: [],
    slots: [],
    skippedMediaIds: [],
    mix: makeMix(),
    text: [],
    ...over,
  };
}

function analysisOf(speechRanges: MediaAnalysis["speechRanges"], mediaId = "m1"): MediaAnalysis {
  return { mediaId, samples: [], windows: [], speechRanges };
}

/** A recording AudioParam stand-in (automation calls only). */
interface FakeParam {
  calls: Array<{ fn: "set" | "ramp"; value: number; time: number }>;
  setValueAtTime(value: number, time: number): FakeParam;
  linearRampToValueAtTime(value: number, time: number): FakeParam;
}

function fakeParam(): FakeParam {
  const calls: FakeParam["calls"] = [];
  const param: FakeParam = {
    calls,
    setValueAtTime(value, time) {
      calls.push({ fn: "set", value, time });
      return param;
    },
    linearRampToValueAtTime(value, time) {
      calls.push({ fn: "ramp", value, time });
      return param;
    },
  };
  return param;
}

describe("balanceGains (FR-21, Stage 08: 0 = original only, 1 = music only)", () => {
  it("holds both endpoints exactly", () => {
    expect(balanceGains(makeMix({ balance: 0 }))).toEqual({ original: 1, music: 0 });
    expect(balanceGains(makeMix({ balance: 1 }))).toEqual({ original: 0, music: 1 });
  });

  it("crossfades with equal power at the midpoint", () => {
    const mid = balanceGains(makeMix({ balance: 0.5 }));
    expect(mid.original).toBeCloseTo(Math.SQRT1_2, 10);
    expect(mid.music).toBeCloseTo(Math.SQRT1_2, 10);
    // Energy neither dips to half nor clips: cos²+sin² = 1 everywhere.
    const q = balanceGains(makeMix({ balance: 0.25 }));
    expect(q.original ** 2 + q.music ** 2).toBeCloseTo(1, 10);
  });

  it("the double tick zeroes the original without touching the music (FR-22)", () => {
    const muted = balanceGains(makeMix({ balance: 0.3, muteOriginal: true }));
    expect(muted.original).toBe(0);
    expect(muted.music).toBeCloseTo(Math.sin((0.3 * Math.PI) / 2), 10);
  });

  it("clamps a balance outside 0..1", () => {
    expect(balanceGains(makeMix({ balance: 1.5 }))).toEqual(
      balanceGains(makeMix({ balance: 1 })),
    );
    expect(balanceGains(makeMix({ balance: -1 }))).toEqual(
      balanceGains(makeMix({ balance: 0 })),
    );
  });
});

describe("speechSpans: source speech ranges mapped onto the timeline (FR-20)", () => {
  it("maps a range at a 1× slot through the trim window", () => {
    // source [2,5] plays over project [0,3]: source 3s → project 1s.
    const slot = makeSlot({ sourceIn: 2, sourceOut: 5, duration: 3 });
    const spans = speechSpans(
      { slots: [slot] },
      new Map([["m1", analysisOf([{ start: 3, end: 4 }])]]),
    );
    expect(spans).toEqual([{ start: 1, end: 2 }]);
  });

  it("maps through the slot's rate — a 2× clip halves the span (M9 refit invariant)", () => {
    // source [0,10] over 5 project seconds: source seconds advance at 2×.
    const slot = makeSlot({ sourceIn: 0, sourceOut: 10, duration: 5, start: 4 });
    const spans = speechSpans(
      { slots: [slot] },
      new Map([["m1", analysisOf([{ start: 0, end: 4 }])]]),
    );
    expect(spans).toEqual([{ start: 4, end: 6 }]);
  });

  it("clamps ranges to the trimmed window and drops empty ones", () => {
    const slot = makeSlot({ sourceIn: 2, sourceOut: 5, duration: 3 });
    const spans = speechSpans(
      { slots: [slot] },
      new Map([
        [
          "m1",
          analysisOf([
            { start: 0, end: 3 }, // starts before the trim: clamps to sourceIn
            { start: 6, end: 9 }, // entirely after the trim: dropped
          ]),
        ],
      ]),
    );
    expect(spans).toEqual([{ start: 0, end: 1 }]);
  });

  it("ignores photos (no source timeline) and missing analyses", () => {
    const photo = makeSlot({ sourceIn: 0, sourceOut: 0, duration: 3 });
    expect(
      speechSpans({ slots: [photo] }, new Map([["m1", analysisOf([{ start: 0, end: 2 }])]])),
    ).toEqual([]);
    expect(speechSpans({ slots: [makeSlot()] }, undefined)).toEqual([]);
    expect(speechSpans({ slots: [makeSlot()] }, new Map())).toEqual([]);
  });

  it("sorts and merges touching ranges so adjacent talking never pumps", () => {
    const first = makeSlot({ id: "slot-0", mediaId: "m1", start: 0, duration: 3 });
    const second = makeSlot({ id: "slot-1", mediaId: "m2", start: 3, duration: 3 });
    // Slot 0's speech lands on project [2,3], slot 1's on [3,4] — touching
    // across the cut, so the music stays down through both (one span).
    const spans = speechSpans(
      { slots: [first, second] },
      new Map([
        ["m1", analysisOf([{ start: 4, end: 5 }], "m1")], // slot 0: source 4 → project 2
        ["m2", analysisOf([{ start: 2, end: 3 }], "m2")], // slot 1: source 2 → project 3
      ]),
    );
    expect(spans).toEqual([{ start: 2, end: 4 }]);

    // One clip's own overlapping ranges merge the same way, sorted first.
    const merged = speechSpans(
      { slots: [first] },
      new Map([
        ["m1", analysisOf([{ start: 4, end: 5 }, { start: 3, end: 4 }], "m1")],
      ]),
    );
    expect(merged).toEqual([{ start: 1, end: 3 }]);
  });
});

describe("duckSpansFor: the drawer's switch gates in one place (FR-20)", () => {
  const analyses = new Map([["m1", analysisOf([{ start: 3, end: 4 }])]]);

  it("returns nothing while ducking is off — both paths agree", () => {
    const project = makeProject({
      slots: [makeSlot()],
      mix: makeMix({ ducking: false }),
    });
    expect(duckSpansFor(project, analyses)).toEqual([]);
  });

  it("returns the spans while ducking is on", () => {
    const project = makeProject({
      slots: [makeSlot()],
      mix: makeMix({ ducking: true }),
    });
    expect(duckSpansFor(project, analyses)).toEqual([{ start: 1, end: 2 }]);
  });
});

describe("scheduleDuck: the one automation writer both paths call", () => {
  const level = config.ducking.level;
  const attack = config.ducking.attackMs / 1000;
  const release = config.ducking.releaseMs / 1000;

  it("with no spans it just anchors the base gain", () => {
    const param = fakeParam();
    scheduleDuck(param as unknown as AudioParam, [], 0.8, 5, 5, 10);
    expect(param.calls).toEqual([{ fn: "set", value: 0.8, time: 5 }]);
  });

  it("ramps down over the attack and back over the release (export anchor 0)", () => {
    const param = fakeParam();
    scheduleDuck(param as unknown as AudioParam, [{ start: 2, end: 4 }], 1, 0, 0, 10);
    expect(param.calls).toEqual([
      { fn: "set", value: 1, time: 0 },
      { fn: "ramp", value: level, time: 2 + attack },
      { fn: "ramp", value: 1, time: 4 + release },
    ]);
  });

  it("scheduling into the middle of speech holds the duck from now (seek)", () => {
    const param = fakeParam();
    // Project time 2.5 while speech runs [1,4]: context time 5, origin 2.5.
    scheduleDuck(param as unknown as AudioParam, [{ start: 1, end: 4 }], 1, 5, 2.5, 10);
    expect(param.calls).toContainEqual({ fn: "set", value: level, time: 5 });
    expect(param.calls[param.calls.length - 1]).toEqual({ fn: "ramp", value: 1, time: 5 + 1.5 + release });
  });

  it("skips a release that would finish after the next drop — no out-of-order ramps", () => {
    const param = fakeParam();
    scheduleDuck(
      param as unknown as AudioParam,
      [
        { start: 1, end: 2 },
        { start: 2.1, end: 3 },
      ],
      1,
      0,
      0,
      10,
    );
    const ramps = param.calls.filter((call) => call.fn === "ramp");
    expect(ramps).toEqual([
      { fn: "ramp", value: level, time: 1 + attack },
      // release of the first span (2 + release = 2.5) is skipped: nextDown = 2.25
      { fn: "ramp", value: level, time: 2.1 + attack },
      { fn: "ramp", value: 1, time: 3 + release },
    ]);
  });

  it("clamps a span that runs past the project's end", () => {
    const param = fakeParam();
    scheduleDuck(param as unknown as AudioParam, [{ start: 8, end: 20 }], 1, 0, 0, 10);
    const ramps = param.calls.filter((call) => call.fn === "ramp");
    expect(ramps[ramps.length - 1]).toEqual({ fn: "ramp", value: 1, time: 10 + release });
  });

  it("drops a span entirely inside the past", () => {
    const param = fakeParam();
    scheduleDuck(param as unknown as AudioParam, [{ start: 0, end: 1 }], 1, 5, 5, 10);
    expect(param.calls).toEqual([{ fn: "set", value: 1, time: 5 }]);
  });
});

describe("sfxEvents and the style maps (FR-23, Stage 07)", () => {
  it("places each slot's effect at its transition time, sorted", () => {
    const slots = [
      makeSlot({ id: "slot-0", start: 0, duration: 3, sfx: "whoosh.wav" }),
      makeSlot({ id: "slot-1", start: 3, duration: 2, sfx: null }),
      makeSlot({ id: "slot-2", start: 5, duration: 4, sfx: "hit.wav" }),
    ];
    expect(sfxEvents({ slots })).toEqual([
      { time: 3, file: "whoosh.wav" },
      { time: 9, file: "hit.wav" },
    ]);
  });

  it("every style points at a synthesised file (builder ↔ synth contract)", () => {
    for (const style of listStyles()) {
      const transitions = style.allowed.transitions.map((ref) => ref.id);
      for (const [transition, file] of Object.entries(style.allowed.sfx)) {
        expect(transitions).toContain(transition);
        expect(SFX_FILES).toContain(file);
        expect(isSfxFile(file)).toBe(true);
      }
    }
    // The brief's two shipped styles both carry effects (Stage 07 examples).
    expect(Object.keys(getStyle("energetic").allowed.sfx).length).toBeGreaterThan(0);
    expect(Object.keys(getStyle("cinematic").allowed.sfx).length).toBeGreaterThan(0);
  });
});

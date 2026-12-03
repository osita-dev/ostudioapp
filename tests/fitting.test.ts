/**
 * Length fitting (M6, Stage 15: fitting rules get tests as they land).
 * The Stage 13 done-when is the spine: 2 photos, 10 mixed files and
 * 80 videos each give the correct enabled options and suggestions.
 */
import { describe, expect, it } from "vitest";
import {
  applyChoice,
  autoSeconds,
  fittingRange,
  formatLength,
  lengthOptions,
  type FittingItem,
} from "../src/engine/fitting";
import { config } from "../src/config";

const photo: FittingItem = { kind: "photo", duration: 0 };
const video = (duration = 30): FittingItem => ({ kind: "video", duration });

const ids = (items: FittingItem[]) => lengthOptions(items).map((option) => option.id);
const byId = (items: FittingItem[], id: string) => {
  const option = lengthOptions(items).find((candidate) => candidate.id === id);
  expect(option, `option ${id} exists`).toBeTruthy();
  return option!;
};

describe("formatLength (FR-4 labels)", () => {
  it("writes seconds with an s and minutes as m:ss", () => {
    expect(formatLength(10)).toBe("10s");
    expect(formatLength(30)).toBe("30s");
    expect(formatLength(60)).toBe("60s"); // FR-4 lists 60s, not 1:00
    expect(formatLength(90)).toBe("1:30");
    expect(formatLength(120)).toBe("2:00");
  });
});

describe("fittingRange (Stage 07: sums of comfortable min/max/default)", () => {
  it("sums photos at 2 / 3 / 5 seconds each", () => {
    expect(fittingRange([photo, photo])).toEqual({ minSec: 4, maxSec: 10, defaultSec: 6 });
  });

  it("sums videos at 1 / 3 / 8 seconds each", () => {
    expect(fittingRange([video(), video()])).toEqual({ minSec: 2, maxSec: 16, defaultSec: 6 });
  });

  it("ignores kinds it does not know (audio never fits)", () => {
    expect(fittingRange([{ kind: "audio", duration: 200 }])).toEqual({
      minSec: 0,
      maxSec: 0,
      defaultSec: 0,
    });
  });
});

describe("done-when: 2 photos (Stage 13 M6)", () => {
  const items = [photo, photo];

  it("adds the short options at the top and enables only what fits (FR-6, FR-5)", () => {
    expect(ids(items)).toEqual(["auto", "10", "15", "30", "60", "90", "120"]);
    // Range is 4–10 s: 10s fits, everything else needs more footage.
    expect(byId(items, "auto").enabled).toBe(true);
    expect(byId(items, "10").enabled).toBe(true);
    for (const id of ["15", "30", "60", "90", "120"]) {
      expect(byId(items, id).enabled, `${id} greyed`).toBe(false);
      expect(byId(items, id).direction).toBe("tooLittle");
      expect(byId(items, id).note).toBe("Add more clips for this length.");
    }
  });

  it("Auto picks the sum of default holds", () => {
    expect(autoSeconds(items)).toBe(6);
  });

  it("tapping a greyed length shows the FR-7 suggestions, first pre-selected", () => {
    const rows = byId(items, "30").suggestions;
    expect(rows.map((row) => row.id)).toEqual(["fit", "reuse", "stretch"]);
    expect(rows[0].title).toBe("Fit to what you have");
    // Confirming the default applies suggestion 1 at the tapped length (Flow B).
    expect(applyChoice(byId(items, "30"), 0)).toEqual({ targetLength: 30, fitMode: "fit" });
    expect(applyChoice(byId(items, "30"), 2)).toEqual({ targetLength: 30, fitMode: "stretch" });
  });
});

describe("done-when: 10 mixed files (Stage 13 M6)", () => {
  const items = [photo, photo, photo, photo, photo, video(), video(), video(), video(), video()];

  it("shows the plain FR-4 list — no short options (FR-6 is for very little)", () => {
    expect(ids(items)).toEqual(["auto", "30", "60", "90", "120"]);
  });

  it("enables 30s and 60s, greys 1:30 and 2:00 as too little footage", () => {
    // Range is 15–65 s.
    expect(fittingRange(items)).toEqual({ minSec: 15, maxSec: 65, defaultSec: 30 });
    expect(byId(items, "30").enabled).toBe(true);
    expect(byId(items, "60").enabled).toBe(true);
    expect(byId(items, "90").enabled).toBe(false);
    expect(byId(items, "120").enabled).toBe(false);
    expect(byId(items, "90").direction).toBe("tooLittle");
    expect(byId(items, "120").note).toBe("Add more clips for this length.");
    expect(autoSeconds(items)).toBe(30);
  });

  it("a plain enabled pick builds with the default fit mode", () => {
    expect(applyChoice(byId(items, "60"), 0)).toEqual({
      targetLength: 60,
      fitMode: config.length.defaultFitMode,
    });
  });
});

describe("done-when: 80 videos (Stage 13 M6)", () => {
  const items = Array.from({ length: 80 }, () => video(10));

  it("greys the short lengths as too much footage and enables the long ones", () => {
    // Range is 80–640 s: 30s and 60s can't show the footage comfortably.
    expect(fittingRange(items)).toEqual({ minSec: 80, maxSec: 640, defaultSec: 240 });
    expect(ids(items)).toEqual(["auto", "30", "60", "90", "120"]);
    expect(byId(items, "30").direction).toBe("tooMuch");
    expect(byId(items, "30").note).toBe(
      "That's a lot of clips for 30 seconds. Try 1:30 or remove some.",
    );
    expect(byId(items, "60").note).toBe(
      "That's a lot of clips for 60 seconds. Try 1:30 or remove some.",
    );
    expect(byId(items, "60").direction).toBe("tooMuch");
    expect(byId(items, "90").enabled).toBe(true);
    expect(byId(items, "120").enabled).toBe(true);
    // Auto is always past the sum of defaults, capped by the 2:00 maximum.
    expect(autoSeconds(items)).toBe(config.length.maxSeconds);
  });

  it("tapping a short length shows the FR-8 suggestions, first pre-selected", () => {
    const rows = byId(items, "30").suggestions;
    expect(rows.map((row) => row.id)).toEqual(["best", "all", "longer"]);
    expect(rows[2].targetLength).toBe(90); // next enabled length above 30s
    expect(applyChoice(byId(items, "30"), 0)).toEqual({
      targetLength: 30,
      fitMode: config.length.defaultFitMode,
    });
    // Suggestion 3 switches to the longer length instead (Flow C).
    expect(applyChoice(byId(items, "30"), 2)).toEqual({
      targetLength: 90,
      fitMode: config.length.defaultFitMode,
    });
    // Suggestion 3 skips to the first enabled length, not just +30.
    expect(byId(items, "60").suggestions[2].targetLength).toBe(90);
  });
});

describe("edge cases", () => {
  it("every option greyed keeps Auto working (FR-6: Auto always works)", () => {
    const items = Array.from({ length: 200 }, () => video(10)); // min 200 s > 2:00
    for (const option of lengthOptions(items)) {
      if (option.id === "auto") expect(option.enabled).toBe(true);
      else expect(option.enabled).toBe(false);
    }
    expect(autoSeconds(items)).toBe(config.length.maxSeconds);
    // No longer length exists past 2:00, so FR-8 offers only best and all.
    expect(byId(items, "120").suggestions.map((row) => row.id)).toEqual(["best", "all"]);
    expect(byId(items, "120").note).toBe("That's a lot of clips for 120 seconds.");
  });

  it("a single photo is still very little footage (FR-6)", () => {
    expect(ids([photo])).toEqual(["auto", "10", "15", "30", "60", "90", "120"]);
    expect(byId([photo], "10").enabled).toBe(false); // max is 5 s
    expect(autoSeconds([photo])).toBe(3);
  });
});

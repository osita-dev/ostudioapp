/**
 * Text planner (P2-M9, addendum "Kinetic text and end card" / ER-12/13).
 * The done-when in unit form: words pop on beats FROM THE USER'S DETAILS,
 * energy scales the intensity, the end card holds title/CTA over the Outro —
 * and empty Details place NO text (nothing is invented). Plus the M8 rule
 * the planner must not break: it reads sections and the grid only, so the
 * slots a build produced are byte-identical with and without Details.
 */
import { describe, expect, it } from "vitest";
import { config } from "../src/config";
import { buildProject, type BuildInputs, type BuildMediaInput } from "../src/engine/build";
import { getRecipe } from "../src/engine/recipes";
import {
  endCardWindow,
  hasContent,
  planText,
  type SectionTiming,
  type TextPlanInputs,
} from "../src/engine/textPlan";
import type { Details } from "../src/engine/types";

/** The build.test fixture shape: photos, auto length, a fixed seed/now. */
const baseInputs = (media: BuildMediaInput[], over: Partial<BuildInputs> = {}): BuildInputs => ({
  media,
  length: { targetLength: "auto", fitMode: config.length.defaultFitMode },
  seed: 1,
  now: 1_700_000_000_000,
  projectId: "text-plan-fixture",
  ...over,
});

/** 110 BPM grid on a half-second beat, 0.5..12 (promo's fallback tempo). */
const grid = {
  bpm: 110,
  beatSec: 0.5,
  origin: 0,
  beats: Array.from({ length: 24 }, (_, index) => (index + 1) * 0.5),
  drops: [] as number[],
};

const sections: SectionTiming[] = [
  { role: "hook", start: 0, end: 1 },
  { role: "body", start: 1, end: 8 },
  { role: "outro", start: 8, end: 12 },
];

const promo = getRecipe("promo");
const fashion = getRecipe("fashion"); // kinetic off, end card off
const party = getRecipe("party"); // kinetic off, end card on

function plan(over: Partial<TextPlanInputs> = {}) {
  return planText({
    details: { title: "Big Summer Sale" },
    recipe: promo,
    energy: 55,
    grid,
    sections,
    duration: 12,
    seed: 1,
    ...over,
  });
}

describe("planText: nothing is invented (addendum ER-12)", () => {
  it("empty Details place no text — {} and whitespace both count as empty", () => {
    expect(plan({ details: {} })).toEqual([]);
    expect(plan({ details: { title: "   ", subtitle: "\t\n", cta: "" } })).toEqual([]);
    expect(hasContent({})).toBe(false);
    expect(hasContent({ title: "  " })).toBe(false);
    expect(hasContent({ logoMediaId: "logo-1" })).toBe(true); // logo is content, just not a word
  });

  it("no recipe = no plan, even with Details filled", () => {
    expect(plan({ recipe: null })).toEqual([]);
  });

  it("a recipe that allows neither kinetic text nor a card places nothing", () => {
    expect(
      plan({
        recipe: fashion,
        details: { title: "Launch day", subtitle: "Only Friday", cta: "Shop now" },
      }),
    ).toEqual([]);
  });

  it("logo-only Details carry no words (the logo is drawn by the layer, not planned)", () => {
    expect(plan({ details: { logoMediaId: "logo-1" } })).toEqual([]);
  });
});

describe("planText: words pop on beats from the user's Details", () => {
  const details: Details = {
    title: "Big Summer Sale",
    subtitle: "Fresh drops weekly",
    cta: "Shop now",
  };

  it("every word lands exactly on a beat and finishes before the end card", () => {
    const words = plan({ details }).filter((item) => item.id.startsWith("plan-word-"));
    expect(words.length).toBeGreaterThan(0);
    for (const word of words) {
      expect(grid.beats).toContain(word.start);
      expect(word.start).toBeGreaterThanOrEqual(config.text.kinetic.minStartSec);
      expect(word.start + word.duration).toBeLessThanOrEqual(8 + 1e-9); // card at 8
      expect(word.origin).toBe("plan");
      expect(word.animation.id).toBe("slide"); // energy 55 → middle tier
    }
    // Stride of the 55-energy tier: 2 beats between words.
    for (let i = 1; i < words.length; i += 1) {
      expect(words[i].start - words[i - 1].start).toBeCloseTo(2 * grid.beatSec, 9);
    }
  });

  it("words come from title AND subtitle AND cta, capped at maxWords", () => {
    const words = plan({ details }).filter((item) => item.id.startsWith("plan-word-"));
    expect(words.map((word) => word.text)).toEqual(
      ["Big", "Summer", "Sale", "Fresh", "drops", "weekly"].slice(
        0,
        config.text.kinetic.maxWords,
      ),
    );
    const long = plan({
      details: { title: "one two three four five six seven eight nine ten" },
    }).filter((item) => item.id.startsWith("plan-word-"));
    expect(long.length).toBe(config.text.kinetic.maxWords);
  });

  it("energy scales intensity — the tier picks animation and beat spacing", () => {
    const details2: Details = { title: "Loud words pop fast" };
    const high = plan({ details: details2, energy: 80 });
    const low = plan({ details: details2, energy: 15 });
    const highWords = high.filter((item) => item.id.startsWith("plan-word-"));
    const lowWords = low.filter((item) => item.id.startsWith("plan-word-"));
    expect(highWords[0].animation.id).toBe("pop");
    expect(highWords[1].start - highWords[0].start).toBeCloseTo(grid.beatSec, 9);
    expect(lowWords[0].animation.id).toBe("typewriter");
    expect(lowWords[1].start - lowWords[0].start).toBeCloseTo(4 * grid.beatSec, 9);
  });

  it("the same seed gives the byte-identical plan; another seed may shift it", () => {
    const once = plan({ seed: 7 });
    const twice = plan({ seed: 7 });
    expect(twice).toEqual(once);
    const seeds = [1, 2, 3, 4, 5, 6].map((seed) => JSON.stringify(plan({ seed })));
    expect(seeds.some((encoded) => encoded !== JSON.stringify(once))).toBe(true);
  });
});

describe("planText: the end card (title, call to action, logo window)", () => {
  it("holds title and CTA over the Outro, with the card's rows and animations", () => {
    const items = plan({ details: { title: "Big Summer Sale", cta: "Follow for more" } });
    const card = items.filter((item) => item.id.startsWith("plan-") && !item.id.startsWith("plan-word-"));
    expect(card.map((item) => item.id)).toEqual(["plan-title", "plan-cta"]);
    const [title, cta] = card;
    expect(title.start).toBe(8); // Outro start, inside maxSec of the end
    expect(title.duration).toBe(4);
    expect(title.text).toBe("Big Summer Sale");
    expect(title.animation.id).toBe(config.text.endCard.title.animation);
    expect(title.position).toEqual({ x: 0.5, y: config.text.endCard.title.y });
    expect(cta.text).toBe("Follow for more");
    expect(cta.animation.id).toBe(config.text.endCard.cta.animation);
    expect(cta.position.y).toBe(config.text.endCard.cta.y);
    expect(card.every((item) => item.origin === "plan")).toBe(true);
    // The subtitle is kinetic-only — the card holds exactly title + CTA.
    expect(card.some((item) => item.text.includes("Fresh"))).toBe(false);
  });

  it("a recipe with a card but no kinetic text gets the card alone", () => {
    const items = plan({ recipe: party, details: { title: "Grand opening", cta: "Come through" } });
    expect(items.every((item) => item.origin === "plan")).toBe(true);
    expect(items.some((item) => item.id.startsWith("plan-word-"))).toBe(false);
    expect(items.map((item) => item.id)).toEqual(["plan-title", "plan-cta"]);
  });

  it("no title and no CTA = no card items (subtitle words are kinetic only)", () => {
    const items = plan({ details: { subtitle: "Only kinetic words", logoMediaId: "l1" } });
    expect(items.length).toBeGreaterThan(0);
    expect(items.every((item) => item.id.startsWith("plan-word-"))).toBe(true);
  });
});

describe("endCardWindow", () => {
  it("uses the Outro section, capped at maxSec from the end", () => {
    expect(endCardWindow(sections, 12)).toEqual({ start: 8, end: 12 });
    // A long Outro shrinks to the card's maxSec (the card holds, then lets go).
    const long: SectionTiming[] = [{ role: "outro", start: 0, end: 30 }];
    expect(endCardWindow(long, 30)).toEqual({ start: 30 - config.text.endCard.maxSec, end: 30 });
  });

  it("falls back to the last fallbackSec when the plan has no sections", () => {
    expect(endCardWindow([], 10)).toEqual({ start: 10 - config.text.endCard.fallbackSec, end: 10 });
    expect(endCardWindow([], 0)).toBeNull(); // no timeline, no card
  });
});

describe("buildProject integration (Stage 09 step 6)", () => {
  const media: BuildMediaInput[] = ["p1", "p2", "p3", "p4"].map((id) => ({
    id,
    kind: "photo",
    duration: 0,
    width: 1080,
    height: 1920,
  }));
  const base: BuildInputs = baseInputs(media, { recipe: promo ?? undefined });

  it("Details ride through the build and come back as planned text", () => {
    const built = buildProject({
      ...base,
      details: { title: "Big Summer Sale", cta: "Shop now" },
    });
    expect(built.details).toEqual({ title: "Big Summer Sale", cta: "Shop now" });
    expect(built.text.length).toBeGreaterThan(0);
    expect(built.text.every((item) => item.origin === "plan")).toBe(true);
    // Same inputs, same seed → byte-identical plan (ids included).
    const again = buildProject({
      ...base,
      details: { title: "Big Summer Sale", cta: "Shop now" },
    });
    expect(again.text).toEqual(built.text);
  });

  it("without Details the build places no text at all", () => {
    const built = buildProject(base);
    expect(built.text).toEqual([]);
    expect(built.details).toEqual({});
  });

  it("Details never move a slot or the beat grid", () => {
    const plain = buildProject(base);
    const withDetails = buildProject({
      ...base,
      details: { title: "Big Summer Sale", subtitle: "Fresh drops", cta: "Shop now" },
    });
    expect(withDetails.slots).toEqual(plain.slots);
    expect(withDetails.sections).toEqual(plain.sections);
    expect(withDetails.hits).toEqual(plain.hits);
  });
});

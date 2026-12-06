/**
 * Text layer drawing (P2-M9): ONE function draws the words AND the end card
 * logo for preview and export (they both call it through the stage), so
 * these tests pin the render half of the done-when with a recording 2D
 * context — empty Details clear the canvas and draw NOTHING (nothing is
 * invented), an active item draws its string, and the logo draws only
 * inside the end card's window, only when the recipe allows the card, and
 * only when its bytes are decoded.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { config } from "../src/config";
import { buildSampleProject } from "../src/engine/sampleProject";
import type { Project, TextItem } from "../src/engine/types";
import { peekLogo, primeLogo, resetLogoCache } from "../src/render/logoCache";
import { drawTextLayer, endCardWindow, logoActive } from "../src/render/textLayer";

/** 4 photos × the 3 s photo hold = a 12 s timeline (fallback card window). */
const sampleMedia = ["p1", "p2", "p3", "p4"].map((id) => ({
  id,
  kind: "photo",
  duration: 0,
}));

/** A recording stand-in for CanvasRenderingContext2D (no DOM needed). */
function recordingContext() {
  const calls: { name: string; args: unknown[] }[] = [];
  const record =
    (name: string) =>
    (...args: unknown[]) => {
      calls.push({ name, args });
    };
  const ctx = {
    clearRect: record("clearRect"),
    save: record("save"),
    restore: record("restore"),
    translate: record("translate"),
    scale: record("scale"),
    strokeText: record("strokeText"),
    fillText: record("fillText"),
    drawImage: record("drawImage"),
  };
  return {
    ctx: ctx as unknown as CanvasRenderingContext2D,
    names: () => calls.map((call) => call.name),
    of: (name: string) => calls.filter((call) => call.name === name),
  };
}

const WIDTH = 1080;
const HEIGHT = 1920;

let project: Project;

beforeEach(() => {
  resetLogoCache();
  project = buildSampleProject(sampleMedia);
});

afterEach(() => {
  resetLogoCache();
});

describe("drawTextLayer: nothing is invented", () => {
  it("empty Details with no manual titles clear the canvas and draw nothing", () => {
    const rec = recordingContext();
    drawTextLayer(rec.ctx, project, 10, WIDTH, HEIGHT);
    expect(rec.names()).toEqual(["clearRect"]);
    expect(project.details).toEqual({});
    expect(project.text).toEqual([]);
  });

  it("an active text item draws its string; outside its window it does not", () => {
    const item: TextItem = {
      id: "t1",
      text: "Weekend reel",
      start: 0,
      duration: 2,
      animation: { id: "fade-up" },
      position: { x: 0.5, y: 0.5 },
      fontId: "modern",
      color: "#ffffff",
    };
    project.text = [item];

    const inside = recordingContext();
    drawTextLayer(inside.ctx, project, 1, WIDTH, HEIGHT);
    expect(inside.of("fillText").some((call) => call.args[0] === "Weekend reel")).toBe(true);

    const outside = recordingContext();
    drawTextLayer(outside.ctx, project, 3, WIDTH, HEIGHT);
    expect(outside.of("fillText")).toEqual([]);
    expect(outside.names()).toEqual(["clearRect"]);
  });
});

describe("the end card's logo", () => {
  const logo = { source: {} as CanvasImageSource, width: 100, height: 50 };

  beforeEach(() => {
    // Promo allows the card (resolved recipe gates logoActive like the planner).
    project.resolved = { recipeId: "promo", reason: "test" };
    project.details = { logoMediaId: "logo-1" };
    primeLogo("logo-1", logo);
  });

  it("has a fallback window over the last fallbackSec seconds (no sections)", () => {
    expect(endCardWindow(project)).toEqual({
      start: 12 - config.text.endCard.fallbackSec,
      end: 12,
    });
  });

  it("draws contained and centred inside the card's window, and not outside it", () => {
    const inside = recordingContext();
    drawTextLayer(inside.ctx, project, 10, WIDTH, HEIGHT);
    const draws = inside.of("drawImage");
    expect(draws.length).toBe(1);
    const [, x, y, width, height] = draws[0].args as [unknown, number, number, number, number];
    // Contain-fit: the box keeps the logo's ratio, centred horizontally.
    expect(width / height).toBeCloseTo(logo.width / logo.height, 6);
    expect(x + width / 2).toBeCloseTo(WIDTH / 2, 6);
    expect(height).toBeCloseTo(config.text.endCard.logo.heightRatio * HEIGHT, 6);
    expect(y + height / 2).toBeCloseTo(config.text.endCard.logo.y * HEIGHT, 6);

    const outside = recordingContext();
    drawTextLayer(outside.ctx, project, 1, WIDTH, HEIGHT);
    expect(outside.of("drawImage")).toEqual([]);
    expect(outside.names()).toEqual(["clearRect"]); // no text items either
  });

  it("logoActive: recipe gate, logo gate, window gate", () => {
    expect(logoActive(project, 10)).toBe(true);
    expect(logoActive(project, 1)).toBe(false); // before the window

    project.resolved = { recipeId: "fashion", reason: "test" }; // endCard: false
    expect(logoActive(project, 10)).toBe(false);

    project.resolved = { recipeId: "promo", reason: "test" };
    project.details = {}; // no logo
    expect(logoActive(project, 10)).toBe(false);

    project.resolved = null; // Phase 1 project — never planned a card
    project.details = { logoMediaId: "logo-1" };
    expect(logoActive(project, 10)).toBe(false);
  });

  it("a logo-only card draws the logo even with no text items at all", () => {
    const rec = recordingContext();
    drawTextLayer(rec.ctx, project, 10, WIDTH, HEIGHT);
    expect(rec.of("drawImage").length).toBe(1);
    expect(rec.of("fillText")).toEqual([]);
    expect(peekLogo("logo-1")).not.toBeNull();
  });

  it("before the decode lands the layer draws the text but no logo (no crash)", () => {
    resetLogoCache(); // primed bytes are gone; the load is still in flight
    const rec = recordingContext();
    drawTextLayer(rec.ctx, project, 10, WIDTH, HEIGHT);
    expect(rec.names()).toEqual(["clearRect"]);
    expect(logoActive(project, 10)).toBe(true); // the gate passes, the image just is not ready
  });
});

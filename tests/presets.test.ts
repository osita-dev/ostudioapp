import { describe, expect, it } from "vitest";
import { config } from "../src/config";
import { cameraNone, cameraPushIn } from "../src/presets/camera";
import { transitionCut, transitionFade, transitionWhip } from "../src/presets/transitions";
import { speedNormal } from "../src/presets/speed";
import { resolveCamera, resolveSpeed, resolveTransition } from "../src/presets/registry";

/**
 * Stage 12: every preset has a unit test. Stage 15: "output stays within
 * expected ranges over time and starts and ends cleanly."
 */
describe("presets: pure functions of time (Stage 10)", () => {
  it("camera none stays at identity for any time", () => {
    for (const t of [0, 1.5, 30]) {
      expect(cameraNone(t, {})).toEqual({ zoom: 1, offsetX: 0, offsetY: 0 });
    }
  });

  it("push-in starts at 1, grows to zoomTo, and clamps past the slot", () => {
    expect(cameraPushIn(0, { durationSec: 3, zoomTo: 1.2 }).zoom).toBeCloseTo(1, 10);
    expect(cameraPushIn(1.5, { durationSec: 3, zoomTo: 1.2 }).zoom).toBeCloseTo(1.1, 10);
    expect(cameraPushIn(3, { durationSec: 3, zoomTo: 1.2 }).zoom).toBeCloseTo(1.2, 10);
    expect(cameraPushIn(10, { durationSec: 3, zoomTo: 1.2 }).zoom).toBeCloseTo(1.2, 10);
    // no params: the default comes from config, never from a hidden literal
    expect(cameraPushIn(100, {}).zoom).toBeCloseTo(config.presets.pushInZoom, 10);
    expect(cameraPushIn(-5, { durationSec: 3, zoomTo: 1.2 }).zoom).toBeCloseTo(1, 10);
  });

  it("fade eases 0 to 1 over its duration and never leaves the range", () => {
    const params = { durationSec: 0.5 };
    expect(transitionFade.alpha(0, params)).toBe(0);
    expect(transitionFade.alpha(0.5, params)).toBe(1);
    expect(transitionFade.alpha(0.25, params)).toBeCloseTo(0.5, 10); // smoothstep midpoint
    for (let t = -1; t <= 2; t += 0.05) {
      const alpha = transitionFade.alpha(t, params);
      expect(alpha).toBeGreaterThanOrEqual(0);
      expect(alpha).toBeLessThanOrEqual(1);
    }
    expect(transitionFade.overlapSec({})).toBe(config.presets.fadeSec); // config default
  });

  it("cut has no overlap and shows the incoming slot at once", () => {
    expect(transitionCut.overlapSec({})).toBe(0);
    expect(transitionCut.alpha(0, {})).toBe(1);
  });

  it("whip snaps the incoming slot in over the middle of a short overlap (P2-M4)", () => {
    expect(transitionWhip.overlapSec({})).toBe(config.presets.whipSec);
    expect(transitionWhip.alpha(0, {})).toBe(0);
    expect(transitionWhip.alpha(config.presets.whipSec, {})).toBe(1);
    // holds the outgoing shot, then swaps fast: low early, high late, bounded
    expect(transitionWhip.alpha(0.1 * config.presets.whipSec, {})).toBeLessThan(0.05);
    expect(transitionWhip.alpha(0.5 * config.presets.whipSec, {})).toBeGreaterThan(0.45);
    for (let t = -0.2; t <= 1; t += 0.05) {
      const alpha = transitionWhip.alpha(t * config.presets.whipSec, {});
      expect(alpha).toBeGreaterThanOrEqual(0);
      expect(alpha).toBeLessThanOrEqual(1);
    }
  });

  it("speed normal is rate 1 at any time", () => {
    expect(speedNormal(0, {}).rate).toBe(1);
    expect(speedNormal(99, {}).rate).toBe(1);
  });

  it("the registry resolves every id the sample uses and rejects unknowns", () => {
    expect(resolveCamera("none")).toBe(cameraNone);
    expect(resolveCamera("push-in")).toBe(cameraPushIn);
    expect(resolveTransition("cut")).toBe(transitionCut);
    expect(resolveTransition("fade")).toBe(transitionFade);
    expect(resolveTransition("whip")).toBe(transitionWhip); // P2-M4
    expect(resolveSpeed("normal")).toBe(speedNormal);
    expect(resolveCamera("warp")).toBeNull();
    expect(resolveTransition("warp")).toBeNull();
    expect(resolveSpeed("warp")).toBeNull();
  });
});

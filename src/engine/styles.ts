/**
 * Style registry (M7, Stage 07 "Style examples" + Stage 10: "styles
 * reference [presets] by id"). Pure data: the one complete style Engine v1
 * ships with, assembled from config's numbers (Stage 16 tunes those).
 *
 * Only preset ids the renderer supports may appear in `allowed` — Stage 07's
 * full energetic look (snap zoom, flash and whip-pan transitions, glitch and
 * camera shake, whoosh and hit) grows in as those milestones land; effects,
 * sfx and look are empty until then. The selection rules over them (weighted
 * placement of heavy effects on beats and drops, the heavy-effect cap, the
 * transition->sfx map) are implemented anyway and proved against a synthetic
 * style in tests/build.test.ts.
 */
import { config } from "@/config";
import type { StylePreset } from "./types";

export const DEFAULT_STYLE_ID = "energetic";

const energetic: StylePreset = {
  id: "energetic",
  label: "Energetic",
  defaultBpm: config.defaultBpm.energetic, // no music: 120 BPM grid (Stage 07)
  beatsPerSlot: {
    normal: [config.styles.energetic.beatsPerSlotMin, config.styles.energetic.beatsPerSlotMax],
    onDrop: config.styles.energetic.beatsPerSlotOnDrop,
  },
  allowed: {
    camera: [{ id: "none" }, { id: "push-in" }, { id: "pull-out" }],
    effects: [], // glitch / camera shake arrive with the effects milestone
    transitions: [{ id: "cut" }, { id: "fade" }], // flash / whip-pan with it
    speed: [{ id: "normal" }, { id: "slow" }, { id: "fast" }],
    sfx: {}, // whoosh / hit files arrive with the sound milestone (M10)
  },
  look: [], // bright punchy grade renders with the look presets
  maxHeavyEffectRatio: config.styles.energetic.maxHeavyEffectRatio,
  heavyEffectIds: [],
};

const styles: Record<string, StylePreset> = {
  energetic,
};

/** Look up a style; unknown ids fall back to the default (Stage 10). */
export function getStyle(id: string): StylePreset {
  return styles[id] ?? (styles[DEFAULT_STYLE_ID] as StylePreset);
}

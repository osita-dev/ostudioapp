/**
 * Style registry (M7+M8, Stage 07 "Style examples" + Stage 10: "styles
 * reference [presets] by id"). Pure data: the styles Engine v1 ships, with
 * the pacing numbers from config (Stage 16 tunes those).
 *
 * Only preset ids the renderer supports may appear in `allowed` (Stage 14
 * rule 2). M12 filled the effects lists (shake/glitch for Energetic, grain/
 * vignette for Cinematic); P2-M5 filled `look` (the color grade the shared
 * stage renders - a recipe's own look wins, these lists are the fallback
 * for projects built without one). The sfx maps arrived with M10 (FR-23): each
 * transition points at one of audio/synth.ts's sound files, and the
 * builder derives Slot.sfx from it (Stage 08: "transition id -> sound
 * file"). The selection rules over them (weighted placement of heavy
 * effects on beats and drops, the heavy-effect cap, the transition->sfx
 * map) are implemented anyway and proved against a synthetic style in
 * tests/build.test.ts.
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
    // Stage 07 Energetic: "glitch and camera shake on drops" — both heavy,
    // so the builder's cap keeps them to maxHeavyEffectRatio of the slots
    // and the rest carry no effect.
    effects: [{ id: "shake" }, { id: "glitch" }],
    transitions: [{ id: "cut" }, { id: "fade" }, { id: "whip" }], // flash / whip-pan with it
    speed: [{ id: "normal" }, { id: "slow" }, { id: "fast" }],
    // Stage 07: Energetic ships "whoosh and hit sound effects" (FR-23).
    sfx: { cut: "hit.wav", fade: "whoosh.wav", whip: "whoosh.wav" },
  },
  look: [{ id: "punchy" }], // P2-M5: bright punchy grade (Stage 07 look)
  maxHeavyEffectRatio: config.styles.energetic.maxHeavyEffectRatio,
  heavyEffectIds: ["shake", "glitch"],
};

/**
 * Second style (M8, Stage 07 "Cinematic"): cuts every 4 beats at 70 BPM,
 * slow push-ins and slow motion on the strongest moments. Fade is the only
 * transition the renderer ships beyond cut today, so the list stays
 * renderable — dip, film grain, vignette, halation and the warm grade join
 * with their milestones.
 */
const cinematic: StylePreset = {
  id: "cinematic",
  label: "Cinematic",
  defaultBpm: config.defaultBpm.cinematic, // no music: 70 BPM grid (Stage 07)
  beatsPerSlot: {
    normal: [config.styles.cinematic.beatsPerSlotMin, config.styles.cinematic.beatsPerSlotMax],
    onDrop: config.styles.cinematic.beatsPerSlotOnDrop,
  },
  allowed: {
    camera: [{ id: "none" }, { id: "push-in" }, { id: "pull-out" }], // slow push-ins
    // Stage 07 Cinematic: "film grain, vignette, halation and glow" — grain
    // and vignette are the steady looks this renderer ships; both are light
    // so every slot may carry one (the heavy cap does not touch them).
    effects: [{ id: "grain" }, { id: "vignette" }],
    transitions: [{ id: "cut" }, { id: "fade" }], // dip transitions with it
    speed: [{ id: "normal" }, { id: "slow" }], // slow motion on strong moments
    // Stage 07: Cinematic ships "soft risers and impacts" (FR-23).
    sfx: { cut: "impact.wav", fade: "riser.wav" },
  },
  look: [{ id: "filmic" }], // P2-M5: warm filmic grade (Stage 07 look)
  maxHeavyEffectRatio: config.styles.cinematic.maxHeavyEffectRatio,
  heavyEffectIds: [],
};

const styles: Record<string, StylePreset> = {
  energetic,
  cinematic,
};

/** Every style the Style drawer offers (M8 Flow F), in display order. */
export function listStyles(): StylePreset[] {
  return Object.values(styles);
}

/** Look up a style; unknown ids fall back to the default (Stage 10). */
export function getStyle(id: string): StylePreset {
  return styles[id] ?? (styles[DEFAULT_STYLE_ID] as StylePreset);
}

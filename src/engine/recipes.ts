/**
 * The v1 recipe catalog (P2-M5, addendum Stage 05) as pure data. Eight
 * recipes, each with section rules (share, cut pattern, beats, hit density),
 * hit rules, a color-grade look, text/sound flags, flavors, a fallback BPM
 * and its defaults. The arc planner (engine/arc.ts) consumes `sections` and
 * `hits`; the builder consumes flavor, keepOrder and fallback BPM; the
 * shared stage renders `look` (presets/looks.ts).
 *
 * Every number is a DEFAULT starting value for config-level tuning in Stage
 * 16 (the addendum says so at the top of Stage 05). Share ranges are taken
 * at their midpoint by the planner (P2-M4 flag), so each recipe's midpoints
 * sum to 1.0. No RNG anywhere: same inputs give the same edit (ER-16).
 *
 * Auto picking (ER-2) runs from the build's own inputs - footage kinds,
 * clip lengths and the music's BPM - through the same first-match rule
 * list the length sheet's chips describe. `project.resolved` records what
 * ran and why at build time (P4: Auto re-resolves only on a full rebuild).
 */
import { config } from "@/config";
import type { BeatMap, HitType, Recipe } from "./types";

export type { Recipe };

/** media row the picker reads - a structural slice of BuildMediaInput. */
export interface PickMedia {
  kind: string; // "video" | "photo" (anything else is ignored by the hints)
  duration: number;
}

/** The hints Auto reads (addendum ER-2), derived once per build. */
export interface RecipeHints {
  total: number;
  photos: number;
  videos: number;
  /** Videos shorter than config.recipes.picker.shortClipSec. */
  shortVideos: number;
  photoShare: number;
  shortShare: number;
  /** Longest single video, seconds. */
  longestSec: number;
  /** Music BPM, null when there is no track. */
  bpm: number | null;
}

/** What Auto picked and the reason string stored on Project.resolved. */
export interface AutoPick {
  recipe: Recipe;
  reason: string;
}

const hits = (
  rows: Array<[HitType, number, string[], boolean]>,
): Recipe["hits"] =>
  rows.map(([type, weight, sfxIds, heavy]) => ({ type, weight, sfxIds, heavy }));

/**
 * Version 1 recipes (Stage 05), in the brief's display order - this is the
 * order the length sheet's chips draw. Section roles are the planner's
 * vocabulary (SectionRole); `label` is the display name the timeline
 * markers and chips show.
 */
const catalog: Recipe[] = [
  /* 1. Hype / Mad edit (Stage 05.1): burst hook, 4-2-1 build, beat cuts at
   * the drop, repeats Build+Peak from 45 s (P6 CONFIRMED), high contrast. */
  {
    id: "hype",
    label: "Hype",
    description: "Beat-synced mad edit that hits hard",
    flavors: [
      { id: "forte", label: "Forte", baseStyleId: "energetic" },
      { id: "lite", label: "Lite", baseStyleId: "energetic" },
    ],
    defaultEnergy: 80,
    // P2-M7 cut list: Tier-1 (bass) share of planned cuts in hard sections.
    cutRatio: [0.9, 0.1],
    // P2-M8: ER-11 velocity — Hype's hits list names velocity edits (line 116).
    velocity: true,
    musicRequired: true,
    fallbackBpm: 128, // Stage 05: "use a 128 BPM tempo grid" without a track
    keepOrderDefault: false,
    sections: [
      { role: "hook", label: "Hook", share: [0.03, 0.07], cutPattern: "burst", beatsPerCut: [1, 2], hitDensity: 0.8 },
      { role: "build", label: "Build", share: [0.23, 0.27], cutPattern: "accelerating", beatsPerCut: [1, 4], hitDensity: 0.6, repeatOnLong: true },
      { role: "peak", label: "Peak", share: [0.48, 0.52], cutPattern: "steady", beatsPerCut: [1, 1], hitDensity: 0.8, repeatOnLong: true },
      { role: "breathe", label: "Breathe", share: [0.08, 0.12], cutPattern: "hold-then-hit", beatsPerCut: [2, 6], hitDensity: 0.5 },
      { role: "outro", label: "Outro", share: [0.08, 0.12], cutPattern: "drop-cut", beatsPerCut: [2, 4], hitDensity: 0.6 },
    ],
    hits: hits([
      ["flash", 3, ["shutter.wav"], false],
      ["snap-zoom", 2, ["pop.wav"], false],
      ["zoom-punch", 3, ["hit.wav"], true],
      ["shake", 2, ["impact.wav"], true],
      ["glitch", 1, ["whoosh.wav"], false],
      ["freeze", 1, ["swell.wav"], false],
    ]),
    look: [{ id: "punchy" }],
    text: { kinetic: true, endCard: true },
    // Stage 05.1 sound: shutter on burst cuts (ER-10: the same shutter on
    // every burst cut = the hook's section sound), whoosh on whips and impact
    // on the drop stay the Energetic style's map, and the build carries a
    // riser through its accelerating cuts.
    sound: {
      sfxEnabled: true,
      crowdLevel: 0.2,
      sectionSfx: { hook: "shutter.wav", build: "riser.wav" },
    },
  },

  /* 2. Promo / Ad (Stage 05.2): headline hook, showcase body, proof
   * montage, call to action. Avoids glitch overload and heavy shake. */
  {
    id: "promo",
    label: "Promo",
    description: "Sell a product, service or event clearly",
    flavors: [
      { id: "bright", label: "Bright", baseStyleId: "energetic" },
      { id: "minimal", label: "Minimal", baseStyleId: "cinematic" },
    ],
    defaultEnergy: 55,
    // P2-M7 cut list: Tier-1 (bass) share of planned cuts in hard sections.
    cutRatio: [0.75, 0.25],
    musicRequired: false,
    fallbackBpm: 110,
    keepOrderDefault: false,
    sections: [
      { role: "hook", label: "Hook", share: [0.08, 0.12], cutPattern: "steady", beatsPerCut: [1, 2], hitDensity: 0.35 },
      { role: "body", label: "Body", share: [0.52, 0.58], cutPattern: "steady", beatsPerCut: [2, 4], hitDensity: 0.3 },
      { role: "peak", label: "Proof", share: [0.17, 0.23], cutPattern: "accelerating", beatsPerCut: [1, 2], hitDensity: 0.4 },
      { role: "outro", label: "Call to action", share: [0.12, 0.18], cutPattern: "hold-then-hit", beatsPerCut: [4, 8], hitDensity: 0.25 },
    ],
    hits: hits([
      ["flash", 3, ["pop.wav"], false],
      ["snap-zoom", 3, ["click.wav"], false],
      ["zoom-punch", 2, ["hit.wav"], false],
      ["freeze", 1, ["sting.wav"], false],
    ]),
    look: [{ id: "clean" }],
    text: { kinetic: true, endCard: true },
    // Stage 05.2 sound: "soft whoosh, click and pop, an end sting" — cuts
    // click, dissolves whoosh (the sting lands on the outro's freeze hit).
    sound: { sfxEnabled: true, crowdLevel: 0.2, sfx: { cut: "click.wav", fade: "whoosh.wav" } },
  },

  /* 3. Event Highlight (Stage 05.3): teaser, capture-order body, closing.
   * Capture order is the default (Stage 05.3 "capture order"). */
  {
    id: "event-highlight",
    label: "Event Highlight",
    description: "Church, sports, graduation or conference recap",
    flavors: [
      { id: "warm", label: "Warm", baseStyleId: "energetic" },
      { id: "gentle", label: "Gentle", baseStyleId: "cinematic" },
    ],
    defaultEnergy: 50,
    musicRequired: false,
    fallbackBpm: 100,
    keepOrderDefault: true,
    sections: [
      { role: "hook", label: "Hook", share: [0.08, 0.12], cutPattern: "accelerating", beatsPerCut: [1, 2], hitDensity: 0.3 },
      { role: "body", label: "Body", share: [0.72, 0.78], cutPattern: "steady", beatsPerCut: [2, 3], hitDensity: 0.2 },
      { role: "outro", label: "Closing", share: [0.13, 0.17], cutPattern: "hold-then-hit", beatsPerCut: [3, 6], hitDensity: 0.15 },
    ],
    hits: hits([
      ["flash", 2, ["shutter.wav"], false],
      ["snap-zoom", 2, ["pop.wav"], false],
      ["zoom-punch", 2, ["hit.wav"], false],
      ["freeze", 1, ["swell.wav"], false],
    ]),
    look: [{ id: "natural" }],
    text: { kinetic: false, endCard: true },
    // Stage 05.3 sound: "original audio matters, so music ducks under
    // cheers" — no transition override; crowdLevel keeps the room audible
    // (the ambience/duck UI is LATER). Cuts keep the style's own map.
    sound: { sfxEnabled: true, crowdLevel: 0.5 },
  },

  /* 4. Party / Celebration (Stage 05.4): smooth arrival, 2-beat party
   * cuts, one proper peak in the finale, warm outro. No harsh glitch, no
   * heavy shake; capture order by default. Flavors (P2-M6): Classic keeps
   * the energetic dance grid, Sweet is the softer celebration (cinematic
   * cut/fade only) — each flavor now reads differently in the build. */
  {
    id: "party",
    label: "Party",
    description: "Warm celebration - wedding, birthday, Lagos party",
    flavors: [
      { id: "classic", label: "Classic", baseStyleId: "energetic" },
      { id: "sweet", label: "Sweet", baseStyleId: "cinematic" },
    ],
    defaultEnergy: 60,
    // P2-M7 cut list: Tier-1 (bass) share of planned cuts in hard sections.
    cutRatio: [0.6, 0.4],
    musicRequired: false,
    fallbackBpm: 110,
    keepOrderDefault: true, // Stage 05.4: "Order: capture order by default"
    sections: [
      { role: "hook", label: "Arrival", share: [0.17, 0.23], cutPattern: "steady", beatsPerCut: [2, 4], hitDensity: 0.3 },
      { role: "body", label: "Celebration", share: [0.52, 0.58], cutPattern: "steady", beatsPerCut: [2, 2], hitDensity: 0.3 },
      { role: "peak", label: "Finale", share: [0.13, 0.17], cutPattern: "accelerating", beatsPerCut: [1, 2], hitDensity: 0.35 },
      { role: "outro", label: "Warm outro", share: [0.07, 0.13], cutPattern: "hold-then-hit", beatsPerCut: [3, 6], hitDensity: 0.25 },
    ],
    hits: hits([
      ["flash", 3, ["pop.wav"], false], // soft flashes, gentle punches only
      ["zoom-punch", 3, ["pop.wav"], false],
      ["snap-zoom", 2, ["whoosh.wav"], false],
      ["freeze", 1, ["swell.wav"], false],
    ]),
    look: [{ id: "warm" }],
    text: { kinetic: false, endCard: true },
    // Stage 05.4 sound: "light pops and whooshes, crowd kept audible" — the
    // recipe's own map replaces the style's hard hit on cuts.
    sound: { sfxEnabled: true, crowdLevel: 0.7, sfx: { cut: "pop.wav", fade: "whoosh.wav", whip: "whoosh.wav" } },
  },

  /* 5. Fashion / Lookbook (Stage 05.5): bold first look, beats with
   * freezes and slow motion, elegant outro. */
  {
    id: "fashion",
    label: "Fashion",
    description: "Style, outfits and model lookbook",
    flavors: [
      { id: "studio", label: "Studio", baseStyleId: "cinematic" },
      { id: "punch", label: "Punch", baseStyleId: "energetic" },
    ],
    defaultEnergy: 45,
    // P2-M7 cut list: Tier-1 (bass) share of planned cuts in hard sections.
    cutRatio: [0.7, 0.3],
    musicRequired: false,
    fallbackBpm: 105,
    keepOrderDefault: false,
    sections: [
      { role: "hook", label: "Hook", share: [0.08, 0.12], cutPattern: "steady", beatsPerCut: [1, 2], hitDensity: 0.3 },
      { role: "body", label: "Looks", share: [0.68, 0.72], cutPattern: "steady", beatsPerCut: [2, 4], hitDensity: 0.25 },
      { role: "outro", label: "Outro", share: [0.18, 0.22], cutPattern: "hold-then-hit", beatsPerCut: [3, 6], hitDensity: 0.15 },
    ],
    hits: hits([
      ["freeze", 4, ["swell.wav"], false], // freeze frames carry the recipe
      ["flash", 2, ["shutter.wav"], false], // camera shutter on the beat
      ["snap-zoom", 2, ["pop.wav"], false],
    ]),
    look: [{ id: "filmic" }],
    text: { kinetic: false, endCard: false },
    // Stage 05.5: "The camera shutter on each cut suits this recipe" — the
    // recipe's map puts the shutter on every cut for both flavors.
    sound: { sfxEnabled: true, crowdLevel: 0.1, sfx: { cut: "shutter.wav" } },
  },

  /* 6. Showcase (Stage 05.6): smooth presentation - long holds, very low
   * hits, no flashes, clean look, end card. */
  {
    id: "showcase",
    label: "Showcase",
    description: "Smooth product, real estate or place tour",
    flavors: [
      { id: "clean", label: "Clean", baseStyleId: "cinematic" },
      { id: "airy", label: "Airy", baseStyleId: "cinematic" },
    ],
    defaultEnergy: 30,
    musicRequired: false,
    fallbackBpm: 90,
    keepOrderDefault: true, // Stage 05.6: "Tour - in order"
    sections: [
      { role: "hook", label: "Intro", share: [0.13, 0.17], cutPattern: "steady", beatsPerCut: [3, 4], hitDensity: 0.08 },
      { role: "body", label: "Tour", share: [0.58, 0.62], cutPattern: "hold-then-hit", beatsPerCut: [5, 8], hitDensity: 0.06 },
      { role: "breathe", label: "Details", share: [0.13, 0.17], cutPattern: "steady", beatsPerCut: [2, 4], hitDensity: 0.08 },
      { role: "outro", label: "End card", share: [0.08, 0.12], cutPattern: "hold-then-hit", beatsPerCut: [4, 8], hitDensity: 0.1 },
    ],
    hits: hits([
      ["snap-zoom", 1, ["whoosh.wav"], false], // gentle moves only: no flash
      ["freeze", 1, ["swell.wav"], false],
    ]),
    look: [{ id: "clean" }],
    text: { kinetic: false, endCard: true },
    // Stage 05.6 sound: "soft ambience and light whooshes" — the style's
    // hard impact on cuts is too heavy for a smooth tour.
    sound: { sfxEnabled: true, crowdLevel: 0.1, sfx: { cut: "whoosh.wav", fade: "whoosh.wav" } },
  },

  /* 7. Cinematic / Travel story (Stage 05.7): slow opening, long-beat
   * build and peak (4-8 beats), resolve. Fades and dips; warm filmic. */
  {
    id: "cinematic",
    label: "Cinematic",
    description: "Movie-like travel story with a warm filmic grade",
    flavors: [
      { id: "film", label: "Film", baseStyleId: "cinematic" },
      { id: "dusk", label: "Dusk", baseStyleId: "cinematic" },
    ],
    defaultEnergy: 35,
    musicRequired: false,
    fallbackBpm: 70, // matches the Cinematic style grid (Stage 07)
    keepOrderDefault: false,
    sections: [
      { role: "hook", label: "Opening", share: [0.13, 0.17], cutPattern: "hold-then-hit", beatsPerCut: [6, 10], hitDensity: 0.1 },
      { role: "build", label: "Build", share: [0.31, 0.39], cutPattern: "steady", beatsPerCut: [3, 5], hitDensity: 0.2 },
      { role: "peak", label: "Peak", share: [0.27, 0.33], cutPattern: "steady", beatsPerCut: [4, 8], hitDensity: 0.3 },
      { role: "breathe", label: "Resolve", share: [0.17, 0.23], cutPattern: "hold-then-hit", beatsPerCut: [6, 12], hitDensity: 0.15 },
    ],
    hits: hits([
      ["zoom-punch", 2, ["hit.wav"], false], // sparse, soft on the moments
      ["flash", 1, ["shutter.wav"], false],
      ["freeze", 1, ["swell.wav"], false],
    ]),
    look: [{ id: "filmic" }],
    text: { kinetic: false, endCard: true },
    // Stage 05.7 sound: "risers and soft impacts" — the Cinematic style's
    // own map (cut = impact, fade = riser) already says exactly that, so no
    // recipe override.
    sound: { sfxEnabled: true, crowdLevel: 0.2 },
  },

  /* 8. Slideshow / Recap / Memories (Stage 05.8): photos hold 3-4 s with
   * gentle motion and light dissolves; warm look, hits low. */
  {
    id: "slideshow",
    label: "Slideshow",
    description: "Memories and photos with a warm look",
    flavors: [
      { id: "warm", label: "Warm", baseStyleId: "cinematic" },
      { id: "bright", label: "Bright", baseStyleId: "energetic" },
    ],
    defaultEnergy: 40,
    musicRequired: false,
    fallbackBpm: 100,
    keepOrderDefault: true, // memories read in capture order
    sections: [
      { role: "hook", label: "Intro", share: [0.1, 0.14], cutPattern: "steady", beatsPerCut: [2, 3], hitDensity: 0.15 },
      { role: "body", label: "Memories", share: [0.64, 0.72], cutPattern: "steady", beatsPerCut: [3, 4], hitDensity: 0.12 },
      { role: "outro", label: "Outro", share: [0.17, 0.23], cutPattern: "hold-then-hit", beatsPerCut: [3, 6], hitDensity: 0.1 },
    ],
    hits: hits([
      ["flash", 1, ["shutter.wav"], false],
      ["freeze", 1, ["swell.wav"], false],
    ]),
    look: [{ id: "warm" }],
    text: { kinetic: false, endCard: true },
    // Stage 05.8 gives Slideshow no sound line of its own; memories should
    // stay gentle (DEFAULT), so dissolves swell and cuts whoosh instead of
    // inheriting the Cinematic style's impact and riser.
    sound: { sfxEnabled: true, crowdLevel: 0.15, sfx: { cut: "whoosh.wav", fade: "swell.wav" } },
  },
];

const byId: Record<string, Recipe> = Object.fromEntries(
  catalog.map((recipe) => [recipe.id, recipe]),
);

/** Every v1 recipe in display order (the length sheet's chip order). */
export function listRecipes(): Recipe[] {
  return [...catalog];
}

/** Look up one recipe; unknown ids return null (callers fall back). */
export function getRecipe(id: string): Recipe | null {
  return byId[id] ?? null;
}

/** The hints Auto reads, derived once from the build's own inputs. */
export function recipeHints(
  media: readonly PickMedia[],
  beatMap: BeatMap | null,
): RecipeHints {
  const picker = config.recipes.picker;
  let photos = 0;
  let videos = 0;
  let shortVideos = 0;
  let longestSec = 0;
  for (const item of media) {
    if (item.kind === "photo") {
      photos += 1;
    } else if (item.kind === "video") {
      videos += 1;
      if (item.duration < picker.shortClipSec) shortVideos += 1;
      if (item.duration > longestSec) longestSec = item.duration;
    }
    // other kinds (audio) never build and never hint
  }
  const total = photos + videos;
  return {
    total,
    photos,
    videos,
    shortVideos,
    photoShare: total > 0 ? photos / total : 0,
    shortShare: videos > 0 ? shortVideos / videos : 0,
    longestSec,
    bpm: beatMap?.bpm ?? null,
  };
}

/**
 * Auto picks a recipe from the footage and music hints (ER-2, all DEFAULT):
 * first match wins, the rules in the order the addendum lists them. Empty
 * media returns null so a no-footage build stays recipe-less (Flow J).
 */
export function autoPick(
  media: readonly PickMedia[],
  beatMap: BeatMap | null,
): AutoPick | null {
  const hints = recipeHints(media, beatMap);
  if (hints.total === 0) return null;
  const picker = config.recipes.picker;
  const take = (id: string, reason: string): AutoPick => {
    const recipe = byId[id];
    if (!recipe) throw new Error(`recipe catalog missing ${id}`);
    return { recipe, reason };
  };
  if (hints.photoShare >= picker.photoShare) return take("slideshow", "mostly photos");
  if (hints.videos === 1 && hints.longestSec >= picker.oneClipSec) {
    return take("event-highlight", "one long clip");
  }
  if (
    hints.bpm !== null &&
    hints.bpm >= picker.fastBpm &&
    hints.videos > 0 &&
    hints.shortShare >= picker.shortShare
  ) {
    return take("hype", "fast music");
  }
  if (hints.bpm !== null && hints.bpm <= picker.calmBpm) {
    return take("cinematic", "calm music");
  }
  return take("party", "default");
}

/**
 * Text planner (P2-M9, addendum Stage 09 step 6 / Stage 10 engine list,
 * "Kinetic text and end card"): turns the user's Details sheet into
 * TextItems the shared text layer already draws for preview and export.
 *
 * The rules, exactly as the addendum states them (ER-12/13):
 * - Words come from the user's Details ONLY (title, subtitle, call to
 *   action). If Details are empty, no text is placed — nothing is invented.
 * - Kinetic words pop on beats with the existing animation presets (pop,
 *   slide, typewriter); Energy scales the intensity by picking how tightly
 *   words follow the grid (config.text.kinetic.tiers).
 * - The end card holds title, call to action and logo over the recipe's
 *   Outro. The card's WINDOW is returned here too so the renderer draws the
 *   logo on exactly the same span the words were planned for.
 *
 * Everything is pure and seeded: the same inputs (details, recipe, energy,
 * grid, sections, duration, seed) always give the byte-identical plan, so a
 * rebuild re-derives the same words (the timing jitter is one seeded pick).
 * The planner only reads sections and the beat grid — it never touches
 * slots, so it cannot move the cut list (M8's grid rule stays intact).
 */
import { config } from "@/config";
import { createRng } from "./random";
import type { Details, Recipe, SectionRole, TextItem } from "./types";

const EPS = 1e-6;

/** The slice of the build's BeatGrid the planner reads (structurally BeatGrid). */
export interface GridTiming {
  /** Seconds per beat — the stride every word snaps to. */
  beatSec: number;
  /** The grid points inside [0, target]. */
  beats: readonly number[];
}

/** One energy tier from config.text.kinetic (explicit shape: the config is literal-typed). */
interface KineticTier {
  minEnergy: number;
  beatsPerWord: number;
  durationBeats: number;
  animation: string;
}

/** The section timings the arc produces (stored `Section` and `PlannedSection` both fit). */
export interface SectionTiming {
  role: SectionRole;
  start: number;
  end: number;
}

/** The span the end card holds for (start inclusive, end exclusive). */
export interface EndCardWindow {
  start: number;
  end: number;
}

export interface TextPlanInputs {
  details: Details;
  /** The resolved recipe; null/absent (Phase 1 build) = no planning at all. */
  recipe: Recipe | null;
  /** Energy 0..100 (P3); picks the kinetic tier. */
  energy: number;
  grid: GridTiming;
  sections: readonly SectionTiming[];
  /** Timeline seconds the build planned against (the target length). */
  duration: number;
  seed: number;
}

/** True when the Details sheet carries anything at all (whitespace counts as empty). */
export function hasContent(details: Details): boolean {
  return Boolean(
    (details.title && details.title.trim()) ||
      (details.subtitle && details.subtitle.trim()) ||
      (details.cta && details.cta.trim()) ||
      details.logoMediaId,
  );
}

/**
 * The end card's window: the recipe's Outro section (last one, capped to
 * `config.text.endCard.maxSec` so a long Outro is not all card), or the
 * last `fallbackSec` seconds when the plan has no sections. Null when the
 * card is switched off in config or the timeline has no time to hold one.
 * Shared by the planner (where items are placed) and the text layer (where
 * the logo is drawn) — one rule, one window.
 */
export function endCardWindow(
  sections: readonly SectionTiming[],
  duration: number,
): EndCardWindow | null {
  const { enabled, maxSec, fallbackSec } = config.text.endCard;
  if (!enabled || !(duration > EPS)) return null;
  const outro = [...sections].reverse().find((section) => section.role === "outro");
  const start = Math.max(outro ? outro.start : duration - fallbackSec, duration - maxSec);
  const clamped = Math.min(Math.max(start, 0), duration);
  if (duration - clamped < EPS) return null;
  return { start: clamped, end: duration };
}

/** The tier this Energy plays at (tiers are ascending; the last match wins). */
function tierFor(energy: number): KineticTier {
  const tiers: readonly KineticTier[] = config.text.kinetic.tiers;
  let chosen = tiers[0];
  for (const tier of tiers) {
    if (energy >= tier.minEnergy) chosen = tier;
  }
  return chosen;
}

/**
 * Place every text item for this build. Returns [] for empty Details, for
 * a project without a recipe, and for Details whose recipe allows neither
 * kinetic text nor an end card — the done-when's "nothing is invented".
 */
export function planText(inputs: TextPlanInputs): TextItem[] {
  const { details, recipe, energy, grid, sections, duration, seed } = inputs;
  if (!recipe || !hasContent(details)) return [];

  const words = [details.title, details.subtitle, details.cta]
    .flatMap((part) => (part ?? "").split(/\s+/))
    .filter((word) => word.length > 0)
    .slice(0, config.text.kinetic.maxWords);

  const card = recipe.text.endCard ? endCardWindow(sections, duration) : null;
  const items: TextItem[] = [];

  // --- Kinetic words on the beat grid (recipe allow + config switch) ---
  const beatSec = grid.beatSec;
  if (
    recipe.text.kinetic &&
    config.text.kinetic.enabled &&
    words.length > 0 &&
    beatSec > EPS &&
    grid.beats.length > 0
  ) {
    const tier = tierFor(energy);
    const span = tier.durationBeats * beatSec;
    const horizon = card ? card.start : duration;
    // Beats early enough for `minStartSec` and late enough that the word
    // finishes before the card takes the screen (never overlap the outro).
    const candidates = grid.beats.filter(
      (beat) =>
        beat >= config.text.kinetic.minStartSec - EPS && beat + span <= horizon + EPS,
    );
    if (candidates.length > 0) {
      // One seeded pick: which beat of the tier's stride the first word uses.
      const rng = createRng(seed);
      const stride = Math.max(1, tier.beatsPerWord);
      const first = Math.min(Math.floor(rng() * stride), candidates.length - 1);
      for (let index = 0; index < words.length; index += 1) {
        const at = first + index * stride;
        if (at >= candidates.length) break;
        items.push({
          id: `plan-word-${index}`,
          text: words[index],
          start: candidates[at],
          duration: span,
          animation: { id: tier.animation },
          position: { ...config.text.kinetic.position },
          fontId: config.text.defaults.fontId,
          color: config.text.defaults.color,
          origin: "plan",
        });
      }
    }
  }

  // --- The end card (title + call to action; the logo is drawn by the
  // layer over this same window, see render/textLayer.ts logoActive) ---
  if (card) {
    const span = card.end - card.start;
    const row = (id: string, text: string, y: number, animation: string): TextItem => ({
      id,
      text,
      start: card.start,
      duration: span,
      animation: { id: animation },
      position: { x: 0.5, y },
      fontId: config.text.defaults.fontId,
      color: config.text.defaults.color,
      origin: "plan",
    });
    const title = details.title?.trim();
    const cta = details.cta?.trim();
    if (title) items.push(row("plan-title", title, config.text.endCard.title.y, config.text.endCard.title.animation));
    if (cta) items.push(row("plan-cta", cta, config.text.endCard.cta.y, config.text.endCard.cta.animation));
    // The subtitle is deliberately kinetic-only: the addendum names the
    // card as "title, call to action and logo" (DEFAULT, flagged).
  }

  return items;
}

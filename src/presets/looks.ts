/**
 * Look presets (P2-M5, addendum Stage 05 "Look"): the color-grade layer the
 * audit found missing (both styles' `look` lists were empty and unrendered).
 * A look is a steady grade - constant for the whole video, like grain and
 * vignette (timeInSlot is accepted only to keep the preset shape uniform
 * with presets/effects.ts and ignored).
 *
 * `projectLook` is the one resolver preview and export share: the resolved
 * recipe's look wins (Stage 05 grades each recipe), and the style's own
 * look list is the fallback for projects built without a recipe (P2-M5
 * flag: a flavor does not alter the look yet). The grade feeds one GLSL
 * pass in render/stage.ts, so preview and export match by construction
 * (Stage 15).
 */
import { config } from "@/config";
import { getRecipe } from "@/engine/recipes";
import { getStyle } from "@/engine/styles";
import type { PresetRef, Project } from "@/engine/types";

/** One grade's four knobs (config.looks), all finite. */
export interface GradeValues {
  saturate: number;
  contrast: number;
  warmth: number;
  desaturate: number;
}

/** Same preset shape as the effects: a pure function (of time, unused). */
export type LookFn = (
  timeInSlot: number,
  params: Record<string, number>,
) => GradeValues;

const gradeOf = (key: keyof typeof config.looks): LookFn => {
  return (timeInSlot, params) => {
    void timeInSlot; // a steady look: the grade is constant over the video
    const base = config.looks[key];
    return {
      saturate: params.saturate ?? base.saturate,
      contrast: params.contrast ?? base.contrast,
      warmth: params.warmth ?? base.warmth,
      desaturate: params.desaturate ?? base.desaturate,
    };
  };
};

export const punchyLook = gradeOf("punchy");
export const warmLook = gradeOf("warm");
export const cleanLook = gradeOf("clean");
export const naturalLook = gradeOf("natural");
export const filmicLook = gradeOf("filmic");

/**
 * The grade this project renders with: the resolved recipe's first look
 * (what actually ran, P4), else the style's (Phase 1 projects and no-recipe
 * builds), else null - and the stage simply skips the filter.
 */
export function projectLook(project: Project): PresetRef | null {
  const recipe = project.resolved ? getRecipe(project.resolved.recipeId) : null;
  const ref =
    recipe && recipe.look.length > 0 ? recipe.look[0] : getStyle(project.style).look[0];
  return ref ?? null;
}

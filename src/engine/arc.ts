/**
 * Arc planner (P2-M4, addendum Stage 07 "Arc planner": "given the length,
 * recipe, flavor, energy, beat map and analysis, produce a list of sections
 * with start, end, cut pattern and hit density").
 *
 * Pure and seeded-free: recipe shares -> seconds -> P6 floors with
 * re-normalization -> drop alignment (Peak starts on the drop) -> grid
 * snapping -> Energy scaling of beat ranges and densities. Same inputs
 * always give the same plan (done-when: determinism test).
 *
 * Consumers: the slot builder reads sections for pacing and forced
 * boundary cuts; the hit planner reads density; the timeline markers read
 * start/end/role. `label` is carried for UI (P1: labels live on recipe
 * rules, not on the stored Section).
 */
import { config } from "@/config";
import { r6 } from "./build";
import type { BeatGrid } from "./build";
import type { CutPattern, Recipe, SectionRule, SectionRole } from "./types";

const EPS = 1e-6;

/** One planned section: the stored Section fields plus the driving rule's plan. */
export interface PlannedSection {
  role: SectionRole;
  label: string;
  start: number;
  end: number;
  cutPattern: CutPattern;
  /** Energy-scaled beats-per-cut bounds; [0] is also the shortest cut. */
  beatsPerCut: [number, number];
  /** Energy-scaled sequential pattern value (accelerating/hold use it). */
  beatScale: number;
  /** Energy-scaled share of cuts carrying a hit, clamped by contrast. */
  hitDensity: number;
}

export interface ArcPlan {
  sections: PlannedSection[];
  /** The drop Peak aligns to, or null (no music / no detection). */
  drop: number | null;
}

export interface ArcInput {
  recipe: Recipe;
  duration: number;
  energy: number;
  drop?: number | null;
  grid: BeatGrid;
}

function lerp(at0: number, at100: number, energy: number): number {
  const t = Math.min(Math.max(energy, 0), 100) / 100;
  return at0 + (at100 - at0) * t;
}

function clamp(value: number, lo: number, hi: number): number {
  return Math.min(Math.max(value, lo), hi);
}

/**
 * Stage 07 + P6: expand repeat-on-long runs (long videos get Build and Peak
 * again - `repeatExtra` extra passes, so the pair runs twice total with the
 * default of 1). Single pass over the recipe's rules; inserted copies are
 * never re-expanded.
 */
function expandRules(rules: readonly SectionRule[], duration: number): SectionRule[] {
  if (duration < config.planner.arc.repeatMinSec - EPS) return [...rules];
  const out: SectionRule[] = [];
  let i = 0;
  while (i < rules.length) {
    const rule = rules[i] as SectionRule;
    if (rule.repeatOnLong) {
      const run: SectionRule[] = [];
      while (i < rules.length && (rules[i] as SectionRule).repeatOnLong) {
        run.push(rules[i] as SectionRule);
        i += 1;
      }
      out.push(...run);
      for (let pass = 0; pass < config.planner.arc.repeatExtra; pass += 1) out.push(...run);
    } else {
      out.push(rule);
      i += 1;
    }
  }
  return out;
}

/**
 * P6: clamp every section to its floor, then re-normalize so the parts still
 * sum to the whole - growing stretches the above-floor parts proportionally,
 * shrinking eats only the slack above the floors. Bounded iteration (it
 * converges; the break guards a pathological all-at-floor recipe).
 */
function floorsAndRenorm(seconds: number[], floors: number[], duration: number): number[] {
  const out = seconds.map((s, i) => Math.max(s, floors[i] as number));
  for (let iter = 0; iter < 32; iter += 1) {
    const sum = out.reduce((acc, v) => acc + v, 0);
    const diff = duration - sum;
    if (Math.abs(diff) < EPS) break;
    if (diff > 0) {
      for (let i = 0; i < out.length; i += 1) out[i] = (out[i] as number) * ((sum + diff) / sum);
    } else {
      let slack = 0;
      for (let i = 0; i < out.length; i += 1) slack += (out[i] as number) - (floors[i] as number);
      if (slack <= EPS || slack < -diff - EPS) {
        // Not enough above-floor slack (sum of floors > duration): shrink
        // everything proportionally instead — every section stays positive
        // and they still tile the total; floors are best-effort from there.
        const k = (sum + diff) / sum;
        for (let i = 0; i < out.length; i += 1) out[i] = (out[i] as number) * k;
        continue;
      }
      for (let i = 0; i < out.length; i += 1) {
        const above = (out[i] as number) - (floors[i] as number);
        out[i] = (out[i] as number) + diff * (above / slack);
      }
    }
  }
  return out.map((v) => r6(Math.max(v, 0)));
}

/** Nearest grid beat to `t`, or `t` itself when the grid is empty. */
function nearestBeat(grid: BeatGrid, t: number): number {
  if (grid.beats.length === 0) return t;
  let best = t;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const b of grid.beats) {
    const d = Math.abs(b - t);
    if (d < bestDist - EPS) {
      best = b;
      bestDist = d;
    }
  }
  return best;
}

/**
 * Plan the sections (Stage 07). Deterministic: no RNG anywhere - share
 * midpoints, floors, drop alignment and grid snapping decide everything.
 */
export function planArc(input: ArcInput): ArcPlan {
  const { recipe, duration, grid } = input;
  const drop = input.drop ?? null;
  const cfg = config.planner.arc;
  const energy = input.energy;
  const beatScale = r6(lerp(cfg.energyBeatsAt0, cfg.energyBeatsAt100, energy));
  const densityScale = lerp(cfg.energyDensityAt0, cfg.energyDensityAt100, energy);
  const contrastCeil = 1 - config.planner.hits.minNoHitShare;

  const rules = expandRules(recipe.sections, duration);
  const floors = rules.map((rule) => Math.max(rule.minSec ?? cfg.floorSec, 0));
  const nominal = rules.map((rule) => r6(((rule.share[0] + rule.share[1]) / 2) * duration));
  let seconds = floorsAndRenorm(nominal, floors, duration);

  // Drop alignment (Stage 07): "if a drop exists, the Peak starts on it."
  if (drop != null) {
    const peakIndex = rules.findIndex((rule) => rule.role === "peak");
    if (peakIndex > 0) {
      const floorPre = floors.slice(0, peakIndex).reduce((a, b) => a + b, 0);
      const floorPost = floors.slice(peakIndex).reduce((a, b) => a + b, 0);
      const target = clamp(drop, floorPre, duration - floorPost);
      const preNom = seconds.slice(0, peakIndex).reduce((a, b) => a + b, 0);
      const postNom = seconds.slice(peakIndex).reduce((a, b) => a + b, 0);
      if (preNom > EPS && postNom > EPS && duration > floorPre + floorPost + EPS) {
        // Scale both sides to their targets, then re-pinch the Peak boundary
        // exactly onto the drop by eating/adding only from above-floor slack.
        const scaled: number[] = [];
        for (let i = 0; i < seconds.length; i += 1) {
          scaled.push(i < peakIndex ? (seconds[i] as number) * (target / preNom) : (seconds[i] as number) * ((duration - target) / postNom));
        }
        seconds = floorsAndRenormPinched(scaled, floors, duration, peakIndex, target);
      }
    }
  }

  // Boundaries: cumulative, drop-pinned, snapped to grid beats monotonically.
  const bounds: number[] = [0];
  let acc = 0;
  for (let i = 0; i < seconds.length; i += 1) {
    acc = r6(acc + (seconds[i] as number));
    bounds.push(i === seconds.length - 1 ? r6(duration) : acc);
  }
  const dropPeakIndex = drop != null ? rules.findIndex((r) => r.role === "peak") : -1;
  for (let i = 1; i < bounds.length - 1; i += 1) {
    if (i === dropPeakIndex && drop != null) continue; // Peak start IS the drop
    const snapped = r6(nearestBeat(grid, bounds[i] as number));
    const prev = bounds[i - 1] as number;
    if (snapped > prev + EPS) bounds[i] = snapped; // never invert; keep order
  }

  const sections: PlannedSection[] = rules.map((rule, i) => {
    const start = bounds[i] as number;
    const end = bounds[i + 1] as number;
    return {
      role: rule.role,
      label: rule.label,
      start,
      end,
      cutPattern: rule.cutPattern,
      beatsPerCut: [
        r6(Math.max(1, rule.beatsPerCut[0] * beatScale)),
        r6(Math.max(rule.beatsPerCut[0] * beatScale, rule.beatsPerCut[1] * beatScale)),
      ],
      beatScale,
      hitDensity: r6(clamp(rule.hitDensity * densityScale, 0, contrastCeil)),
    };
  });

  return { sections, drop: drop != null ? r6(drop) : null };
}

/**
 * Like floorsAndRenorm, but the boundary at `pinIndex` must land exactly on
 * `pin`: the head side absorbs its share of the correction purely from
 * above-floor slack, so the tail side keeps its scaled proportions.
 */
function floorsAndRenormPinched(
  seconds: number[],
  floors: number[],
  duration: number,
  pinIndex: number,
  pin: number,
): number[] {
  const out = [...seconds];
  for (let iter = 0; iter < 32; iter += 1) {
    const head = out.slice(0, pinIndex);
    const tail = out.slice(pinIndex);
    const headSum = head.reduce((a, b) => a + b, 0);
    const tailSum = tail.reduce((a, b) => a + b, 0);
    const headFloor = floors.slice(0, pinIndex).reduce((a, b) => a + b, 0);
    const tailFloor = floors.slice(pinIndex).reduce((a, b) => a + b, 0);
    let changed = false;
    if (Math.abs(headSum - pin) > EPS) {
      const slack = headSum - headFloor;
      if (slack > EPS) {
        const k = (pin - headFloor) / slack;
        for (let i = 0; i < pinIndex; i += 1) {
          out[i] = r6(headFloor + ((head[i] as number) - (floors[i] as number)) * k);
        }
        changed = true;
      }
    }
    if (Math.abs(tailSum - (duration - pin)) > EPS) {
      const slack = tailSum - tailFloor;
      if (slack > EPS) {
        const k = (duration - pin - tailFloor) / slack;
        for (let i = pinIndex; i < out.length; i += 1) {
          out[i] = r6(tailFloor + ((out[i] as number) - (floors[i] as number)) * k);
        }
        changed = true;
      }
    }
    // Rounding dust goes on the first part of each side.
    const h = out.slice(0, pinIndex).reduce((a, b) => a + b, 0);
    if (pinIndex > 0 && Math.abs(h - pin) > EPS) out[0] = r6((out[0] as number) + (pin - h));
    const t = out.slice(pinIndex).reduce((a, b) => a + b, 0);
    if (out.length > pinIndex && Math.abs(t - (duration - pin)) > EPS) {
      out[pinIndex] = r6((out[pinIndex] as number) + (duration - pin - t));
    }
    if (!changed) break;
  }
  return out;
}

/** The section containing `t` (start-inclusive, end-exclusive), or null. */
export function sectionAt(sections: readonly PlannedSection[], t: number): PlannedSection | null {
  for (const section of sections) {
    if (t >= section.start - EPS && t < section.end - EPS) return section;
  }
  const last = sections[sections.length - 1];
  return last && t < last.end + EPS ? last : null;
}

/** The stored `Section[]` slice of a plan (labels stay on the recipe). */
export function storedSections(plan: ArcPlan): { role: SectionRole; start: number; end: number }[] {
  return plan.sections.map((s) => ({ role: s.role, start: s.start, end: s.end }));
}

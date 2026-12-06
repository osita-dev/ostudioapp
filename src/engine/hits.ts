/**
 * Hit planner (P2-M4, addendum Stage 09 step 5: "the hit planner places hits
 * on beats by role and density, then attaches sound accents").
 *
 * Inputs are the arc plan's sections (density per section), the built slot
 * boundaries (candidate cuts), the beat grid and the drop. Rules, all from
 * Stage 07 and all seeded:
 *
 * - Hook: the first hit lands within config.planner.hits.hookFirstHitSec
 *   (about 2 seconds) - first cut in the window, else the first beat.
 * - Drop: flash + zoom punch exactly on the drop, one impact sound between
 *   them (the second visual is deliberately silent: `sfxId: ""` means "no
 *   accent", so the drop lands as one impact, not two).
 * - Contrast: every section's target is capped so at least
 *   config.planner.hits.minNoHitShare of its cuts stay hit-free, and
 *   densities are already Energy-scaled and clamped by the arc.
 * - No repetition: never the same hit type twice in a row - the next type
 *   is weighted-picked excluding the previous one (a forced drop pair may
 *   re-pick its neighbor instead).
 * - Accents: a rule's seeded sfxIds pick, else the type's default
 *   (config.hits.sfx, P2-M3) - every placed hit carries its sound.
 */
import { config } from "@/config";
import { createRng, weightedPick, type Rng } from "./random";
import { r6 } from "./build";
import type { BeatGrid } from "./build";
import type { Hit, HitRule, HitType, Recipe, Slot } from "./types";
import type { PlannedSection } from "./arc";

const EPS = 1e-6;

export interface HitPlanInput {
  recipe: Recipe;
  sections: readonly PlannedSection[];
  slots: readonly Slot[];
  grid: BeatGrid;
  drop?: number | null;
  energy: number;
  seed: number;
  /**
   * P2-M7: slot starts that begin on an onset-derived cut (cutTiers). Tier 1
   * = bass hit -> heavy rules only, Tier 2 -> light rules only, and an empty
   * filtered pool means no hit there. Forced hits (drop composition, hook
   * window) are exempt; grid/burst slots carry no tier and keep the usual
   * behavior. Absent for every pre-P2-M7 build.
   */
  onsetTiers?: ReadonlyMap<number, 1 | 2>;
}

interface Pending {
  time: number;
  rule: HitRule;
  forced: boolean;
  silent: boolean; // explicit no-accent (the drop's second visual)
  sfxId?: string; // explicit accent override (the drop's impact)
}

function sampleTimes(times: readonly number[], count: number, rng: Rng): number[] {
  const pool = [...times];
  const out: number[] = [];
  const n = Math.min(count, pool.length);
  for (let i = 0; i < n; i += 1) {
    const j = i + Math.floor(rng() * (pool.length - i));
    const tmp = pool[i] as number;
    pool[i] = pool[j] as number;
    pool[j] = tmp;
    out.push(pool[i] as number);
  }
  return out.sort((a, b) => a - b);
}

function lerp(at0: number, at100: number, energy: number): number {
  const t = Math.min(Math.max(energy, 0), 100) / 100;
  return at0 + (at100 - at0) * t;
}

function pickType(
  rules: readonly HitRule[],
  rng: Rng,
  exclude: HitType | null,
): HitRule | null {
  const pool = exclude == null ? [...rules] : rules.filter((r) => r.type !== exclude);
  const list = pool.length > 0 ? pool : [...rules];
  if (list.length === 0) return null;
  return weightedPick(rng, list, (r) => Math.max(r.weight, EPS));
}

/**
 * Plan every hit for one build. Deterministic for the same inputs: selection
 * is a seeded partial shuffle and type choice a seeded weighted pick, both
 * over stable orders (section order, then time).
 */
export function planHits(input: HitPlanInput): Hit[] {
  const { recipe, sections, slots, grid, energy } = input;
  const drop = input.drop ?? null;
  if (recipe.hits.length === 0 || sections.length === 0) return [];

  const rng = createRng((input.seed ^ 0x51ed) >>> 0);
  const cfg = config.planner.hits;
  const intensity = r6(lerp(cfg.energyIntensityAt0, cfg.energyIntensityAt100, energy));

  // P2-M7 tier constraints: slots starting on an onset cut only take rules
  // that fit the onset's tier (tolerant match — placement accumulates six-
  // decimal durations, so a slot start can drift under 1e-3 from the cut).
  const tiers = input.onsetTiers ?? null;
  const rulesFor = (t: number): readonly HitRule[] => {
    if (tiers == null) return recipe.hits;
    let tier: 1 | 2 | null = null;
    for (const [key, value] of tiers) {
      if (Math.abs(key - t) <= 1e-3) {
        tier = value;
        break;
      }
    }
    if (tier == null) return recipe.hits;
    return recipe.hits.filter((rule) => (tier === 1 ? rule.heavy : !rule.heavy));
  };

  // Candidate cuts: every slot boundary after t=0 (the timeline's own start
  // is not a cut). Sections own the cuts inside their half-open range.
  const cuts = slots.map((s) => s.start).filter((t) => t > EPS).sort((a, b) => a - b);

  const dropRule = drop != null ? (cfg.drop.types as readonly HitType[]).map((t) => recipe.hits.find((r) => r.type === t)) : [];
  const dropActive =
    drop != null && dropRule.filter((r) => r != null).length === cfg.drop.types.length;

  const pending: Pending[] = [];

  for (const section of sections) {
    const secCuts = cuts.filter((c) => c >= section.start - EPS && c < section.end - EPS);
    const forcedInSec = dropActive && drop >= section.start - EPS && drop < section.end - EPS ? 1 : 0;
    // Contrast: keep at least minNoHitShare of the section's cuts silent.
    const ceiling = Math.floor((secCuts.length - forcedInSec) * (1 - cfg.minNoHitShare));
    const target = Math.max(0, Math.min(Math.round(section.hitDensity * secCuts.length), ceiling));
    const reserved = new Set<number>();
    if (dropActive && forcedInSec > 0) reserved.add(r6(drop));
    const selectable = secCuts.filter((t) => !reserved.has(r6(t)));
    for (const t of sampleTimes(selectable, target, rng)) {
      const rule = pickType(rulesFor(t), rng, null);
      if (rule) pending.push({ time: t, rule, forced: false, silent: false });
    }
  }

  // Drop composition (Stage 07): flash + zoom punch on the drop, one impact
  // between them. A selected hit at the exact drop would triple it - drop it.
  if (dropActive) {
    const at = r6(drop);
    for (let i = pending.length - 1; i >= 0; i -= 1) {
      if (Math.abs((pending[i] as Pending).time - at) < 1e-3) pending.splice(i, 1);
    }
    (cfg.drop.types as readonly HitType[]).forEach((type, i) => {
      const rule = recipe.hits.find((r) => r.type === type);
      if (rule)
        pending.push({
          time: at,
          rule,
          forced: true,
          silent: i > 0, // one impact for the composite, not one per visual
          sfxId: i === 0 ? cfg.drop.sfxId : undefined,
        });
    });
  }

  // Hook rule (Stage 07): the first hit lands within ~2s of the start.
  const hookWindow = cfg.hookFirstHitSec;
  const hasEarly = pending.some((p) => p.time <= hookWindow + EPS);
  if (!hasEarly && pending.length >= 0) {
    const earlyCut = cuts.find((c) => c <= hookWindow + EPS);
    const earlyBeat = grid.beats.find((b) => b > EPS && b <= hookWindow + EPS);
    const at = earlyCut ?? earlyBeat;
    if (at != null) {
      const rule = pickType(recipe.hits, rng, null);
      if (rule) pending.push({ time: r6(at), rule, forced: true, silent: false });
    }
  }

  // Chronological order; a stable sort keeps the drop pair (same time)
  // exactly as composed above.
  pending.sort((a, b) => a.time - b.time);

  // No repetition: never the same type twice in a row. A non-forced hit
  // re-picks itself; when a forced one collides, its neighbor re-picks.
  for (let i = 1; i < pending.length; i += 1) {
    const prev = pending[i - 1] as Pending;
    const cur = pending[i] as Pending;
    if (prev.rule.type !== cur.rule.type) continue;
    if (!cur.forced) {
      const rule = pickType(rulesFor(cur.time), rng, prev.rule.type);
      if (rule) cur.rule = rule;
    } else if (!prev.forced) {
      const rule = pickType(rulesFor(prev.time), rng, cur.rule.type);
      if (rule) prev.rule = rule;
    }
  }

  // Materialize: ids, slotId, duration, intensity, accents.
  const hits: Hit[] = pending.map((p, index) => {
    const duration = config.planner.hits.durationSec[p.rule.type];
    const slot = slots.find((s) => p.time >= s.start - EPS && p.time < s.start + s.duration + EPS);
    const sfxId = p.silent
      ? ""
      : p.sfxId ?? (p.rule.sfxIds.length > 0 ? (rngPick(p.rule.sfxIds, rng) as string) : undefined);
    return {
      id: `hit-${index}`,
      type: p.rule.type,
      time: p.time,
      duration,
      ...(slot ? { slotId: slot.id } : {}),
      intensity: p.forced && drop != null && Math.abs(p.time - r6(drop)) < 1e-3 ? 1 : intensity,
      ...(sfxId !== undefined ? { sfxId } : {}),
    } satisfies Hit;
  });

  return hits;
}

function rngPick<T>(list: readonly T[], rng: Rng): T {
  return list[Math.floor(rng() * list.length)] as T;
}

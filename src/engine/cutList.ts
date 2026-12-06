/**
 * Cut list (P2-M7, owner-CONFIRMED beat-cut model): the engine derives the
 * cut points from the music and the slots later become [cut, next cut). The
 * list is a pure function of the arc plan, the recipe, the tiered onsets and
 * the Energy — the seed never touches it, so a shuffle never moves a cut
 * (docs/brief/agreed-adjustments.md).
 *
 * Construction, in order:
 *  1. every interior section boundary is a cut (the walk never crossed one);
 *  2. every section fills itself: burst sections cycle their frame cuts, hard
 *     sections (recipe.cutRatio + hook/build/peak/body) choose onsets by the
 *     tier ratio, grid sections follow their cut pattern with bass only for
 *     impacts;
 *  3. repair passes: A minimum gap -> B over-long gap split -> C final slot.
 *
 * Every invented number comes from config: the lead, the energy-scaled gap,
 * the impact gate, the long-gap ladder's slow-down floor. No randomness —
 * the same inputs always produce the same cuts.
 */
import { config } from "@/config";
import { r6, snapEnd, type BeatGrid } from "./build";
import { cutPace, videoFloorSec } from "./cutPatterns";
import type { PlannedSection } from "./arc";
import type { OnsetEvent, Recipe } from "./types";

const EPS = 1e-6;
/** The drop cut is matched after r6 rounding, so its tolerance is one step. */
const DROP_TOL = 1e-5;

/** Where a cut came from — carried for tests, markers and debug display. */
export type CutSource = "boundary" | "onset" | "grid" | "burst" | "split";

export interface CutPoint {
  /** Timeline seconds, six-decimal. */
  t: number;
  source: CutSource;
  /** The onset's tier when the cut came from one (1 = bass hit). */
  tier?: 1 | 2;
}

export interface CutListInput {
  /** The arc plan's sections: they tile [0, target]; their interior starts are cuts. */
  sections: readonly PlannedSection[];
  target: number;
  grid: BeatGrid;
  /** Tiered onsets of the attached track (BeatMap.events; empty = grid-only). */
  events: readonly OnsetEvent[];
  recipe: Recipe;
  energy: number;
  /** The drop the arc pinned Peak to, or null (no music / no detection). */
  drop: number | null;
}

function clamp(value: number, lo: number, hi: number): number {
  return Math.min(Math.max(value, lo), hi);
}

/** Repair rank: structural boundaries never drop, bass fills outrank fills. */
function rank(c: CutPoint): number {
  switch (c.source) {
    case "boundary":
      return 100;
    case "onset":
      return c.tier === 1 ? 4 : 3;
    case "split":
      return 2.5;
    case "grid":
      return 2;
    case "burst":
      return 1;
  }
}

/**
 * The engine's lead of an onset-derived cut (config: signed frames; positive
 * = the cut lands this many frames before the hit). Applied to onset-derived
 * cuts only — never to grid beats, burst cuts or user drags (P2-M11).
 */
export function leadSec(): number {
  return config.cuts.cutLeadFrames / config.canvas.fps;
}

/**
 * The Energy-scaled minimum gap between two cuts (owner-CONFIRMED):
 * config.cuts.minGapSecAt0 at Energy 0 down to minGapSecAt100 at Energy 100,
 * never below holds.video.min. Burst sections are exempt through their gated
 * exception (their slots are frame slices).
 */
export function minGapSec(energy: number): number {
  const cfg = config.cuts;
  const t = clamp(energy, 0, 100) / 100;
  const gap = cfg.minGapSecAt0 + (cfg.minGapSecAt100 - cfg.minGapSecAt0) * t;
  return Math.max(config.holds.video.min, gap);
}

/**
 * A hard section (owner-CONFIRMED): the ratio drives cuts only where the
 * recipe declares one, and only in hook, build, peak and body. Recipes
 * without cutRatio cut grid-only everywhere.
 */
function isHard(section: PlannedSection, recipe: Recipe): boolean {
  if (!recipe.cutRatio) return false;
  return section.role === "hook" || section.role === "build" || section.role === "peak" || section.role === "body";
}

/** True for t inside a burst section — the min-gap and hold exemptions. */
function inBurstFactory(sections: readonly PlannedSection[]): (t: number) => boolean {
  const spans = sections.filter((s) => s.cutPattern === "burst");
  return (t: number) => spans.some((s) => t > s.start - EPS && t < s.end + EPS);
}

/**
 * Build the full cut list. Deterministic: same beat map, recipe, arc and
 * Energy always give the same cuts (P2-M7 done-when: same seed -> same cuts;
 * the list itself is seed-independent by construction).
 */
export function buildCutList(input: CutListInput): CutPoint[] {
  const { sections, target, recipe, energy } = input;
  const g = minGapSec(energy);
  const raw: CutPoint[] = [];

  // 1. Interior section boundaries are cuts — the walk never crossed one.
  for (let i = 1; i < sections.length; i += 1) {
    const t = r6(sections[i].start);
    if (t > EPS && t < target - EPS) raw.push({ t, source: "boundary" });
  }

  // 2. Interior cuts, section by section.
  const burstOn = config.planner.cuts.burst.enabled;
  for (const section of sections) {
    if (section.end - section.start <= EPS) continue;
    const cuts =
      section.cutPattern === "burst" && burstOn
        ? burstCuts(section)
        : isHard(section, recipe)
          ? onsetCuts(section, input, g)
          : gridCuts(section, input, g, true);
    raw.push(...cuts);
  }

  // 3. Repair: sort + dedupe, then A (min gap) -> B (long gap) -> C (final slot).
  let list = dedupe(raw);
  list = repairMinGap(list, input, g);
  list = repairLongGaps(list, input, g);
  list = repairFinalGap(list, input, g);
  return list;
}

/**
 * The hit planner's tier map (P2-M7): a slot that begins on an onset-derived
 * cut takes tier-fitting hits — Tier 1 (bass hit) -> heavy rules only,
 * Tier 2 -> light rules only; an empty pool means no hit there. Forced
 * drop/hook hits are exempt inside planHits; grid and burst slots stay
 * unconstrained (today's behavior).
 */
export function cutTiers(cuts: readonly CutPoint[]): Map<number, 1 | 2> {
  const map = new Map<number, 1 | 2>();
  for (const c of cuts) {
    if (c.tier != null) map.set(c.t, c.tier);
  }
  return map;
}

/** Sort by time (ties: higher rank first) and collapse duplicate instants. */
function dedupe(cuts: CutPoint[]): CutPoint[] {
  const sorted = [...cuts].sort((a, b) => a.t - b.t || rank(b) - rank(a));
  const out: CutPoint[] = [];
  for (const c of sorted) {
    if (out.length > 0) {
      const last = out[out.length - 1];
      if (Math.abs(c.t - last.t) < EPS) {
        if (rank(c) > rank(last)) out[out.length - 1] = c;
        continue;
      }
    }
    out.push(c);
  }
  return out;
}

/**
 * Repair A — minimum gap: a pair closer than the energy-scaled gap loses its
 * lower-ranked cut (a structural boundary always wins; a tie drops the later
 * cut). Pairs whose midpoint sits in a burst section are exempt (the gated
 * exception), and the exact drop cut is never dropped (Stage 07: a cut and a
 * hit on the same frame).
 */
function repairMinGap(cuts: CutPoint[], input: CutListInput, g: number): CutPoint[] {
  const list = [...cuts];
  const inBurst = inBurstFactory(input.sections);
  const drop = input.drop;
  const onDrop = (t: number) => drop != null && Math.abs(t - drop) < DROP_TOL;
  let prevIdx = -1; // -1 = the implicit start boundary at t = 0
  let i = 0;
  while (i < list.length) {
    const prev: CutPoint = prevIdx < 0 ? { t: 0, source: "boundary" } : list[prevIdx];
    const cur = list[i];
    const gap = cur.t - prev.t;
    if (gap >= g - EPS || inBurst((prev.t + cur.t) / 2) || onDrop(cur.t) || onDrop(prev.t)) {
      prevIdx = i;
      i += 1;
      continue;
    }
    let victim: number;
    if (cur.source === "boundary") victim = prevIdx;
    else if (prevIdx < 0 || prev.source === "boundary") victim = i;
    else victim = rank(prev) < rank(cur) ? prevIdx : i;
    if (victim < 0) {
      // Two boundaries too close (arc floors prevent this): keep both.
      prevIdx = i;
      i += 1;
      continue;
    }
    list.splice(victim, 1);
    prevIdx = victim - 1;
    i = victim;
  }
  return list;
}

/**
 * Repair B — over-long gap: a pair wider than holds.video.max first tries a
 * Tier-2 onset inside it with the engine lead (the owner's photo rule,
 * applied to every long gap), then the nearest beat-grid point, else the gap
 * stays — the build's long-gap ladder covers such a slot.
 */
function repairLongGaps(cuts: CutPoint[], input: CutListInput, g: number): CutPoint[] {
  const { grid, events, sections, target } = input;
  const videoMax = config.holds.video.max;
  const inBurst = inBurstFactory(sections);
  const lead = leadSec();
  const list = [...cuts];
  let guard = list.length * 2 + 8;
  while (guard-- > 0) {
    const pts: number[] = [0];
    for (const c of list) pts.push(c.t);
    pts.push(target);
    let changed = false;
    for (let i = 0; i < pts.length - 1 && !changed; i += 1) {
      const a = pts[i];
      const b = pts[i + 1];
      if (b - a <= videoMax + EPS) continue;
      if (i === pts.length - 2) continue; // the final pair belongs to repair C
      if (inBurst((a + b) / 2)) continue;
      const lo = a + g;
      const hi = b - g;
      if (lo > hi + EPS) continue;
      let picked: CutPoint | null = null;
      let bestStrength = -1;
      for (const e of events) {
        if (e.tier !== 2) continue;
        const p = r6(e.t - lead);
        if (p < lo - EPS || p > hi + EPS) continue;
        if (e.strength > bestStrength) {
          bestStrength = e.strength;
          picked = { t: p, source: "split", tier: 2 };
        }
      }
      if (picked == null) {
        const mid = (a + b) / 2;
        let bestBeat: number | null = null;
        for (const beat of grid.beats) {
          if (beat < lo - EPS || beat > hi + EPS) continue;
          if (bestBeat == null || Math.abs(beat - mid) < Math.abs(bestBeat - mid)) bestBeat = beat;
        }
        if (bestBeat != null) picked = { t: r6(bestBeat), source: "grid" };
      }
      if (picked == null) continue; // no legal point: leave the gap
      let at = 0;
      while (at < list.length && list[at].t < picked.t - EPS) at += 1;
      list.splice(at, 0, picked);
      changed = true;
    }
    if (!changed) break;
  }
  return list;
}

/**
 * Repair C — the final slot: [last cut, target] must be a normal hold
 * (holds.video.min .. holds.video.max). Cuts too close to the end pop; a
 * long tail first gets a cut inside [target - videoMax, target - videoMin]
 * by the same ladder as B (usable onset -> grid beat -> the exact window
 * start). Structural boundaries, the exact drop and burst tails are kept.
 */
function repairFinalGap(cuts: CutPoint[], input: CutListInput, g: number): CutPoint[] {
  const { grid, events, sections, target, drop } = input;
  const videoMin = config.holds.video.min;
  const videoMax = config.holds.video.max;
  const inBurst = inBurstFactory(sections);
  const lead = leadSec();
  const list = [...cuts];
  let guard = 12;
  while (guard-- > 0) {
    const last: CutPoint | null = list.length > 0 ? list[list.length - 1] : null;
    const lastT = last != null ? last.t : 0;
    const gap = target - lastT;
    const tailInBurst = inBurst((lastT + target) / 2);
    if (gap < videoMin - EPS) {
      if (last == null) break; // degenerate target: nothing to fix
      if (last.source === "boundary") break; // structural: keep
      if (drop != null && Math.abs(last.t - drop) < DROP_TOL) break; // Stage 07: keep
      if (tailInBurst) break; // burst tail: the gated exception
      list.pop();
      continue;
    }
    if (gap <= videoMax + EPS) break;
    if (tailInBurst) break;
    const lo = Math.max(target - videoMax, lastT + g);
    const hi = target - videoMin;
    if (lo > hi + EPS) break;
    let picked: CutPoint | null = null;
    let bestStrength = -1;
    for (const e of events) {
      if (e.tier === 3) continue;
      const p = r6(e.t - lead);
      if (p < lo - EPS || p > hi + EPS) continue;
      if (e.strength > bestStrength) {
        bestStrength = e.strength;
        picked = { t: p, source: "split", tier: e.tier };
      }
    }
    if (picked == null) {
      const mid = (lo + hi) / 2;
      let bestBeat: number | null = null;
      for (const beat of grid.beats) {
        if (beat < lo - EPS || beat > hi + EPS) continue;
        if (bestBeat == null || Math.abs(beat - mid) < Math.abs(bestBeat - mid)) bestBeat = beat;
      }
      if (bestBeat != null) picked = { t: r6(bestBeat), source: "grid" };
    }
    if (picked == null) picked = { t: r6(lo), source: "split" }; // exact window start
    list.push(picked);
  }
  return list;
}

/**
 * Burst sections cut 3-8 frame slices off-grid (Stage 07) — the one gated
 * exception to holds.video.min. The frame count cycles deterministically
 * (DEFAULT: cycle instead of the walk's seeded draw), and the cycle stops
 * before the boundary so the section's tail is a covered slot, not a sliver.
 */
function burstCuts(section: PlannedSection): CutPoint[] {
  const burst = config.planner.cuts.burst;
  const fps = Math.max(config.canvas.fps, 1);
  const floor = videoFloorSec();
  const range = Math.max(burst.framesMax - burst.framesMin + 1, 1);
  const out: CutPoint[] = [];
  let t = section.start;
  let i = 0;
  const guard = Math.ceil((section.end - section.start) / (burst.framesMin / fps)) + 4;
  while (i < guard) {
    const frames = burst.framesMin + (i % range);
    const next = r6(t + frames / fps);
    if (next >= section.end - EPS) break;
    if (section.end - next < floor - EPS) break; // the tail absorbs the rest
    out.push({ t: next, source: "burst" });
    t = next;
    i += 1;
  }
  return out;
}

/**
 * Grid-driven sections cut on the beat grid: the pattern picks the next cut
 * through its midpoint range (DEFAULT: midpoint of the range — the walk draws
 * a seeded point inside it), the energy-scaled gap and holds.video.max gate
 * it, and bass enters only for impacts: a Tier-1 hit at or above the impact
 * gate snaps the nearest grid-sourced cut within half a beat (only if every
 * neighbour keeps its gap) or adds a gap-gated cut of its own.
 */
function gridCuts(section: PlannedSection, input: CutListInput, g: number, impacts: boolean): CutPoint[] {
  const { grid, drop, events } = input;
  const lead = leadSec();
  const beatSec = Math.max(grid.beatSec, EPS);
  const videoMax = config.holds.video.max;
  const out: CutPoint[] = [];
  let cursor = section.start;
  let progress = 0;
  const guard = Math.ceil((section.end - section.start) / g) + 4;
  while (progress < guard) {
    const gap = section.end - cursor;
    if (gap <= g + EPS) break; // the remainder closes at the boundary
    const pace = cutPace(section, progress, drop);
    let k: number;
    if (pace.kind === "beats") {
      k = Math.max(1, pace.beats);
    } else if (pace.kind === "burst") {
      // Burst pacing only reaches a grid section when the gate is off (an
      // enabled burst dispatches to burstCuts): keep the rhythm with the
      // section's own beat range.
      const [rLo, rHi] = section.beatsPerCut;
      k = Math.max(1, Math.round((rLo + rHi) / 2));
    } else {
      const [pLo, pHi] = pace.beats;
      k = Math.max(1, Math.round((pLo + pHi) / 2)); // DEFAULT midpoint pick
    }
    const hi = Math.min(videoMax, gap);
    let desired = cursor + k * beatSec;
    if (pace.kind === "range" && pace.forceAt != null && pace.forceAt > cursor + g - EPS && pace.forceAt <= cursor + hi + EPS) {
      desired = Math.min(desired, pace.forceAt); // exact drop cut (Stage 07)
    }
    const end = snapEnd(grid, cursor, g, hi, desired);
    if (end >= section.end - EPS) break; // the boundary is the cut
    if (section.end - end < g - EPS) break; // keep the min gap to the boundary
    out.push({ t: r6(end), source: "grid" });
    cursor = end;
    progress += 1;
  }
  if (impacts && events.length > 0) addImpacts(section, out, events, g, lead, beatSec);
  out.sort((a, b) => a.t - b.t);
  return out;
}

/**
 * "Bass only for impacts" (owner decision 1): inside a grid section a
 * strong Tier-1 hit pulls the nearest grid-sourced cut (within half a beat,
 * keeping every neighbour's gap) onto it, or adds a gap-gated cut when
 * nothing is close. DEFAULT: the strength gate
 * config.cuts.impactMinStrength; the snapped cut becomes onset-derived (it
 * now sits on the bass), so hits there obey the Tier-1 rule.
 */
function addImpacts(
  section: PlannedSection,
  out: CutPoint[],
  events: readonly OnsetEvent[],
  g: number,
  lead: number,
  beatSec: number,
): void {
  const gate = config.cuts.impactMinStrength;
  const snapWin = beatSec / 2;
  const ordered = [...events].sort((a, b) => a.t - b.t || b.strength - a.strength);
  for (const e of ordered) {
    if (e.tier !== 1 || e.strength < gate) continue;
    const p = r6(e.t - lead);
    if (p < section.start + g - EPS || p > section.end - g + EPS) continue;
    // Snap the nearest grid-sourced cut that keeps every gap legal.
    let snapIdx = -1;
    let bestDist = snapWin + EPS;
    for (let i = 0; i < out.length; i += 1) {
      const c = out[i];
      if (c.source !== "grid") continue;
      const d = Math.abs(c.t - p);
      if (d > bestDist) continue;
      if (!keepsGap(out, i, p, section, g)) continue;
      snapIdx = i;
      bestDist = d;
    }
    if (snapIdx >= 0) {
      out[snapIdx] = { t: p, source: "onset", tier: 1 };
      continue;
    }
    // Or add one — gap-gated against every cut and both section edges.
    let legal = p - section.start >= g - EPS && section.end - p >= g - EPS;
    if (legal) {
      for (const c of out) {
        if (Math.abs(c.t - p) < g - EPS) {
          legal = false;
          break;
        }
      }
    }
    if (legal) out.push({ t: p, source: "onset", tier: 1 });
  }
}

/** Would moving cut i to p keep both its neighbours (or the section edges) ≥ g away? */
function keepsGap(out: CutPoint[], i: number, p: number, section: PlannedSection, g: number): boolean {
  const prevT = i > 0 ? out[i - 1].t : section.start;
  const nextT = i < out.length - 1 ? out[i + 1].t : section.end;
  return p - prevT >= g - EPS && nextT - p >= g - EPS;
}

/**
 * Hard sections choose their interior cuts from the tiered onsets: the
 * planned count first (the pattern's slots in this section minus the one the
 * closing boundary makes, then gated so every gap fits), then the recipe's
 * Tier-1 quota by strength, then Tier 2 fills toward the count — with no
 * usable bass hits this is where a strong Tier 2 gets promoted — and finally
 * the section's grid cuts cover whatever usable onsets could not (the
 * per-section fallback). A drop-cut section pre-picks an infinite-strength
 * candidate exactly on the drop, without lead (Stage 07).
 */
function onsetCuts(section: PlannedSection, input: CutListInput, g: number): CutPoint[] {
  const { grid, events, recipe, drop } = input;
  const ratio = recipe.cutRatio;
  if (ratio == null) return gridCuts(section, input, g, false); // defensive: not hard after all
  const lead = leadSec();
  const videoMin = config.holds.video.min;
  const len = section.end - section.start;
  const [bLo, bHi] = section.beatsPerCut;
  const avgBeats = (bLo + bHi) / 2;
  const beatWindow = Math.max(avgBeats * Math.max(grid.beatSec, EPS), EPS);
  const planned = Math.max(0, Math.ceil(len / beatWindow) - 1);
  const n = Math.min(planned, Math.max(0, Math.floor(len / g) - 1));
  if (n === 0) return [];

  interface Candidate {
    p: number;
    tier: 1 | 2;
    strength: number;
    exact: boolean;
  }
  const candidates: Candidate[] = [];
  for (const e of events) {
    if (e.tier === 3) continue;
    const p = r6(e.t - lead);
    if (p < section.start + g - EPS || p > section.end - g + EPS) continue;
    candidates.push({ p, tier: e.tier, strength: e.strength, exact: false });
  }
  if (section.cutPattern === "drop-cut" && drop != null) {
    const p = r6(drop);
    if (p >= section.start + videoMin - EPS && p <= section.end - videoMin + EPS) {
      candidates.push({ p, tier: 1, strength: Number.POSITIVE_INFINITY, exact: true });
    }
  }

  const byStrength = (a: Candidate, b: Candidate) => b.strength - a.strength || a.p - b.p;
  const t1 = candidates.filter((c) => c.tier === 1).sort(byStrength);
  const t2 = candidates.filter((c) => c.tier === 2).sort(byStrength);
  const picked: CutPoint[] = [];
  const gapOk = (p: number) => picked.every((q) => Math.abs(q.t - p) >= g - EPS);
  const take = (c: Candidate) => picked.push({ t: c.p, source: "onset", tier: c.tier });

  // The exact drop first (Stage 07), then the recipe's Tier-1 quota.
  const dropCand = t1.find((c) => c.exact);
  if (dropCand != null && gapOk(dropCand.p)) take(dropCand);
  const quota1 = clamp(Math.round(n * ratio[0]), 0, n);
  for (const c of t1) {
    if (picked.length >= quota1) break;
    if (gapOk(c.p)) take(c);
  }
  // Tier 2 fills toward the count — the bass-poor promotion rule.
  for (const c of t2) {
    if (picked.length >= n) break;
    if (gapOk(c.p)) take(c);
  }
  // Not enough usable onsets: the section's grid cuts fill the rest.
  if (picked.length < n) {
    for (const gc of gridCuts(section, input, g, false)) {
      if (picked.length >= n) break;
      if (gapOk(gc.t)) picked.push(gc);
    }
  }
  return picked;
}

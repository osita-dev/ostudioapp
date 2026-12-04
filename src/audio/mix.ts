/**
 * Shared sound mix (M10, Stage 13 done-when: "preview and export sound the
 * same"). Every decision about how the edit sounds — the balance gains,
 * the auto-ducking ramps and the transition sound-effect placement — is
 * computed by these pure functions and consumed by BOTH audio paths:
 * the live preview graph (src/audio/previewGraph.ts) and the export's
 * offline mix (src/audio/offlineMix.ts). One scheduler writes the duck
 * automation onto any AudioParam, so the numbers and their timing are
 * identical in preview and export (Stage 07: "Effects and transitions are
 * pure functions of time, used identically by preview and export").
 *
 * No DOM, no store, no I/O — the module only reads the Project and
 * config (Stage 14 rule 5: every tunable number lives in src/config.ts).
 */
import { config } from "@/config";
import type { MediaAnalysis, MixSettings, Project } from "@/engine/types";

// ---- balance (FR-21, Stage 08 MixSettings) -------------------------------

export interface BalanceGains {
  /** Original clip sound: 1 at balance 0, 0 at balance 1 (or when muted). */
  original: number;
  /** Music bed: 0 at balance 0, 1 at balance 1. */
  music: number;
}

/**
 * The balance slider as an equal-power crossfade: original = cos(b·π/2),
 * music = sin(b·π/2). Endpoints hold what Stage 08 promises (0 = original
 * only, 1 = music only) and the middle keeps the perceived loudness steady
 * instead of dipping 3 dB — flagged call, the brief does not name a curve.
 * `muteOriginal` (the double tick, FR-22) zeroes the original outright.
 */
export function balanceGains(mix: MixSettings): BalanceGains {
  const b = Math.min(1, Math.max(0, mix.balance));
  // Endpoints exact (Stage 08: "0 = original only, 1 = music only" — a
  // cos(π/2) of 6e-17 would still count as audible to `> 0` checks).
  if (b <= 0) return { original: mix.muteOriginal ? 0 : 1, music: 0 };
  if (b >= 1) return { original: 0, music: 1 };
  return {
    original: mix.muteOriginal ? 0 : Math.cos((b * Math.PI) / 2),
    music: Math.sin((b * Math.PI) / 2),
  };
}

// ---- auto-ducking (FR-20, Stage 07 "Sound behavior") ---------------------

/** One stretch of project time where the music is ducked. */
export interface DuckSpan {
  start: number;
  end: number;
}

const TIME_EPS = 1e-6;

/**
 * Speech ranges (source seconds, from MediaAnalysis) mapped onto the
 * timeline: each slot's [sourceIn, sourceOut] window plays for `duration`
 * wall-clock seconds, so source time advances at span/duration (the same
 * constant-rate invariant the renderer and offline mix rely on). The
 * resulting spans are sorted and merged, so two adjacent clips both
 * talking keeps the music down between them — no pump between slots.
 */
export function speechSpans(
  project: Pick<Project, "slots">,
  analyses: ReadonlyMap<string, MediaAnalysis> | undefined,
): DuckSpan[] {
  if (!analyses || analyses.size === 0) return [];
  const raw: DuckSpan[] = [];

  for (const slot of project.slots) {
    const ranges = analyses.get(slot.mediaId)?.speechRanges;
    if (!ranges || ranges.length === 0) continue;
    const span = slot.sourceOut - slot.sourceIn;
    if (span <= 0 || slot.duration <= 0) continue; // a photo holds no source time
    const rate = span / slot.duration; // source seconds per project second
    for (const range of ranges) {
      const from = Math.max(range.start, slot.sourceIn);
      const to = Math.min(range.end, slot.sourceOut);
      if (to - from <= TIME_EPS) continue;
      raw.push({
        start: slot.start + (from - slot.sourceIn) / rate,
        end: slot.start + (to - slot.sourceIn) / rate,
      });
    }
  }

  raw.sort((a, b) => a.start - b.start);
  const merged: DuckSpan[] = [];
  for (const span of raw) {
    const last = merged[merged.length - 1];
    if (last && span.start <= last.end + TIME_EPS) {
      last.end = Math.max(last.end, span.end);
    } else {
      merged.push({ ...span });
    }
  }
  return merged;
}

/**
 * The spans this project actually ducks: the store's ducking switch gates
 * them in one place, so preview and export can never disagree about whether
 * ducking is on (Stage 07: the drawer's auto-ducking switch).
 */
export function duckSpansFor(
  project: Project,
  analyses: ReadonlyMap<string, MediaAnalysis> | undefined,
): DuckSpan[] {
  return project.mix.ducking ? speechSpans(project, analyses) : [];
}

/**
 * Write the duck automation onto any AudioParam — the ONE scheduler both
 * paths call (done-when mechanism). `spans` must come from duckSpansFor
 * (sorted, merged). Values are expressed in project time and mapped onto
 * the context through `from` (the context time of project `origin`):
 *
 * - export: from = 0, origin = 0 (the offline context starts at the cut).
 * - preview: from = the context time at play/seek, origin = that moment.
 *
 * Each span ramps the base music gain down to base × level over
 * config.ducking.attackMs, then back over config.ducking.releaseMs.
 * A release that would finish after the next drop begins is skipped, so
 * closely spaced speech keeps the music down smoothly (ramps never
 * overlap out of order).
 */
export function scheduleDuck(
  param: AudioParam,
  spans: readonly DuckSpan[],
  base: number,
  from: number,
  origin: number,
  projectDuration: number,
): void {
  const { level, attackMs, releaseMs } = config.ducking;
  const attack = attackMs / 1000;
  const release = releaseMs / 1000;
  const toCtx = (t: number) => from + (t - origin);
  const ducked = base * level;

  param.setValueAtTime(base, from);
  let settled = from; // context time the last ramp completes at

  for (let i = 0; i < spans.length; i += 1) {
    const span = spans[i] as DuckSpan;
    const start = Math.max(span.start, origin);
    const end = Math.min(span.end, projectDuration);
    if (end - start <= TIME_EPS) continue;

    const downAt = toCtx(start) + attack;
    const upAt = toCtx(end) + release;

    if (span.start < origin) {
      // Scheduling into the middle of a speech stretch: hold the ducked
      // level from now instead of ramping down in the past.
      param.setValueAtTime(ducked, from);
      settled = from;
    }
    if (downAt > settled) {
      param.linearRampToValueAtTime(ducked, downAt);
      settled = downAt;
    }

    const next = spans[i + 1];
    const nextDownAt = next ? toCtx(Math.max(next.start, origin)) + attack : Infinity;
    if (upAt < nextDownAt && upAt <= toCtx(projectDuration) + release) {
      param.linearRampToValueAtTime(base, upAt);
      settled = upAt;
    }
    // else: stay ducked through — the next span's drop takes over.
  }
}

// ---- transition sound effects (FR-23, Stage 07) --------------------------

/** One transition sound effect, placed at a transition time. */
export interface SfxEvent {
  time: number;
  file: string;
}

/**
 * FR-23: every slot's `sfx` (derived from its transition by the builder or
 * the slot panel) sounds at that slot's end — the moment its transitionOut
 * plays. Sorted by time so both paths trigger in the same order.
 */
export function sfxEvents(project: Pick<Project, "slots">): SfxEvent[] {
  const events: SfxEvent[] = [];
  for (const slot of project.slots) {
    if (!slot.sfx) continue;
    events.push({ time: slot.start + slot.duration, file: slot.sfx });
  }
  return events.sort((a, b) => a.time - b.time);
}

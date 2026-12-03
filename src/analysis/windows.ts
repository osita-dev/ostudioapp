/**
 * Window search (M4, Stage 07 automatic trimming): "Slide a window the
 * length of the slice needed; keep the window with the highest combined
 * score. Keep the next best windows as alternatives for shuffle." The first
 * and last second of the clip are ignored, alternatives may not overlap a
 * kept window by more than half, and ties break towards the earlier start so
 * the same footage always yields the same windows (Stage 15 determinism).
 */
import { config } from "@/config";
import type { AnalysisSample, AnalysisWindow } from "@/engine/types";
import { windowScore } from "./scoring";

export interface WindowSearchOptions {
  /** Clip length in seconds (MediaItem.duration). */
  duration: number;
  /** Length of the slice these windows will feed (Stage 07: "the length of the slice needed"). */
  windowSec: number;
}

interface Candidate {
  start: number;
  end: number;
  score: number;
}

/** Float slack: sample times and grid steps are decimals (see exportTextures). */
const EPSILON = 1e-9;

export function buildWindows(
  samples: readonly AnalysisSample[],
  options: WindowSearchOptions,
): AnalysisWindow[] {
  const { duration, windowSec } = options;
  const { edgeTrimSec, sampleIntervalSec, windowAlternatives, windowOverlapMax } = config.analysis;
  if (samples.length === 0 || duration <= 0 || windowSec <= 0) return [];

  // Ignore the first and last second — unless the clip is too short for that.
  const trim = duration > 2 * edgeTrimSec ? edgeTrimSec : 0;
  const spanStart = trim;
  const spanEnd = duration - trim;
  const span = spanEnd - spanStart;
  if (span <= 0) return [];
  const windowLen = Math.min(windowSec, span);

  // One candidate per grid step that still fits a full window inside the span.
  const candidates: Candidate[] = [];
  const steps = Math.floor((span - windowLen) / sampleIntervalSec + EPSILON);
  for (let step = 0; step <= steps; step++) {
    const start = spanStart + step * sampleIntervalSec;
    const end = start + windowLen;
    const inside = samples.filter((s) => s.t >= start - EPSILON && s.t < end - EPSILON);
    if (inside.length === 0) continue;
    candidates.push({ start, end, score: windowScore(inside) });
  }

  // A clip shorter than one grid step still gets its one possible window.
  if (candidates.length === 0) {
    const inside = samples.filter((s) => s.t >= spanStart - EPSILON && s.t <= spanEnd + EPSILON);
    if (inside.length > 0) {
      candidates.push({ start: spanStart, end: spanStart + windowLen, score: windowScore(inside) });
    }
  }

  candidates.sort((a, b) => b.score - a.score || a.start - b.start);

  const kept: AnalysisWindow[] = [];
  for (const candidate of candidates) {
    if (kept.length >= 1 + windowAlternatives) break;
    const clashes = kept.some((window) => {
      const overlap = Math.min(window.end, candidate.end) - Math.max(window.start, candidate.start);
      return overlap > windowOverlapMax * windowLen;
    });
    if (clashes) continue;
    kept.push({ start: candidate.start, end: candidate.end, score: candidate.score });
  }
  return kept;
}

/**
 * Speech ranges (M4, Stage 07): turn the per-sample voice-band readings into
 * continuous ranges — gaps shorter than the hangover merge, ranges shorter
 * than the minimum are dropped, and everything stays inside the clip. Pure;
 * ducking reads these ranges in M10.
 */
import { config } from "@/config";
import type { AnalysisSample, SpeechRange } from "@/engine/types";

export function buildSpeechRanges(
  samples: readonly AnalysisSample[],
  duration: number,
): SpeechRange[] {
  const { ratioMin, loudFloorDb, minSec, hangoverSec } = config.analysis.speech;
  const interval = config.analysis.sampleIntervalSec;

  const ranges: SpeechRange[] = [];
  for (const sample of samples) {
    // The loud gate keeps hiss from counting as talk (Stage 07 voice band).
    if (sample.speech < ratioMin || sample.loud < loudFloorDb) continue;
    const start = sample.t;
    const end = sample.t + interval;
    const last = ranges[ranges.length - 1];
    if (last && start - last.end <= hangoverSec) {
      last.end = Math.max(last.end, end);
    } else {
      ranges.push({ start, end });
    }
  }

  return ranges
    .filter((range) => range.end - range.start >= minSec)
    .map((range) => ({
      start: Math.max(0, range.start),
      end: Math.min(duration, range.end),
    }))
    .filter((range) => range.end > range.start);
}

/**
 * Analysis pipeline (M4, Stage 09 step 2): "for each video, sample frames
 * and audio, write MediaAnalysis" — cache first, so results are never
 * computed twice (Stage 07). The store and the runner are injected, keeping
 * this layer free of DOM and IndexedDB so the flow itself unit-tests in node
 * (Stage 14 rule 8); the app wires in the real worker and the real cache.
 */
import type { AnalysisWindow, MediaAnalysis } from "@/engine/types";
import { buildWindows } from "./windows";

/** Ids and plain data only (Stage 09 worker rules). */
export interface AnalyzeJob {
  mediaId: string;
  /** OPFS path of the copy the worker opens itself. */
  opfsPath: string;
  duration: number;
  hasAudio: boolean;
  /** Slice length the windows must fit (Stage 07: window = slice length). */
  windowSec: number;
}

export interface AnalysisRunner {
  run(job: AnalyzeJob, onProgress: (fraction: number) => void): Promise<MediaAnalysis>;
  /** Abort the in-flight job; the run rejects and the batch stops. */
  cancel(): void;
  /** Release the worker when the batch is over (Stage 10 memory hygiene). */
  dispose(): void;
}

export interface AnalysisStore {
  load(mediaId: string): Promise<MediaAnalysis | undefined>;
  save(analysis: MediaAnalysis): Promise<void>;
}

export interface BatchItem {
  id: string;
  name: string;
  opfsPath: string;
  duration: number;
  hasAudio: boolean;
}

export interface BatchProgress {
  /** Files fully handled so far. */
  done: number;
  total: number;
  /** File currently being analysed, or null between files. */
  current: string | null;
  /** 0..1 progress within the current file. */
  fraction: number;
}

/** Set by the Cancel button, observed between files and inside the worker. */
export class CancelToken {
  private flag = false;

  cancel(): void {
    this.flag = true;
  }

  get cancelled(): boolean {
    return this.flag;
  }
}

export interface BatchResult {
  analyses: Map<string, MediaAnalysis>;
  failures: { name: string; reason: string }[];
  cancelled: boolean;
}

export interface AnalyzeBatchOptions {
  windowSec: number;
  store: AnalysisStore;
  runner: AnalysisRunner;
  token: CancelToken;
  onProgress?: (progress: BatchProgress) => void;
}

/**
 * Analyse a batch of videos one at a time. A cache hit reuses the samples
 * (the expensive part) and only redoes the window search when the requested
 * slice length differs; a failure names the file and continues (Flow J), and
 * a cancel stops the batch while keeping everything already written.
 */
export async function analyzeBatch(
  items: readonly BatchItem[],
  options: AnalyzeBatchOptions,
): Promise<BatchResult> {
  const { windowSec, store, runner, token, onProgress } = options;
  const analyses = new Map<string, MediaAnalysis>();
  const failures: { name: string; reason: string }[] = [];
  const total = items.length;

  for (let index = 0; index < total; index++) {
    if (token.cancelled) return { analyses, failures, cancelled: true };
    const item = items[index];
    onProgress?.({ done: index, total, current: item.name, fraction: 0 });

    try {
      const cached = await store.load(item.id);
      let analysis: MediaAnalysis;
      if (cached && cached.samples.length > 0) {
        analysis = reuseWindows(cached, windowSec, item.duration);
        if (analysis !== cached) await store.save(analysis);
      } else {
        analysis = await runner.run(
          {
            mediaId: item.id,
            opfsPath: item.opfsPath,
            duration: item.duration,
            hasAudio: item.hasAudio,
            windowSec,
          },
          (fraction) => onProgress?.({ done: index, total, current: item.name, fraction }),
        );
        await store.save(analysis);
      }
      analyses.set(item.id, analysis);
    } catch (error) {
      // A cancel arrives as a rejected job — it is not a file failure.
      if (token.cancelled) return { analyses, failures, cancelled: true };
      failures.push({
        name: item.name,
        reason: error instanceof Error ? error.message : String(error),
      });
    }

    onProgress?.({ done: index + 1, total, current: null, fraction: 1 });
  }

  return { analyses, failures, cancelled: token.cancelled };
}

/**
 * Cached analysis at a different slice length: keep the samples, redo only
 * the cheap window search, and write back only when the windows changed.
 */
function reuseWindows(
  cached: MediaAnalysis,
  windowSec: number,
  duration: number,
): MediaAnalysis {
  const windows = buildWindows(cached.samples, { duration, windowSec });
  if (sameWindows(cached.windows, windows)) return cached;
  return { ...cached, windows };
}

function sameWindows(a: readonly AnalysisWindow[], b: readonly AnalysisWindow[]): boolean {
  if (a.length !== b.length) return false;
  return a.every(
    (window, index) =>
      window.start === b[index].start &&
      window.end === b[index].end &&
      window.score === b[index].score,
  );
}

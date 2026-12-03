/**
 * Worker clients (M4/M5, Stage 09 worker rules): one Comlink worker per
 * job, progress through a proxied callback, cancel through the worker's own
 * flag, and a dispose that terminates the worker so no decode memory lingers
 * (Stage 10). Both the analysis batch and the single beat job share this
 * factory; each worker chunk loads through Vite's URL import, so it ships
 * as its own file.
 */
import * as Comlink from "comlink";
import type { BeatMap, MediaAnalysis } from "@/engine/types";
import type { BeatJob } from "@/analysis/beats";
import type { AnalysisRunner, AnalyzeJob } from "./pipeline";
import type { AnalysisWorkerApi } from "@/workers/analysis.worker";

/** The runner contract both jobs satisfy (structure-shared, not nominal). */
export interface WorkerRunner<Job, Result> {
  run(job: Job, onProgress: (fraction: number) => void): Promise<Result>;
  /** Abort the in-flight job; the run rejects. */
  cancel(): void;
  /** Release the worker when the job is over (Stage 10 memory hygiene). */
  dispose(): void;
}

function createWorkerRunner<Job, Result>(
  call: (
    api: AnalysisWorkerApi,
    job: Job,
    onProgress: (fraction: number) => void,
  ) => Promise<Result>,
): WorkerRunner<Job, Result> {
  const worker = new Worker(new URL("../workers/analysis.worker.ts", import.meta.url), {
    type: "module",
  });
  const api = Comlink.wrap<AnalysisWorkerApi>(worker);
  let cancelled = false;

  return {
    async run(job: Job, onProgress: (fraction: number) => void): Promise<Result> {
      if (cancelled) throw new Error("Analysis cancelled.");
      try {
        return await call(api, job, onProgress);
      } catch (error) {
        // The worker's cancel error crosses Comlink as a plain Error — the
        // local flag is what tells a cancel apart from a real failure.
        if (cancelled) throw new Error("Analysis cancelled.");
        throw error;
      }
    },

    cancel(): void {
      cancelled = true;
      void api.cancel().catch(() => {
        // the worker may already be gone
      });
    },

    dispose(): void {
      worker.terminate();
    },
  };
}

export function createAnalysisRunner(): AnalysisRunner {
  return createWorkerRunner<AnalyzeJob, MediaAnalysis>((api, job, onProgress) =>
    api.analyze(job, Comlink.proxy(onProgress)),
  );
}

/** The M5 beat runner: same worker file, the analyzeBeats method (Stage 09). */
export function createBeatRunner(): WorkerRunner<BeatJob, BeatMap> {
  return createWorkerRunner<BeatJob, BeatMap>((api, job, onProgress) =>
    api.analyzeBeats(job, Comlink.proxy(onProgress)),
  );
}

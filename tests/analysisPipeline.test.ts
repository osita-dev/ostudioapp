/**
 * M4 pipeline (Stage 09 step 2, Stage 07 "cache results per file so they
 * are never computed twice"): cache-first flow, window reuse at a new slice
 * length, per-file failures that continue (Flow J), progress reporting and
 * cancellation — with a fake store and a fake runner, no browser needed.
 */
import { describe, expect, it } from "vitest";
import {
  analyzeBatch,
  CancelToken,
  type AnalysisRunner,
  type AnalyzeJob,
  type AnalyzeBatchOptions,
  type BatchItem,
  type BatchProgress,
} from "../src/analysis/pipeline";
import { buildWindows } from "../src/analysis/windows";
import { config } from "../src/config";
import type { MediaAnalysis } from "../src/engine/types";

function item(id: string): BatchItem {
  return { id, name: `${id}.mp4`, opfsPath: `media/${id}.mp4`, duration: 10, hasAudio: true };
}

/** A small but real-shaped analysis: 30 samples over the 10 s clip. */
function analysisFor(mediaId: string, windowSec: number): MediaAnalysis {
  const samples = Array.from({ length: 30 }, (_, index) => ({
    t: index * config.analysis.sampleIntervalSec,
    sharp: 500,
    luma: 128,
    motion: 4,
    loud: -20,
    speech: 0,
  }));
  return {
    mediaId,
    samples,
    windows: buildWindows(samples, { duration: 10, windowSec }),
    speechRanges: [],
  };
}

interface FakeWorld {
  options: AnalyzeBatchOptions;
  saved: MediaAnalysis[];
  jobs: AnalyzeJob[];
  progress: BatchProgress[];
}

function makeWorld(
  seed: Map<string, MediaAnalysis> = new Map(),
  runImpl?: (job: AnalyzeJob, runner: AnalysisRunner) => Promise<MediaAnalysis>,
): FakeWorld {
  const saved: MediaAnalysis[] = [];
  const jobs: AnalyzeJob[] = [];
  const progress: BatchProgress[] = [];
  const token = new CancelToken();

  const runner: AnalysisRunner = {
    run: (job, onProgress) => {
      jobs.push(job);
      onProgress(0.5);
      if (runImpl) return runImpl(job, runner);
      return Promise.resolve(analysisFor(job.mediaId, job.windowSec));
    },
    cancel: () => token.cancel(),
    dispose: () => undefined,
  };

  const options: AnalyzeBatchOptions = {
    windowSec: 3,
    runner,
    token,
    store: {
      load: (mediaId) => Promise.resolve(seed.get(mediaId)),
      save: (analysis) => {
        saved.push(analysis);
        return Promise.resolve();
      },
    },
    onProgress: (update) => progress.push(update),
  };
  return { options, saved, jobs, progress };
}

describe("analysis pipeline", () => {
  it("runs the worker on a cache miss and saves the result (Stage 07)", async () => {
    const world = makeWorld();
    const result = await analyzeBatch([item("a")], world.options);

    expect(world.jobs).toHaveLength(1);
    expect(world.jobs[0]).toMatchObject({
      mediaId: "a",
      opfsPath: "media/a.mp4",
      duration: 10,
      hasAudio: true,
      windowSec: 3,
    });
    expect(world.saved).toHaveLength(1);
    expect(result.analyses.get("a")?.mediaId).toBe("a");
    expect(result.cancelled).toBe(false);
    expect(result.failures).toEqual([]);
  });

  it("reuses cached samples without decoding again (never computed twice)", async () => {
    const cached = analysisFor("a", 3);
    const world = makeWorld(new Map([["a", cached]]));
    const result = await analyzeBatch([item("a")], world.options);

    expect(world.jobs).toHaveLength(0); // no decode
    expect(world.saved).toHaveLength(0); // windows unchanged → no write
    expect(result.analyses.get("a")).toBe(cached);
  });

  it("redoes only the window search when the slice length changes", async () => {
    const cached = analysisFor("a", 3);
    const world = makeWorld(new Map([["a", cached]]));
    world.options.windowSec = 2;
    const result = await analyzeBatch([item("a")], world.options);

    expect(world.jobs).toHaveLength(0);
    expect(world.saved).toHaveLength(1);
    const reused = result.analyses.get("a");
    expect(reused?.samples).toBe(cached.samples); // same sample array, not re-scored
    expect(reused?.windows[0].end - reused?.windows[0].start).toBeCloseTo(2, 6);
    expect(cached.windows[0].end - cached.windows[0].start).toBeCloseTo(3, 6);
  });

  it("names a failing file and keeps going (Flow J)", async () => {
    const world = makeWorld(new Map(), (job) =>
      job.mediaId === "a"
        ? Promise.reject(new Error("This file has no video track to analyse."))
        : Promise.resolve(analysisFor(job.mediaId, job.windowSec)),
    );
    const result = await analyzeBatch([item("a"), item("b")], world.options);

    expect(result.failures).toHaveLength(1);
    expect(result.failures[0].name).toBe("a.mp4");
    expect(result.failures[0].reason).toContain("no video track");
    expect(result.analyses.has("b")).toBe(true);
    expect(result.cancelled).toBe(false);
  });

  it("stops before the first file when cancelled up front", async () => {
    const world = makeWorld();
    world.options.token.cancel();
    const result = await analyzeBatch([item("a"), item("b")], world.options);

    expect(result.cancelled).toBe(true);
    expect(world.jobs).toHaveLength(0);
    expect(world.saved).toHaveLength(0);
    expect(result.analyses.size).toBe(0);
    expect(result.failures).toEqual([]); // a cancel is not a failure
  });

  it("stops mid-batch on cancel and keeps the finished work", async () => {
    const world = makeWorld(new Map(), (job) => {
      if (job.mediaId === "b") {
        world.options.token.cancel(); // the Cancel button lands during file b
        return Promise.reject(new Error("Analysis cancelled."));
      }
      return Promise.resolve(analysisFor(job.mediaId, job.windowSec));
    });
    const result = await analyzeBatch([item("a"), item("b"), item("c")], world.options);

    expect(result.cancelled).toBe(true);
    expect(result.failures).toEqual([]);
    expect(result.analyses.has("a")).toBe(true); // already written stays
    expect(result.analyses.has("b")).toBe(false);
    expect(result.analyses.has("c")).toBe(false); // never started
    expect(world.saved).toHaveLength(1);
    expect(world.jobs).toHaveLength(2); // a ran, b rejected, c never ran
  });

  it("reports file counts and within-file fractions (Stage 07 progress)", async () => {
    const world = makeWorld();
    await analyzeBatch([item("a"), item("b")], world.options);

    expect(world.progress[0]).toMatchObject({ done: 0, total: 2, current: "a.mp4", fraction: 0 });
    expect(world.progress.some((p) => p.current === "a.mp4" && p.fraction === 0.5)).toBe(true);
    const last = world.progress[world.progress.length - 1];
    expect(last).toMatchObject({ done: 2, total: 2, current: null, fraction: 1 });
    const doneMarks = world.progress.filter((p) => p.fraction === 1).map((p) => p.done);
    expect(doneMarks).toEqual([1, 2]);
  });
});

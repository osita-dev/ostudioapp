/**
 * Analysis worker entry (M4, Stage 09 step 2 / Stage 12 `workers/`): reads
 * the OPFS copy, samples tiny frames and audio with mediabunny, and returns
 * a MediaAnalysis. Entry-point glue like `main.tsx` — it may wire any layer
 * together, but all scoring maths lives in `analysis/` as pure functions.
 *
 * Stage 09 worker rules: Comlink RPC, messages carry ids and plain data
 * (the OPFS path is a string — no buffers cross the thread boundary), every
 * long job reports progress and can be cancelled.
 */
import * as Comlink from "comlink";
import { AudioBucketScorer } from "@/analysis/audioScore";
import { detectBeats, EnergyExtractor, type BeatJob } from "@/analysis/beats";
import { PeaksExtractor } from "@/analysis/peaks";
import type { AnalyzeJob } from "@/analysis/pipeline";
import { buildSpeechRanges } from "@/analysis/speech";
import { buildWindows } from "@/analysis/windows";
import { laplacianVariance, meanAbsDiff, meanLuma, toGray } from "@/analysis/visualScore";
import { config } from "@/config";
import type { AnalysisSample, BeatMap, MediaAnalysis } from "@/engine/types";
import { readOpfsFile } from "@/storage/opfs";

export interface AnalysisWorkerApi {
  analyze(job: AnalyzeJob, onProgress?: (fraction: number) => void): Promise<MediaAnalysis>;
  analyzeBeats(job: BeatJob, onProgress?: (fraction: number) => void): Promise<BeatMap>;
  cancel(): void;
}

const CANCELLED_MESSAGE = "Analysis cancelled.";
/** Sample timestamps are floats — same slack the export walker uses. */
const TIME_EPSILON = 1e-6;

let cancelRequested = false;

function throwIfCancelled(): void {
  if (cancelRequested) throw new Error(CANCELLED_MESSAGE);
}

/** One scored frame before the audio columns are joined in. */
interface RawSample {
  t: number;
  sharp: number;
  luma: number;
  motion: number;
}

async function analyze(
  job: AnalyzeJob,
  onProgress?: (fraction: number) => void,
): Promise<MediaAnalysis> {
  cancelRequested = false;
  if (typeof OffscreenCanvas === "undefined") {
    // Stage 10: feature detection first, with a clear message (Stage 15).
    throw new Error("This browser cannot analyse video automatically.");
  }

  const blob = await readOpfsFile(job.opfsPath);
  const { Input, BlobSource, VideoSampleSink, AudioSampleSink, ALL_FORMATS } = await import(
    "mediabunny"
  );
  const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
  const videoTrack = await input.getPrimaryVideoTrack();
  if (!videoTrack) throw new Error("This file has no video track to analyse.");

  const audioTrack = job.hasAudio ? await input.getPrimaryAudioTrack() : null;
  const videoWeight = audioTrack ? 0.7 : 1;
  const duration = Math.max(job.duration, 1e-6);
  const { sampleIntervalSec } = config.analysis;

  // ---- Video pass: one tiny frame per sample-grid step (Stage 07).
  const raw: RawSample[] = [];
  const sink = new VideoSampleSink(videoTrack);
  let canvas: OffscreenCanvas | null = null;
  let context: OffscreenCanvasRenderingContext2D | null = null;
  let previous: Float32Array | null = null;
  let nextGrid = 0;

  for await (const frame of sink.samples()) {
    throwIfCancelled();
    try {
      if (frame.timestamp + TIME_EPSILON < nextGrid) continue;

      const width = config.analysis.sampleWidthPx;
      const height = Math.max(
        1,
        Math.round((width * frame.displayHeight) / Math.max(1, frame.displayWidth)),
      );
      if (!context) {
        canvas = new OffscreenCanvas(width, height);
        context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) throw new Error("This browser cannot analyse video automatically.");
      } else if (canvas && (canvas.width !== width || canvas.height !== height)) {
        canvas.width = width;
        canvas.height = height;
      }

      context.clearRect(0, 0, width, height);
      // VideoSample.draw applies rotation and flip, so orientation matches preview.
      frame.draw(context, 0, 0, width, height);
      const gray = toGray(context.getImageData(0, 0, width, height).data, width, height);
      raw.push({
        t: frame.timestamp,
        sharp: laplacianVariance(gray, width, height),
        luma: meanLuma(gray),
        motion: previous ? meanAbsDiff(gray, previous) : 0,
      });
      previous = gray;

      // Advance the grid past this frame: a sparse clip yields one sample
      // per frame instead of a burst on the next keyframe.
      do {
        nextGrid += sampleIntervalSec;
      } while (nextGrid <= frame.timestamp + TIME_EPSILON);

      onProgress?.(Math.min(1, (Math.max(0, frame.timestamp) / duration) * videoWeight));
    } finally {
      frame.close();
    }
  }
  if (raw.length === 0) throw new Error("No frames could be read from this file.");

  // ---- Audio pass: loudness + voice-band ratio per grid bucket.
  const buckets = new Map<number, { loud: number; speech: number }>();
  if (audioTrack) {
    const audioSink = new AudioSampleSink(audioTrack);
    const scorer = new AudioBucketScorer(sampleIntervalSec);
    for await (const sample of audioSink.samples()) {
      throwIfCancelled();
      try {
        if (sample.numberOfFrames > 0 && sample.numberOfChannels > 0) {
          const size = sample.allocationSize({ planeIndex: 0, format: "f32" });
          const interleaved = new Float32Array(size / 4);
          sample.copyTo(interleaved, { planeIndex: 0, format: "f32" });
          scorer.addInterleaved(
            interleaved,
            sample.numberOfChannels,
            sample.timestamp,
            sample.sampleRate,
          );
        }
        const base = videoWeight;
        onProgress?.(
          Math.min(1, base + (1 - base) * (Math.max(0, sample.timestamp) / duration)),
        );
      } finally {
        sample.close();
      }
    }
    for (const [key, score] of scorer.result()) buckets.set(key, score);
  }

  throwIfCancelled();

  // ---- Join the passes on the grid and search the windows.
  const samples: AnalysisSample[] = raw.map((sample) => {
    const bucket = buckets.get(Math.floor(sample.t / sampleIntervalSec));
    return {
      t: sample.t,
      sharp: sample.sharp,
      luma: sample.luma,
      motion: sample.motion,
      loud: bucket ? bucket.loud : config.analysis.loudMinDb,
      speech: bucket ? bucket.speech : 0,
    };
  });

  onProgress?.(1);
  return {
    mediaId: job.mediaId,
    samples,
    windows: buildWindows(samples, { duration: job.duration, windowSec: job.windowSec }),
    speechRanges: buildSpeechRanges(samples, job.duration),
  };
}

const api: AnalysisWorkerApi = {
  analyze,
  /**
   * M5 (Stage 09 step 2): the uploaded music is decoded with the same
   * mediabunny pass pattern, streamed into the pure EnergyExtractor, and
   * the BeatMap comes back from detectBeats — progress and cancel included.
   */
  async analyzeBeats(job: BeatJob, onProgress?: (fraction: number) => void): Promise<BeatMap> {
    cancelRequested = false;
    const blob = await readOpfsFile(job.opfsPath);
    const { Input, BlobSource, AudioSampleSink, ALL_FORMATS } = await import("mediabunny");
    const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
    const audioTrack = await input.getPrimaryAudioTrack();
    if (!audioTrack) throw new Error("This file has no audio track to analyse.");

    const extractor = new EnergyExtractor();
    // M10: the waveform row's peaks pool from the same decoded chunks, so
    // one pass yields both the BeatMap and the music's own peaks.
    const peaks = new PeaksExtractor();
    const sink = new AudioSampleSink(audioTrack);
    const duration = Math.max(job.duration, 1e-6);
    for await (const sample of sink.samples()) {
      throwIfCancelled();
      try {
        if (sample.numberOfFrames > 0 && sample.numberOfChannels > 0) {
          const size = sample.allocationSize({ planeIndex: 0, format: "f32" });
          const interleaved = new Float32Array(size / 4);
          sample.copyTo(interleaved, { planeIndex: 0, format: "f32" });
          extractor.addInterleaved(
            interleaved,
            sample.numberOfChannels,
            sample.timestamp,
            sample.sampleRate,
          );
          peaks.addInterleaved(
            interleaved,
            sample.numberOfChannels,
            sample.timestamp,
            sample.sampleRate,
          );
        }
        onProgress?.(Math.min(1, Math.max(0, sample.timestamp) / duration));
      } finally {
        sample.close();
      }
    }

    throwIfCancelled();
    const detection = detectBeats(extractor.finish(), job.duration);
    onProgress?.(1);
    return { mediaId: job.mediaId, ...detection, peaks: peaks.finish() };
  },

  cancel(): void {
    cancelRequested = true;
  },
};

Comlink.expose(api);

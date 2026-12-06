/**
 * Export renderer (M3, Stage 09 step 9 / Stage 10 layer 4): walks every
 * output frame, draws it with the SAME render function preview uses (one
 * timeline, one render function), encodes through Mediabunny + WebCodecs and
 * streams the MP4 into OPFS — bytes land on disk as they are produced, so
 * export memory stays flat however long the video is (Stage 10 memory
 * safety). Decode rules from Stage 10: sequential sinks, every VideoSample
 * released the moment it is drawn, one clip at a time (two across a
 * crossfade).
 *
 * The mixed AudioBuffer is passed in from the store: audio is layer 5, below
 * this layer, and render never imports it (layering). Pixi, the texture
 * sources and Mediabunny are all imported lazily so the app's main chunk
 * stays light (Stage 10 performance budget).
 */
import type {
  AudioBufferSource as MediaAudioBufferSource,
  CanvasSource as MediaCanvasSource,
  Output as MediaOutput,
} from "mediabunny";
import { config } from "@/config";
import type { Project } from "@/engine/types";
import { exportRelativePath, removeOpfsFile } from "@/storage/opfs";
import { exportFrameCount, exportFrameTime } from "./exportSchedule";
import { loadLogo } from "./logoCache";
import type { PoolItem } from "./mediaPool";
import {
  activeSlotIndex,
  freezeCovering,
  projectDuration,
  sourceTimeAt,
  speedRateAt,
  transitionOverlap,
} from "./timeline";

export class ExportCancelled extends Error {
  constructor() {
    super("Export canceled.");
    this.name = "ExportCancelled";
  }
}

export interface ExportRequest {
  project: Project;
  media: PoolItem[];
  width: number;
  height: number;
  fps: number;
  videoBitrate: number;
  audioCodec: "aac" | "opus";
  /** Offline mix from the audio layer; null when the project has no sound. */
  mixedAudio: AudioBuffer | null;
  /** Streaming OPFS writer; Mediabunny closes it on finalize or cancel. */
  writable: FileSystemWritableFileStream;
  isCancelled(): boolean;
  onProgress(doneFrames: number, totalFrames: number): void;
}

export async function exportProject(request: ExportRequest): Promise<void> {
  const { project, width, height, fps } = request;
  const totalFrames = exportFrameCount(projectDuration(project), fps);
  if (totalFrames === 0) throw new Error("Nothing to export — this project has no frames.");

  const [mediabunny, { createStage }, { ExportTextures }] = await Promise.all([
    import("mediabunny"),
    import("./stage"),
    import("./exportTextures"),
  ]);
  const { Output, Mp4OutputFormat, StreamTarget, Quality, CanvasSource, AudioBufferSource } =
    mediabunny;

  const textures = new ExportTextures(request.media);
  const stage = await createStage(textures, {
    width,
    height,
    // Export reads each frame back: keep the WebGL drawing buffer alive
    // between renders (the preview never reads, so it keeps the fast default).
    preserveDrawingBuffer: true,
  });

  // P2-M9: decode the Details logo once, BEFORE the walk — every end-card
  // frame then draws the same bytes the preview showed (parity), and a slow
  // OPFS read can never miss the card's first frames.
  await loadLogo(project.details.logoMediaId);

  // A stable 2D canvas the encoder samples from: WebGL contents are only
  // guaranteed readable right after a render, so every frame is copied here
  // in the same task that drew it.
  const capture = document.createElement("canvas");
  capture.width = width;
  capture.height = height;
  const captureContext = capture.getContext("2d");
  if (!captureContext) {
    stage.destroy();
    textures.destroy();
    throw new Error("This browser could not prepare the export canvas.");
  }

  let output: MediaOutput | null = null;
  try {
    output = new Output({
      // fastStart false: moov metadata at the end, written monotonically —
      // no media chunks held in memory, which keeps the export flat.
      format: new Mp4OutputFormat({ fastStart: false }),
      target: new StreamTarget(request.writable),
    });

    const videoSource: MediaCanvasSource = new CanvasSource(capture, {
      codec: "avc",
      quality: new Quality({ bitrate: request.videoBitrate }),
    });
    output.addVideoTrack(videoSource, { frameRate: fps });

    let audioSource: MediaAudioBufferSource | null = null;
    if (request.mixedAudio) {
      audioSource = new AudioBufferSource({
        codec: request.audioCodec,
        quality: new Quality({ bitrate: config.export.audioBitrateBps }),
      });
      output.addAudioTrack(audioSource);
    }

    await output.start();

    // Audio first: its small, complete buffer lands before the frame walk
    // begins (Mediabunny's packet-buffering rule — adding it afterwards
    // would stall every video packet behind it).
    if (audioSource && request.mixedAudio) {
      await audioSource.add(request.mixedAudio);
      audioSource.close();
    }

    const byId = new Map(request.media.map((item) => [item.id, item]));
    const slots = project.slots;
    for (let index = 0; index < totalFrames; index++) {
      if (request.isCancelled()) throw new ExportCancelled();
      const time = exportFrameTime(index, fps);

      // Mirror the stage: the slot on screen, plus the outgoing half of a
      // crossfade so both textures stay decoded while they blend.
      let active = activeSlotIndex(slots, time);
      if (active < 0) active = time <= 0 ? 0 : slots.length - 1;
      const slot = slots[active];
      const prev = active > 0 ? slots[active - 1] : null;
      const overlap = prev ? transitionOverlap(prev, slot) : 0;
      const inFade = prev !== null && time >= slot.start && time - slot.start < overlap;
      const visible = inFade && prev ? [prev, slot] : [slot];

      for (const visibleSlot of visible) {
        const item = byId.get(visibleSlot.mediaId);
        if (!item) continue;
        const sourceTime = item.kind === "video" ? sourceTimeAt(visibleSlot, time, project.hits) : 0;
        // P2-M8 frame blending: while the slot plays slower than real time
        // the held sample crossfades toward the next one, so a 0.4× stretch
        // or a ramp renders as a clean slow ramp instead of stepping. 1× and
        // faster keep the exact Phase 1 frames (blend stays off), and a
        // freeze holds one sample like preview does.
        const blend =
          item.kind === "video" &&
          speedRateAt(visibleSlot, time) < 1 &&
          !freezeCovering(project.hits, time);
        await textures.ensure(item, sourceTime, blend);
      }
      textures.releaseExcept(visible.map((visibleSlot) => visibleSlot.mediaId));

      stage.renderFrame(project, time);
      captureContext.drawImage(stage.canvas, 0, 0, width, height);
      await videoSource.add(time, 1 / fps);
      request.onProgress(index + 1, totalFrames);
    }

    videoSource.close(); // no more frames — release the encoder early
    if (request.isCancelled()) throw new ExportCancelled();
    await output.finalize();
  } catch (error) {
    // Cancel or failure: release the encoder and drop the partial file so a
    // broken export can never be mistaken for a finished one.
    if (output && output.state !== "finalized") {
      await output.cancel().catch(() => {});
    }
    await request.writable.abort().catch(() => {});
    await removeOpfsFile(exportRelativePath()); // best effort, never throws
    throw error;
  } finally {
    stage.destroy();
    textures.destroy();
  }
}

/**
 * Export texture sources (M3, Stage 10 layer 4): the stage's texture
 * provider for export. Photos decode once at export-safe size; video frames
 * come from Mediabunny's sequential sample iterator — never from <video>
 * elements (Stage 10: "video elements for preview, decoded frames for
 * export"). One 2D canvas per clip is redrawn per frame and re-uploaded with
 * TextureSource.update(), so GPU memory stays constant however long the
 * export runs.
 *
 * Lifetime rules from Stage 10: every VideoSample is closed the moment it is
 * replaced or dropped (the iterator hands ownership to us), and
 * releaseExcept() closes everything the next frame does not need — one clip
 * steady-state, two across a crossfade (the one-clip budget with its
 * transient fade exception).
 */
import { CanvasSource, Texture } from "pixi.js";
import type { Input, VideoSample, VideoSampleSink } from "mediabunny";
import { config } from "@/config";
import type { PoolItem } from "./mediaPool";
import { readOpfsFile } from "@/storage/opfs";
import type { StageTextureSource } from "./stage";

/** Floating-point slack when comparing frame times (sample timestamps are floats). */
const TIME_EPSILON = 1e-6;

interface ClipFrame {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  texture: Texture;
}

interface ClipState {
  input: Input;
  sink: VideoSampleSink;
  iterator: AsyncGenerator<VideoSample, void, unknown>;
  /** The sample to draw: the last one at or before the requested time. */
  held: VideoSample | null;
  /** Lookahead: the first sample after `held` (not yet consumed). */
  next: VideoSample | null;
  ended: boolean;
  /** Last requested source time — a backwards jump restarts the iterator. */
  lastTarget: number;
  frame: ClipFrame | null;
}

export class ExportTextures implements StageTextureSource {
  private readonly items = new Map<string, PoolItem>();
  private readonly photos = new Map<string, Texture>();
  private readonly clips = new Map<string, ClipState>();

  constructor(media: PoolItem[]) {
    for (const item of media) this.items.set(item.id, item);
  }

  getTexture(id: string): Texture | null {
    return this.photos.get(id) ?? this.clips.get(id)?.frame?.texture ?? null;
  }

  /** Make sure the item's texture covers `sourceTime` (photos ignore it). */
  async ensure(item: PoolItem, sourceTime: number, blend = false): Promise<void> {
    if (item.kind === "photo") {
      await this.ensurePhoto(item);
      return;
    }

    let state = this.clips.get(item.id);
    if (state && sourceTime < state.lastTarget - TIME_EPSILON) {
      // The same clip is reused earlier on the timeline: sinks only walk
      // forwards, so reopen from the start.
      ExportTextures.dispose(state);
      this.clips.delete(item.id);
      state = undefined;
    }
    if (!state) state = await this.openClip(item);
    await this.advanceTo(state, sourceTime);
    this.drawFrame(state, blend ? ExportTextures.blendAlpha(state, sourceTime) : 0);
    state.lastTarget = sourceTime;
  }

  /** Close everything the upcoming frames do not need (Stage 10 budget). */
  releaseExcept(keepIds: Iterable<string>): void {
    const keep = new Set(keepIds);
    for (const [id, state] of this.clips) {
      if (keep.has(id)) continue;
      ExportTextures.dispose(state);
      this.clips.delete(id);
    }
    for (const [id, texture] of this.photos) {
      if (keep.has(id)) continue;
      texture.destroy(true);
      this.photos.delete(id);
    }
  }

  destroy(): void {
    this.releaseExcept([]);
  }

  private async openClip(item: PoolItem): Promise<ClipState> {
    const [{ Input, BlobSource, VideoSampleSink, ALL_FORMATS }, blob] = await Promise.all([
      import("mediabunny"),
      readOpfsFile(item.opfsPath),
    ]);
    const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
    const track = await input.getPrimaryVideoTrack();
    if (!track) throw new Error("This clip has no video track to export.");
    const sink = new VideoSampleSink(track);
    const state: ClipState = {
      input,
      sink,
      iterator: sink.samples(),
      held: null,
      next: null,
      ended: false,
      lastTarget: Number.NEGATIVE_INFINITY,
      frame: null,
    };
    this.clips.set(item.id, state);
    return state;
  }

  /** Advance the sequential iterator until `held` is the last sample at or before `target`. */
  private async advanceTo(state: ClipState, target: number): Promise<void> {
    for (;;) {
      if (!state.held) {
        const first = await ExportTextures.pull(state);
        if (!first) return; // no frames at all — the sprite stays hidden
        state.held = first;
        continue;
      }
      if (!state.next && !state.ended) {
        const sample = await ExportTextures.pull(state);
        if (sample) state.next = sample;
        else state.ended = true;
      }
      if (state.next && state.next.timestamp <= target + TIME_EPSILON) {
        state.held.close();
        state.held = state.next;
        state.next = null;
        continue;
      }
      return;
    }
  }

  private static async pull(state: ClipState): Promise<VideoSample | null> {
    const result = await state.iterator.next();
    return result.done ? null : result.value;
  }

  private drawFrame(state: ClipState, alpha = 0): void {
    const sample = state.held;
    if (!sample) return;
    const width = sample.displayWidth;
    const height = sample.displayHeight;

    if (!state.frame) {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("This browser could not prepare the export frames.");
      state.frame = {
        canvas,
        context,
        texture: new Texture({ source: new CanvasSource({ resource: canvas, width, height }) }),
      };
    } else if (state.frame.canvas.width !== width || state.frame.canvas.height !== height) {
      state.frame.canvas.width = width;
      state.frame.canvas.height = height;
      state.frame.texture.source.resize(width, height);
    }

    const { canvas, context, texture } = state.frame;
    context.clearRect(0, 0, canvas.width, canvas.height);
    // VideoSample.draw applies rotation and flip metadata itself, so every
    // orientation lands exactly as the preview shows it.
    sample.draw(context, 0, 0, width, height);
    // P2-M8 frame blending: while the slot plays slower than real time the
    // held sample crossfades into the next decoded one (alpha = where the
    // target sits between them), filling the gaps a held frame would repeat.
    // 1× and faster pass alpha 0, so their pixels stay exactly Phase 1.
    const next = state.next;
    if (alpha > 0 && next && next.displayWidth === width && next.displayHeight === height) {
      context.globalAlpha = alpha;
      next.draw(context, 0, 0, width, height);
      context.globalAlpha = 1;
    }
    texture.source.update();
  }

  /** How far the target sits toward the next sample — the blend weight. */
  private static blendAlpha(state: ClipState, target: number): number {
    const held = state.held;
    const next = state.next;
    if (!held || !next) return 0;
    const span = next.timestamp - held.timestamp;
    if (span <= TIME_EPSILON) return 0;
    return Math.min(1, Math.max(0, (target - held.timestamp) / span));
  }

  private async ensurePhoto(item: PoolItem): Promise<void> {
    if (this.photos.has(item.id)) return;
    const blob = await readOpfsFile(item.opfsPath);
    const url = URL.createObjectURL(blob);
    try {
      const image = new Image();
      image.src = url;
      await image.decode(); // EXIF orientation applied, same as preview
      // Cap decoded size so a huge still cannot blow up export memory
      // (config.export.maxPhotoSidePx, Stage 10).
      const longest = Math.max(image.naturalWidth, image.naturalHeight);
      const scale = Math.min(1, config.export.maxPhotoSidePx / Math.max(1, longest));
      const width = Math.max(1, Math.round(image.naturalWidth * scale));
      const height = Math.max(1, Math.round(image.naturalHeight * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("This browser could not decode a photo for export.");
      context.drawImage(image, 0, 0, width, height);
      this.photos.set(
        item.id,
        new Texture({ source: new CanvasSource({ resource: canvas, width, height }) }),
      );
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  /** Close a clip's iterator (queued samples) and the samples we hold. */
  private static dispose(state: ClipState): void {
    state.held?.close();
    state.next?.close();
    state.held = null;
    state.next = null;
    void state.iterator.return().catch(() => {
      // The input was disposed underneath us — its queued samples are gone too.
    });
  }
}

/**
 * Preview player (M2, Stage 10 layer 4): drives the stage from the audio
 * clock (Stage 07: "preview runs from an audio clock so picture and sound
 * stay in sync"). The Web Audio clock is the master; video elements follow,
 * and one that drifts farther than config.playback.syncThresholdMs is
 * re-seeked. The UI touches this class only through store/playerStore
 * (Stage 10: "the UI never talks to ... render code directly except through
 * store actions and a small player interface").
 *
 * Pixi and the media pool are imported dynamically so the app's main chunk
 * stays light (Stage 10 performance budget).
 */
import { config } from "@/config";
import type { Project } from "@/engine/types";
import { PreviewAudio } from "@/audio/previewGraph";
import type { MediaPool, PoolItem } from "./mediaPool";
import {
  activeSlotIndex,
  projectDuration,
  sourceTimeAt,
  transitionOverlap,
} from "./timeline";

export type PlayerStatus = "idle" | "loading" | "ready" | "playing" | "paused" | "error";

export interface PlayerSnapshot {
  status: PlayerStatus;
  time: number;
  duration: number;
  error: string | null;
}

const IDLE: PlayerSnapshot = { status: "idle", time: 0, duration: 0, error: null };

interface StageHandle {
  renderFrame(project: Project, time: number): void;
  destroy(): void;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export class PreviewPlayer {
  private audio = new PreviewAudio();
  private pool: MediaPool | null = null;
  private stage: StageHandle | null = null;
  private project: Project | null = null;
  private media = new Map<string, PoolItem>();
  private snapshot: PlayerSnapshot = IDLE;
  private epoch = 0; // guards async work that outlives a destroy()
  private raf = 0;
  private clockAnchor = 0; // audio-clock time at this.offset
  private offset = 0; // project time at the anchor
  private time = 0; // last project time rendered
  private lastEmittedTenth = -1;

  onSnapshot: (snapshot: PlayerSnapshot) => void = () => {};

  async attach(container: HTMLElement, project: Project, media: PoolItem[]): Promise<void> {
    this.teardown();
    const epoch = ++this.epoch;
    this.project = project;
    this.media = new Map(media.map((item) => [item.id, item]));
    const duration = projectDuration(project);
    this.offset = 0;
    this.time = 0;
    this.lastEmittedTenth = -1;
    this.emit({ status: "loading", time: 0, duration, error: null });

    if (project.slots.length === 0) {
      this.emit({
        status: "error",
        time: 0,
        duration: 0,
        error: "Nothing to preview — this batch had no playable photos or videos.",
      });
      return;
    }

    try {
      const [{ createStage }, { MediaPool }] = await Promise.all([
        import("./stage"),
        import("./mediaPool"),
      ]);
      const pool = new MediaPool(this.audio);
      const stage = await createStage(pool, {
        width: config.preview.width,
        height: config.preview.height,
        container,
      });
      if (epoch !== this.epoch) {
        // destroy() ran while we were loading — clean up and leave.
        stage.destroy();
        pool.destroy();
        return;
      }
      this.pool = pool;
      this.stage = stage;

      // The first slot must be open before we claim "ready" (Stage 15:
      // a file that will not open is a clear message, never a blank frame).
      const first = project.slots[0];
      this.pinAround(0);
      const firstItem = this.media.get(first.mediaId);
      if (firstItem) await pool.load(firstItem);
      if (epoch !== this.epoch) return;

      this.update(0, false);
      this.emit({ status: "ready", time: 0, duration, error: null });
    } catch (error) {
      if (epoch !== this.epoch) return;
      this.emit({ status: "error", time: 0, duration, error: messageOf(error) });
    }
  }

  async play(): Promise<void> {
    if (!this.stage || this.snapshot.status === "error") return;
    if (this.snapshot.status === "playing") return;
    try {
      await this.audio.resume(); // user gesture: the Play button
    } catch (error) {
      this.emit({ ...this.snapshot, status: "error", error: messageOf(error) });
      return;
    }
    if (this.offset >= this.snapshot.duration) this.offset = 0; // replay from the top
    this.clockAnchor = this.audio.now();
    this.update(this.offset, true);
    this.emit({ ...this.snapshot, status: "playing", time: this.offset });
    this.loop();
  }

  pause(): void {
    if (this.snapshot.status !== "playing") return;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.offset = this.time;
    this.update(this.time, false);
    this.emit({ ...this.snapshot, status: "paused", time: this.time });
  }

  /**
   * Jump to a moment (Stage 06: dragging the timeline's playhead scrubs the
   * preview back and forth while editing). Playback continues from the new
   * position when it was playing; when paused it just renders the frame
   * there, and a later play() resumes from the same spot.
   */
  seek(t: number): void {
    if (!this.stage || this.snapshot.status === "error") return;
    const target = Math.max(0, Math.min(t, this.snapshot.duration));
    this.offset = target;
    if (this.snapshot.status === "playing") this.clockAnchor = this.audio.now();
    this.update(target, this.snapshot.status === "playing");
    this.emit({ ...this.snapshot, time: target });
  }

  destroy(): void {
    this.teardown();
    this.epoch++;
    this.emit({ ...IDLE });
  }

  private teardown(): void {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.pool?.forEachVideo((_, video) => {
      if (!video.paused) video.pause();
    });
    this.stage?.destroy();
    this.stage = null;
    this.pool?.destroy();
    this.pool = null;
    this.project = null;
    this.audio.destroy();
  }

  private loop(): void {
    const step = () => {
      const project = this.project;
      if (!project) return;
      const t = this.offset + (this.audio.now() - this.clockAnchor);
      if (t >= this.snapshot.duration) {
        this.finish();
        return;
      }
      this.update(t, true);
      this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }

  private finish(): void {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.offset = this.snapshot.duration;
    this.update(this.snapshot.duration, false);
    this.emit({ ...this.snapshot, status: "paused", time: this.snapshot.duration });
  }

  /** Pin the slots around `index`, open anything missing, sync, render, emit. */
  private update(t: number, playing: boolean): void {
    const project = this.project;
    const pool = this.pool;
    const stage = this.stage;
    if (!project || !pool || !stage) return;
    const slots = project.slots;
    if (slots.length === 0) return;

    // Before the first slot or at/after the end: hold the nearest edge.
    let index = activeSlotIndex(slots, t);
    if (index < 0) index = t <= 0 ? 0 : slots.length - 1;
    this.time = t;
    this.pinAround(index);

    const slot = slots[index];
    const prev = index > 0 ? slots[index - 1] : null;
    const overlap = prev ? transitionOverlap(prev, slot) : 0;
    const inFade = prev !== null && t >= slot.start && t - slot.start < overlap;

    if (pool.hasFailed(slot.mediaId)) {
      // The clip on screen cannot open: stop with a clear message (Stage 15).
      if (this.raf) cancelAnimationFrame(this.raf);
      this.raf = 0;
      this.emit({
        ...this.snapshot,
        status: "error",
        time: t,
        error: "This file could not be opened for preview.",
      });
      return;
    }

    const activeId = slot.mediaId;
    pool.forEachVideo((id, video) => {
      const target = id === activeId ? slot : inFade && prev ? prev : null;
      if (!target) {
        if (!video.paused) video.pause();
        return;
      }
      const desired = sourceTimeAt(target, t);
      if (Math.abs(video.currentTime - desired) > config.playback.syncThresholdMs / 1000) {
        try {
          video.currentTime = desired; // picture follows the audio clock
        } catch {
          // not seekable yet — the next frame retries
        }
      }
      // Only the clip on screen carries sound; the outgoing half of a fade is
      // muted (Stage 07 M10 will replace this with the real mix).
      video.muted = id !== activeId;
      if (!playing) {
        if (!video.paused) video.pause();
      } else if (video.paused) {
        void video.play().catch(() => {
          // Autoplay policy: stays paused, re-seeks keep its frame correct.
        });
      }
    });

    stage.renderFrame(project, t);
    this.emitTime(t);
  }

  /** Media the next frames need; the pool never evicts pinned items. */
  private pinAround(index: number): void {
    const project = this.project;
    const pool = this.pool;
    if (!project || !pool) return;
    const ids = new Set<string>();
    const wanted: PoolItem[] = [];
    for (const i of [index - 1, index, index + 1]) {
      const slot = project.slots[i];
      if (!slot) continue;
      const item = this.media.get(slot.mediaId);
      if (!item) continue;
      ids.add(item.id);
      if (!pool.has(item.id) && !pool.hasFailed(item.id)) wanted.push(item);
    }
    pool.setPinned(ids);
    for (const item of wanted) {
      void pool.load(item).catch((error) => {
        // Only the clip on screen must report; a missing neighbour just skips
        // until it becomes active, where update() surfaces the same message.
        const active = project.slots[activeSlotIndex(project.slots, this.time)] ?? project.slots[0];
        if (active?.mediaId === item.id && this.snapshot.status !== "error") {
          this.emit({ ...this.snapshot, status: "error", error: messageOf(error) });
        }
      });
    }
  }

  /** Emit at tenths so the UI updates ten times a second, not sixty. */
  private emitTime(t: number): void {
    const tenth = Math.floor(t * 10);
    if (tenth === this.lastEmittedTenth) return;
    this.lastEmittedTenth = tenth;
    this.emit({ ...this.snapshot, time: t });
  }

  private emit(snapshot: PlayerSnapshot): void {
    this.snapshot = snapshot;
    this.onSnapshot(snapshot);
  }
}

/**
 * Media pool for preview (M2, Stage 10): "Preview uses a small pool of HTML
 * video elements as Pixi textures" — never more than
 * config.video.previewPoolSize video elements alive at once. Photos are
 * decoded once, downscaled to preview size (plus push-in headroom) and cached
 * with an LRU bound. Loads are serialized so eviction can never race a load,
 * and a file that fails is remembered instead of retried every frame.
 */
import { Texture } from "pixi.js";
import { config } from "@/config";
import { readOpfsFile } from "@/storage/opfs";
import type { PreviewAudio } from "@/audio/previewGraph";

export interface PoolItem {
  id: string;
  kind: "video" | "photo";
  opfsPath: string;
}

interface VideoEntry {
  video: HTMLVideoElement;
  url: string;
  texture: Texture;
  used: number;
}

interface PhotoEntry {
  texture: Texture;
  used: number;
}

export class MediaPool {
  private videos = new Map<string, VideoEntry>();
  private photos = new Map<string, PhotoEntry>();
  private pinned = new Set<string>();
  private failed = new Set<string>();
  private clock = 0;
  private queue: Promise<void> = Promise.resolve();
<<<<<<< HEAD

  constructor(private readonly audio: PreviewAudio) {}
=======
  private readonly audio: PreviewAudio;

  constructor(audio: PreviewAudio) {
    this.audio = audio;
  }
>>>>>>> 7ebfd1e (first commit)

  has(id: string): boolean {
    return this.videos.has(id) || this.photos.has(id);
  }

  /** True when a load for this id already failed in this session. */
  hasFailed(id: string): boolean {
    return this.failed.has(id);
  }

  getTexture(id: string): Texture | null {
    return this.videos.get(id)?.texture ?? this.photos.get(id)?.texture ?? null;
  }

  /** Remember that `id` was just used (LRU order). */
  touch(id: string): void {
    const used = ++this.clock;
    const video = this.videos.get(id);
    if (video) video.used = used;
    const photo = this.photos.get(id);
    if (photo) photo.used = used;
  }

  /** Media the next frames need — the pool never evicts these. */
  setPinned(ids: Iterable<string>): void {
    this.pinned = new Set(ids);
  }

  /** Load one item (idempotent, serialized). Rejects with a message fit for the UI. */
  load(item: PoolItem): Promise<void> {
    if (this.has(item.id) || this.failed.has(item.id)) {
      this.touch(item.id);
      return Promise.resolve();
    }
    const run = this.queue.then(async () => {
      if (this.has(item.id)) {
        this.touch(item.id);
        return;
      }
      try {
        if (item.kind === "video") await this.loadVideo(item);
        else await this.loadPhoto(item);
      } catch (error) {
        this.failed.add(item.id);
        throw error instanceof Error ? error : new Error(String(error));
      }
    });
    // Keep the chain alive even when this load fails.
    this.queue = run.catch(() => {});
    return run;
  }

  /** Visit every live video element (play/pause/mute sync). */
  forEachVideo(visit: (id: string, video: HTMLVideoElement) => void): void {
    for (const [id, entry] of this.videos) visit(id, entry.video);
  }

  private async loadVideo(item: PoolItem): Promise<void> {
    this.makeRoom(this.videos, config.video.previewPoolSize);
    const url = URL.createObjectURL(await readOpfsFile(item.opfsPath));
    try {
      const video = document.createElement("video");
      video.playsInline = true;
      video.preload = "auto";
      video.src = url;
      await waitUntilReady(video);
      this.audio.attach(video);
      this.videos.set(item.id, { video, url, texture: Texture.from(video), used: ++this.clock });
    } catch (error) {
      URL.revokeObjectURL(url);
      throw error;
    }
  }

  private async loadPhoto(item: PoolItem): Promise<void> {
    this.makeRoom(this.photos, config.playback.imageCacheSize);
    const url = URL.createObjectURL(await readOpfsFile(item.opfsPath));
    try {
      const image = new Image();
      image.src = url;
      await image.decode(); // rejects for unreadable files
      this.photos.set(item.id, { texture: Texture.from(downscale(image)), used: ++this.clock });
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  /** Evict least-recently-used unpinned entries until there is room for one more. */
  private makeRoom<T extends { used: number }>(entries: Map<string, T>, limit: number): void {
    while (entries.size >= limit) {
      let victim: string | null = null;
      let victimUsed = Number.POSITIVE_INFINITY;
      for (const [id, entry] of entries) {
        if (!this.pinned.has(id) && entry.used < victimUsed) {
          victim = id;
          victimUsed = entry.used;
        }
      }
      // Everything is pinned: the player keeps pins within the pool budget,
      // so this only happens if a caller misuses the pool — prefer a small
      // overshoot over blanking the clip that is on screen.
      if (!victim) return;
      if (this.videos.has(victim)) this.dropVideo(victim);
      else this.dropPhoto(victim);
    }
  }

  private dropVideo(id: string): void {
    const entry = this.videos.get(id);
    if (!entry) return;
    entry.video.pause();
    entry.video.removeAttribute("src");
    entry.video.load(); // release the decoder
    entry.texture.destroy(true);
    URL.revokeObjectURL(entry.url);
    this.videos.delete(id);
  }

  private dropPhoto(id: string): void {
    const entry = this.photos.get(id);
    if (!entry) return;
    entry.texture.destroy(true);
    this.photos.delete(id);
  }

  /** Tear everything down: pause, release decoders, revoke URLs, free textures. */
  destroy(): void {
    for (const id of [...this.videos.keys()]) this.dropVideo(id);
    for (const [id] of [...this.photos]) this.dropPhoto(id);
    this.pinned.clear();
    this.failed.clear();
  }
}

function waitUntilReady(video: HTMLVideoElement): Promise<void> {
  return new Promise((resolve, reject) => {
    if (video.readyState >= 2) {
      resolve();
      return;
    }
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error("This file took too long to open for preview."));
    }, config.playback.loadTimeoutMs);
    const done = () => {
      cleanup();
      resolve();
    };
    const fail = () => {
      cleanup();
      reject(new Error("This file could not be opened for preview."));
    };
    const cleanup = () => {
      clearTimeout(timer);
      video.removeEventListener("loadeddata", done);
      video.removeEventListener("error", fail);
    };
    video.addEventListener("loadeddata", done);
    video.addEventListener("error", fail);
  });
}

/**
 * Decode a photo down so its longest side fits the preview plus the push-in
 * headroom (config.presets.pushInZoom), keeping memory flat no matter how
 * large the original is.
 */
function downscale(image: HTMLImageElement): HTMLCanvasElement {
  const longestSide = config.preview.height * config.presets.pushInZoom;
  const naturalLongest = Math.max(image.naturalWidth, image.naturalHeight);
  const scale = Math.min(1, longestSide / naturalLongest);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser could not prepare a photo for preview.");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

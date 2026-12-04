/**
 * Small player interface (M2, Stage 12 layer 6): the UI drives preview only
 * through these actions and this snapshot (Stage 10: "the UI never talks to
 * ... render code directly except through store actions and a small player
 * interface"). The PreviewPlayer instance lives outside React; snapshots are
 * pushed into zustand as they happen.
 */
import { create } from "zustand";
import {
  PreviewPlayer,
  type AttachSound,
  type PlayerSnapshot,
} from "@/render/previewPlayer";
import type { Project } from "@/engine/types";
import type { PoolItem } from "@/render/mediaPool";

const IDLE: PlayerSnapshot = { status: "idle", time: 0, duration: 0, error: null };

let player: PreviewPlayer | null = null;

interface PlayerStore extends PlayerSnapshot {
  attach(
    container: HTMLElement,
    project: Project,
    media: PoolItem[],
    sound?: AttachSound,
  ): Promise<void>;
  toggle(): Promise<void>;
  pause(): void;
  seek(time: number): void;
  destroy(): void;
}

export const usePlayerStore = create<PlayerStore>((set) => ({
  ...IDLE,
  attach: async (container, project, media, sound) => {
    player ??= new PreviewPlayer();
    player.onSnapshot = (snapshot) => set(snapshot);
    await player.attach(container, project, media, sound);
  },
  toggle: async () => {
    if (!player) return;
    if (usePlayerStore.getState().status === "playing") player.pause();
    else await player.play();
  },
  pause: () => {
    // The export sheet opens on a paused preview (M3): nothing moves behind
    // the dimmed backdrop while the sheet is up.
    player?.pause();
  },
  seek: (time) => {
    // Scrubbing: the timeline's playhead drags to a moment (Stage 06).
    player?.seek(time);
  },
  destroy: () => {
    player?.destroy();
    player = null;
    set(IDLE);
  },
}));

/**
 * Export store (M3, Stage 12 layer 6): sheet state, settings, support check,
 * progress, cancel and save/share (Stage 07: "progress and cancel exist for
 * export"). The UI never talks to the renderer directly — it calls these
 * actions (Stage 10: UI → store → render). The offline mix comes from the
 * audio layer and is handed to the renderer as data: no layer imports across
 * the list (Stage 10).
 */
import { create } from "zustand";
import { config } from "@/config";
import { mixOffline } from "@/audio/offlineMix";
import { exportSizeFor } from "@/render/canvasFit";
import { checkExportSupport, type ExportSupport } from "@/media/codecSupport";
import { exportProject, ExportCancelled } from "@/render/exportRenderer";
import { estimateExportBytes, videoBitrateFor } from "@/render/exportSchedule";
import { projectDuration } from "@/render/timeline";
import { exportRelativePath, openOpfsWritable, readOpfsFile } from "@/storage/opfs";
import { loadSoundExtras, useAppStore } from "@/store/appStore";

export type ExportPhase = "idle" | "checking" | "running" | "done" | "error";

export interface ExportResult {
  path: string;
  fileName: string;
  bytes: number;
  /** Whether the OS share sheet accepts this file (the Share button's gate). */
  shareable: boolean;
}

/** Cancel flag for the run in progress (module state, like the player instance). */
let cancelled = false;

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * The export frame for the chosen resolution (M12, FR-29): the resolution's
 * SHORT side, scaled to the project's canvas shape — 1080p stays 1080×1920
 * at the default 9:16, 1080×1080 at 1:1, 1920×1080 at 16:9. Falls back to
 * the default canvas when no project is open (the sheet only runs with one).
 */
function exportDims(resolutionWidth: number): { width: number; height: number } {
  const project = useAppStore.getState().activeProject;
  const canvas = project?.canvas ?? { width: config.canvas.width, height: config.canvas.height };
  return exportSizeFor(canvas, resolutionWidth);
}

/** "O Studio 20261203-1432.mp4" — the owner's export naming (M3). */
function exportFileName(): string {
  const now = new Date();
  const pad = (value: number): string => String(value).padStart(2, "0");
  return (
    `O Studio ${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}` +
    `-${pad(now.getHours())}${pad(now.getMinutes())}.mp4`
  );
}

/** Whether this browser can hand the finished file to the OS share sheet. */
function canShareFiles(files: File[]): boolean {
  try {
    return typeof navigator.share === "function" && navigator.canShare?.({ files }) === true;
  } catch {
    return false;
  }
}

function currentDuration(): number {
  const project = useAppStore.getState().activeProject;
  return project ? projectDuration(project) : 0;
}

interface ExportStore {
  open: boolean;
  phase: ExportPhase;
  /** Null while a check is in flight; ok:false carries the Flow J message. */
  support: ExportSupport | null;
  resolutionWidth: number;
  fps: number;
  progress: number; // 0..1
  error: string | null;
  result: ExportResult | null;
  estimatedBytes: number;

  openSheet(): void;
  closeSheet(): void;
  setResolution(width: number): void;
  setFps(fps: number): void;
  refreshSupport(): Promise<void>;
  start(): Promise<void>;
  cancel(): void;
  save(): Promise<void>;
  share(): Promise<boolean>;
}

export const useExportStore = create<ExportStore>((set, get) => ({
  open: false,
  phase: "idle",
  support: null,
  resolutionWidth: config.export.defaultWidth,
  fps: config.export.defaultFps,
  progress: 0,
  error: null,
  result: null,
  estimatedBytes: 0,

  openSheet: () => {
    const { resolutionWidth, fps } = get();
    set({
      open: true,
      phase: "checking",
      support: null,
      error: null,
      result: null,
      progress: 0,
      estimatedBytes: estimateExportBytes(currentDuration(), resolutionWidth, fps),
    });
    void get().refreshSupport();
  },

  closeSheet: () => {
    if (get().phase === "running") return; // cancel lives on the progress panel
    cancelled = false;
    set({
      open: false,
      phase: "idle",
      support: null,
      progress: 0,
      error: null,
      result: null,
    });
  },

  setResolution: (width) => {
    set({
      resolutionWidth: width,
      support: null, // stale check — the start button waits for the fresh one
      estimatedBytes: estimateExportBytes(currentDuration(), width, get().fps),
    });
    void get().refreshSupport();
  },

  setFps: (fps) => {
    set({
      fps,
      support: null,
      estimatedBytes: estimateExportBytes(currentDuration(), get().resolutionWidth, fps),
    });
    void get().refreshSupport();
  },

  refreshSupport: async () => {
    const { resolutionWidth, fps } = get();
    const { width, height } = exportDims(resolutionWidth);
    const support = await checkExportSupport({
      width,
      height,
      fps,
      bitrate: videoBitrateFor(resolutionWidth, fps),
    });
    // The sheet may have closed or the settings moved on — apply only a
    // result that still describes what is on screen.
    if (!get().open || resolutionWidth !== get().resolutionWidth || fps !== get().fps) return;
    set({ support, phase: get().phase === "checking" ? "idle" : get().phase });
  },

  start: async () => {
    const { support, resolutionWidth, fps, phase } = get();
    const project = useAppStore.getState().activeProject;
    const media = useAppStore.getState().previewMedia;
    if (!project || !media || !support?.ok || phase === "running") return;

    cancelled = false;
    // The frame follows the project's canvas shape; the bitrate table keys
    // on the resolution's short side, which is what the sheet picked.
    const { width, height } = exportDims(resolutionWidth);
    set({ phase: "running", progress: 0, error: null, result: null });

    // Keep the screen awake while a phone encodes (best effort: a denied
    // wake lock is not an export failure).
    let wakeLock: WakeLockSentinel | null = null;
    try {
      if (typeof navigator.wakeLock !== "undefined") {
        wakeLock = await navigator.wakeLock.request("screen");
      }
    } catch {
      wakeLock = null;
    }

    try {
      // M10: the same analyses and track path the preview mixed from —
      // loadSoundExtras reads them from one cache, so both paths decide
      // sound from identical inputs (done-when).
      const extras = await loadSoundExtras(project);
      const mixedAudio = await mixOffline(project, media, extras);
      const path = exportRelativePath();
      const writable = await openOpfsWritable(path);
      let lastPercent = -1;
      await exportProject({
        project,
        media,
        width,
        height,
        fps,
        videoBitrate: videoBitrateFor(resolutionWidth, fps),
        audioCodec: support.audioCodec ?? "aac",
        mixedAudio,
        writable,
        isCancelled: () => cancelled,
        onProgress: (done, total) => {
          // At most one React render per percent, not one per frame.
          const percent = total > 0 ? Math.min(100, Math.floor((done / total) * 100)) : 0;
          if (percent === lastPercent) return;
          lastPercent = percent;
          set({ progress: percent / 100 });
        },
      });
      const blob = await readOpfsFile(path);
      const fileName = exportFileName();
      set({
        phase: "done",
        progress: 1,
        result: {
          path,
          fileName,
          bytes: blob.size,
          shareable: canShareFiles([new File([blob], fileName, { type: "video/mp4" })]),
        },
      });
    } catch (error) {
      if (error instanceof ExportCancelled) set({ phase: "idle", progress: 0 });
      else {
        // Keep the full stack in the console: the sheet only shows the message.
        console.error("Export failed:", error);
        set({ phase: "error", error: messageOf(error) });
      }
    } finally {
      cancelled = false;
      if (wakeLock) await wakeLock.release().catch(() => {});
    }
  },

  cancel: () => {
    if (get().phase === "running") cancelled = true;
  },

  save: async () => {
    const { result } = get();
    if (!result) return;
    const blob = await readOpfsFile(result.path);
    const url = URL.createObjectURL(blob);
    try {
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = result.fileName;
      anchor.click();
    } finally {
      // The download starts synchronously with the click, so the object URL
      // can be released shortly after without interrupting it.
      window.setTimeout(() => URL.revokeObjectURL(url), config.export.revokeUrlDelayMs);
    }
  },

  share: async () => {
    const { result } = get();
    if (!result) return false;
    try {
      const blob = await readOpfsFile(result.path);
      const file = new File([blob], result.fileName, { type: "video/mp4" });
      if (!canShareFiles([file])) return false;
      await navigator.share({ files: [file] });
      return true;
    } catch (error) {
      // A dismissed share sheet is not a failure: no toast, nothing to fix.
      return error instanceof DOMException && error.name === "AbortError";
    }
  },
}));

/**
 * App store (M1–M6): screen navigation, the pending selection from the
 * picker, import progress, the post-import analysis phase (FR-9), the M6
 * length sheet (Flow A step 4, FR-10: it opens while analysis runs), the
 * music upload with its beat search (M5, Stage 05 Flow G), and the sample
 * Project that opens the editor after a batch (M2 entry path, until M7's
 * builder takes over). Store actions are the only way the UI drives
 * imports, analysis, the length choice and music (Stage 09 step 5,
 * Stage 12 layering).
 */
import { create } from "zustand";
import { nanoid } from "nanoid";
import { analyzeBatch, CancelToken, type AnalysisRunner } from "@/analysis/pipeline";
import { createAnalysisRunner, createBeatRunner, type WorkerRunner } from "@/analysis/client";
import type { BeatJob } from "@/analysis/beats";
import { config } from "@/config";
import { importFile } from "@/media/importFile";
import { kindFromFile, type MediaKind, type PickerTab } from "@/media/metadata";
import type { FittingItem, LengthChoice } from "@/engine/fitting";
import { buildSampleProject } from "@/engine/sampleProject";
import type { BeatMap, MediaAnalysis, Project } from "@/engine/types";
import type { PoolItem } from "@/render/mediaPool";
import { getAnalysis, putAnalysis, putBeatMap, type MediaItem } from "@/storage/db";

export type Screen = "home" | "stage" | "picker" | "editor";

export interface PendingItem {
  id: string;
  file: File;
  kind: MediaKind;
  selected: boolean;
}

export interface ImportFailure {
  name: string;
  reason: string;
}

export interface ImportProgress {
  total: number;
  done: number;
  /** File currently being imported, or null between files. */
  current: string | null;
  failures: ImportFailure[];
}

export interface ImportResult {
  imported: number;
  failures: ImportFailure[];
  /** Videos whose analysis failed — they still import, trimmed from the head (Flow J). */
  analysisFailures: ImportFailure[];
}

/** Progress of the analysis phase that runs right after an import (FR-9). */
export interface AnalysisProgress {
  total: number;
  done: number;
  current: string | null;
  /** 0..1 within the current file. */
  fraction: number;
}

/** M5 music upload phases (Stage 07: analysis shows progress and Cancel). */
export type MusicPhase = "idle" | "importing" | "analyzing";

interface AppState {
  screen: Screen;
  /** Picker tab (All / Video / Photo), kept so it survives re-renders. */
  pickerTab: PickerTab;
  pending: PendingItem[];
  importing: ImportProgress | null;
  /** Non-null while the post-import analysis phase runs (M4). */
  analyzing: AnalysisProgress | null;
  /** Set when an import batch finishes, so the toast can announce it once. */
  importResult: ImportResult | null;
  /** The sample Project the editor plays (M2), built from the last batch. */
  activeProject: Project | null;
  /** OPFS-backed media for activeProject, handed straight to the player. */
  previewMedia: PoolItem[] | null;
  /** M5: the music attached to activeProject (Stage 08 Project.music). */
  musicTrack: MediaItem | null;
  /** M5: the cached BeatMap of musicTrack, null until beats are found. */
  beatMap: BeatMap | null;
  musicPhase: MusicPhase;
  /** 0..1 within the current music phase. */
  musicFraction: number;
  /** M6: the open length sheet — the imported items the options derive from. */
  lengthSheet: { items: FittingItem[] } | null;

  setScreen(screen: Screen): void;
  setPickerTab(tab: PickerTab): void;
  chooseFiles(files: File[]): void;
  togglePending(id: string): void;
  clearPending(): void;
  startImport(): Promise<void>;
  /** Stage 07: analysis is cancellable — stops between files and in the worker. */
  cancelAnalysis(): void;
  clearImportResult(): void;
  /** M5 Flow G: import a music file, attach it, find and cache its beats. */
  uploadMusic(file: File): Promise<void>;
  /** M5: stop the running beat search; the track detaches (Stage 07). */
  cancelMusic(): void;
  /** M5: detach the current music from the project. */
  removeMusic(): void;
  /** M6: open the length sheet; resolves with the choice when Build is pressed (Flow A). */
  openLengthSheet(items: FittingItem[]): Promise<LengthChoice>;
  /** M6: Build — closes the sheet and hands the choice to the waiting import batch. */
  confirmLength(choice: LengthChoice): void;
}

/**
 * The one import run's cancellation handles. Module-level because the Cancel
 * button lives in the picker while the batch runs inside `startImport`.
 */
let activeToken: CancelToken | null = null;
let activeRunner: AnalysisRunner | null = null;

/** The one music upload's handles, same pattern as the import batch. */
let musicToken: CancelToken | null = null;
let musicRunner: WorkerRunner<BeatJob, BeatMap> | null = null;

/**
 * The one length sheet's promise (M6): startImport opens the sheet while
 * analysis runs and continues only when Build resolves it (Flow A step 4).
 */
let lengthResolve: ((choice: LengthChoice) => void) | null = null;
let lengthPromise: Promise<LengthChoice> | null = null;

/** A project without its music (M5 cancel/remove paths). */
function withoutMusic(project: Project | null): Project | null {
  if (!project || !project.music) return project;
  const rest = { ...project };
  delete rest.music;
  return rest;
}

export const useAppStore = create<AppState>((set, get) => ({
  screen: "home",
  pickerTab: "all",
  pending: [],
  importing: null,
  analyzing: null,
  importResult: null,
  activeProject: null,
  previewMedia: null,
  musicTrack: null,
  beatMap: null,
  musicPhase: "idle",
  musicFraction: 0,
  lengthSheet: null,

  setScreen: (screen) => set({ screen }),
  setPickerTab: (pickerTab) => set({ pickerTab }),

  chooseFiles: (files) => {
    const items: PendingItem[] = files
      .map((file) => {
        const kind = kindFromFile(file.name, file.type);
        return kind ? { id: nanoid(), file, kind, selected: true } : null;
      })
      .filter((item): item is PendingItem => item !== null);
    set({ pending: items, screen: items.length > 0 ? "picker" : get().screen });
  },

  togglePending: (id) =>
    set((state) => ({
      pending: state.pending.map((item) =>
        item.id === id ? { ...item, selected: !item.selected } : item,
      ),
    })),

  clearPending: () => set({ pending: [], screen: "stage" }),

  startImport: async () => {
    const { pending, importing } = get();
    const selected = pending.filter((item) => item.selected);
    if (importing || selected.length === 0) return;

    const failures: ImportFailure[] = [];
    const imported: Awaited<ReturnType<typeof importFile>>[] = [];
    set({ importing: { total: selected.length, done: 0, current: null, failures: [] } });

    let done = 0;
    for (const item of selected) {
      set({
        importing: { total: selected.length, done, current: item.file.name, failures: [...failures] },
      });
      try {
        imported.push(await importFile(item.file));
      } catch (error) {
        failures.push({
          name: item.file.name,
          reason: error instanceof Error ? error.message : String(error),
        });
      }
      done += 1;
      set({
        importing: { total: selected.length, done, current: null, failures: [...failures] },
      });
    }

    // M2 entry path: the batch's files back a hand-written sample Project
    // that opens straight in the editor (Stage 05 Flow A step 6); M7's
    // builder takes this hand-off over. The Project carries the length
    // sheet's choice (M6: Project.targetLength / fitMode).
    const usable = imported.filter(
      (item): item is (typeof imported)[number] & { kind: "video" | "photo" } =>
        item.kind === "video" || item.kind === "photo",
    );

    set({ importing: null });

    // M6, Flow A step 4 + FR-10: the length sheet opens while the analysis
    // phase runs behind it — the batch continues only when the user has
    // built AND analysis is done. No footage (everything failed): no sheet,
    // the default choice applies (Flow J keeps this path unchanged).
    const sheetPromise =
      usable.length > 0
        ? get().openLengthSheet(usable.map(({ kind, duration }) => ({ kind, duration })))
        : Promise.resolve<LengthChoice>({
            targetLength: "auto",
            fitMode: config.length.defaultFitMode,
          });

    // M4 (FR-9): right after import, the system finds the usable part of
    // each video with the Stage 07 rules. The results are cached per media
    // id (never computed twice) and the sample project below starts each
    // video at its best window. Stage 05 Flow A step 3 — the phase shows
    // progress with Cancel, visible behind the length sheet.
    const analysisPromise = (async () => {
      const videos = usable.filter(
        (item): item is (typeof usable)[number] & { kind: "video" } =>
          item.kind === "video" && item.duration > 0,
      );
      const analyses = new Map<string, MediaAnalysis>();
      let analysisFailures: ImportFailure[] = [];
      if (videos.length > 0) {
        const token = new CancelToken();
        const runner = createAnalysisRunner();
        activeToken = token;
        activeRunner = runner;
        set({ analyzing: { total: videos.length, done: 0, current: null, fraction: 0 } });
        try {
          const result = await analyzeBatch(
            videos.map((item) => ({
              id: item.id,
              name: item.name,
              opfsPath: item.opfsPath,
              duration: item.duration,
              hasAudio: item.hasAudio,
            })),
            {
              windowSec: config.sample.videoSliceSec,
              store: { load: getAnalysis, save: putAnalysis },
              runner,
              token,
              onProgress: (progress) =>
                set({
                  analyzing: {
                    total: progress.total,
                    done: progress.done,
                    current: progress.current,
                    fraction: progress.fraction,
                  },
                }),
            },
          );
          for (const [id, analysis] of result.analyses) analyses.set(id, analysis);
          analysisFailures = result.failures;
        } catch (error) {
          // Analysis never blocks the import itself (Flow J): name the problem.
          analysisFailures = [
            {
              name: "video analysis",
              reason: error instanceof Error ? error.message : String(error),
            },
          ];
        } finally {
          runner.dispose();
          activeToken = null;
          activeRunner = null;
          set({ analyzing: null });
        }
      }
      return { analyses, failures: analysisFailures };
    })();

    const [choice, analysis] = await Promise.all([sheetPromise, analysisPromise]);

    const project = buildSampleProject(usable, {
      analyses: analysis.analyses,
      length: choice,
    });
    const playable = project.slots.length > 0;

    set({
      pending: [],
      activeProject: playable ? project : null,
      previewMedia: playable
        ? usable
            .filter((item) => project.mediaIds.includes(item.id))
            .map((item) => ({ id: item.id, kind: item.kind, opfsPath: item.opfsPath }))
        : null,
      screen: playable ? "editor" : "home",
      // A fresh batch is a fresh project: no music carries over (M5).
      musicTrack: null,
      beatMap: null,
      musicPhase: "idle",
      musicFraction: 0,
      importResult: {
        imported: selected.length - failures.length,
        failures,
        analysisFailures: analysis.failures,
      },
    });
  },

  cancelAnalysis: () => {
    activeToken?.cancel();
    activeRunner?.cancel();
  },

  clearImportResult: () => set({ importResult: null }),

  uploadMusic: async (file) => {
    if (get().musicPhase !== "idle") return;
    const token = new CancelToken();
    const runner = createBeatRunner();
    musicToken = token;
    musicRunner = runner;

    try {
      set({ musicPhase: "importing", musicFraction: 0 });
      const item = await importFile(file); // probe first: never store an unreadable file
      if (token.cancelled) {
        set({ musicPhase: "idle", musicFraction: 0 });
        return;
      }

      // Attach to the project the moment the file is safely stored, then
      // find beats with visible progress and Cancel (Stage 07, Flow G).
      set((state) => ({
        musicTrack: item,
        beatMap: null,
        musicPhase: "analyzing" as const,
        musicFraction: 0,
        activeProject: state.activeProject
          ? { ...state.activeProject, music: { mediaId: item.id, offset: 0 } }
          : state.activeProject,
      }));

      const beatMap = await runner.run(
        { mediaId: item.id, opfsPath: item.opfsPath, duration: item.duration },
        (fraction) => set({ musicFraction: fraction }),
      );
      await putBeatMap(beatMap); // cached per media id (Stage 07/08)

      // Drop the result if the track was replaced or removed meanwhile.
      set((state) =>
        state.musicTrack?.id === item.id
          ? { beatMap, musicPhase: "idle" as const, musicFraction: 1 }
          : { musicPhase: "idle" as const, musicFraction: 0 },
      );
    } catch (error) {
      if (token.cancelled) {
        // The user asked to stop: the track detaches entirely (Stage 07).
        set((state) => ({
          musicTrack: null,
          beatMap: null,
          musicPhase: "idle" as const,
          musicFraction: 0,
          activeProject: withoutMusic(state.activeProject),
        }));
        return;
      }
      // Flow J: the track stays attached without beats; the drawer toasts.
      set({ musicPhase: "idle", musicFraction: 0 });
      throw error;
    } finally {
      runner.dispose();
      musicToken = null;
      musicRunner = null;
    }
  },

  cancelMusic: () => {
    musicToken?.cancel();
    musicRunner?.cancel();
  },

  removeMusic: () => {
    musicToken?.cancel();
    musicRunner?.cancel();
    set((state) => ({
      musicTrack: null,
      beatMap: null,
      musicPhase: "idle",
      musicFraction: 0,
      activeProject: withoutMusic(state.activeProject),
    }));
  },

  openLengthSheet: (items) => {
    // One sheet per batch: repeat calls reuse the promise already waiting.
    lengthPromise ??= new Promise<LengthChoice>((resolve) => {
      lengthResolve = resolve;
    });
    set({ lengthSheet: { items } });
    return lengthPromise;
  },

  confirmLength: (choice) => {
    set({ lengthSheet: null });
    const resolve = lengthResolve;
    lengthResolve = null;
    lengthPromise = null;
    resolve?.(choice);
  },
}));

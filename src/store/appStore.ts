/**
 * App store (M1–M8): screen navigation, the pending selection from the
 * picker, import progress, the post-import analysis phase (FR-9), the M6
 * length sheet (Flow A step 4, FR-10: it opens while analysis runs), the M7
 * building screen (Flow A step 5: the real Engine v1 builder behind the four
 * named steps, with Cancel), the music upload with its beat search (M5,
 * Stage 05 Flow G — M7 re-snaps the edit to the beats it finds), and the M8
 * edits: shuffle, locks, the order toggle, style changes and undo/redo
 * (Flow D/F, Stage 09 step 7: one action, one history entry), and the M11
 * drafts: boot reopens the last active project, Home lists the device's
 * drafts, and every project change autosaves debounced (Flow H, FR-28).
 * Store actions are the only way the UI drives imports, analysis, the
 * length choice, building, music, edits and drafts (Stage 09 step 5,
 * Stage 12 layering).
 */
import { create } from "zustand";
import { nanoid } from "nanoid";
import {
  analyzeBatch,
  CancelToken,
  type AnalysisRunner,
  type BatchItem,
  type BatchProgress,
} from "@/analysis/pipeline";
import { createAnalysisRunner, createBeatRunner, type WorkerRunner } from "@/analysis/client";
import type { BeatJob } from "@/analysis/beats";
import { config } from "@/config";
import { importFile } from "@/media/importFile";
import { kindFromFile, type MediaKind, type PickerTab } from "@/media/metadata";
import type { FittingItem, LengthChoice } from "@/engine/fitting";
import {
  buildProject,
  fillFor,
  findBestParts,
  makeGrid,
  recipeSetup,
  refRate,
  resolveTargetLength,
  type BeatGrid,
  type BuildInputs,
  type BuildMediaInput,
  type LockedSlot,
} from "@/engine/build";
import { getRecipe } from "@/engine/recipes";
import { planText } from "@/engine/textPlan";
import {
  appendSlots,
  applyTrim,
  makeAddedSlot,
  moveSlot as moveSlotIn,
  removeSlot,
  reflow,
  toggleLock,
  trimFor,
  withPreset,
  type EditMedia,
  type PresetField,
  type TrimValues,
} from "@/engine/slotEdit";
import { DEFAULT_STYLE_ID, getStyle } from "@/engine/styles";
import type {
  AnalysisWindow,
  BeatMap,
  Details,
  MediaAnalysis,
  MixSettings,
  PresetRef,
  Project,
  TextItem,
} from "@/engine/types";
import { projectDuration } from "@/render/timeline";
import type { PoolItem } from "@/render/mediaPool";
import { getAllMedia, getAnalysis, getBeatMap, getMedia, putAnalysis, putBeatMap, type MediaItem } from "@/storage/db";
import {
  deleteDraft as deleteDraftRecord,
  duplicateDraft as duplicateDraftRecord,
  getActiveDraftId,
  getDraft,
  listDrafts as listDraftRecords,
  saveDraft,
  setActiveDraftId,
} from "@/storage/drafts";

export type Screen = "home" | "stage" | "picker" | "building" | "editor";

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

/** One Flow A building step (Stage 06 screen 4: named steps, ticking off). */
export interface BuildStep {
  id: string;
  label: string;
  done: boolean;
}

/** The Building screen's progress while Engine v1 runs (M7, Flow A step 5). */
export interface BuildingProgress {
  steps: BuildStep[];
  /** Index of the step currently running. */
  current: number;
}

/** M5 music upload phases (Stage 07: analysis shows progress and Cancel). */
export type MusicPhase = "idle" | "importing" | "analyzing";

/**
 * One undo step (M8): the project snapshot plus the build inputs it belongs
 * to, so undo restores seed, style and order coherently (Stage 07: "One
 * shuffle is one undo step").
 */
export interface HistoryEntry {
  project: Project;
  buildInputs: BuildInputs | null;
}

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
  /**
   * P2-M5 (ER-1): the Video Type the length sheet's chips hold — "auto"
   * (the hint picker) or a recipe id. Pre-build state, no undo needed.
   */
  videoType: string;
  /**
   * P2-M10 (Stage 06): the length sheet's Energy slider — null = follow the
   * selected recipe's default (the slider shows that default), a drag
   * stores the number. Pre-build state, no undo needed; the editor reads
   * Project.energy instead, so undo stays consistent.
   */
  energy: number | null;
  /** M7: non-null while the Building screen runs (Flow A step 5). */
  building: BuildingProgress | null;
  /** M7: what the active project was built from — Flow G re-snaps against it. */
  buildInputs: BuildInputs | null;
  /** M8: undo stack, newest last — one entry per project-changing action. */
  history: HistoryEntry[];
  /** M8: redo stack; a new action clears it. */
  future: HistoryEntry[];

  setScreen(screen: Screen): void;
  setPickerTab(tab: PickerTab): void;
  chooseFiles(files: File[]): void;
  togglePending(id: string): void;
  clearPending(): void;
  startImport(): Promise<void>;
  /** Stage 07: analysis is cancellable — stops between files and in the worker. */
  cancelAnalysis(): void;
  /** M7: Cancel on the Building screen — the batch returns to the length sheet. */
  cancelBuilding(): void;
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
  /**
   * P2-M5 (ER-1): tap a Video Type chip — pre-build state, so no undo step.
   * P2-M10 (Stage 06 "Editor tool row: add Type"): the same action in the
   * editor re-plans the unlocked slots with the new recipe (and optional
   * flavor) — one action, one history entry. Picking what is already set
   * spends no step (M8 rule).
   */
  setVideoType(id: string, flavorId?: string): void;
  /**
   * P2-M10 (Stage 06): the Energy slider — pre-build state (null = the
   * recipe's default); in the editor it rebuilds the unlocked slots with
   * the new Energy, one undo step.
   */
  setEnergy(value: number | null): void;
  /**
   * M8 Flow D (FR-15/16/19): re-run the engine with a new seed for the
   * unlocked slots. Returns false without a history entry when every slot is
   * locked — the drawer says so instead of shuffling.
   */
  shuffle(): boolean;
  /** M8 Flow F: rebuild the unlocked slots with `styleId`'s presets. */
  setStyle(styleId: string): void;
  /** M8 FR-18: the Keep order / Random order toggle the next shuffle uses. */
  setKeepOrder(keepOrder: boolean): void;
  /** M8 FR-19: Lock all / Unlock all — one action, one history entry. */
  setLockedAll(locked: boolean): void;
  /** M9 Flow E: one preset dropdown change on one slot — one undo step. */
  setSlotPreset(index: number, field: PresetField, value: PresetRef | null, media: EditMedia): void;
  /** M9 FR-9: commit a trim gesture (already clamped by slotEdit's drag math). */
  trimSlot(index: number, next: TrimValues): void;
  /** M9 FR-26: move a slot to another position — one undo step. */
  moveSlot(from: number, to: number): void;
  /** M9 FR-26: delete a slot — one undo step (the last clip stays, flagged). */
  deleteSlot(index: number): void;
  /** M9 Flow D: toggle one slot's lock icon — one undo step. */
  toggleSlotLock(index: number): void;
  /** M10 Sound drawer (FR-20/21/22): one committed change — one undo step. */
  setMix(patch: Partial<MixSettings>): void;

  /** M12 (FR-27): one text title — returns the new id (or null); one undo step. */
  addText(): string | null;
  updateText(id: string, patch: Partial<Omit<TextItem, "id">>): void;
  removeText(id: string): void;

  /**
   * P2-M9 Details sheet: commit a patch (undefined clears a key) — one
   * undo step — and re-plan the engine's text from the new Details. The
   * user's own Text-drawer titles are kept verbatim.
   */
  setDetails(patch: Partial<Details>): void;
  /** P2-M9: import/clear the Details logo (a photo file, or null to remove). */
  setLogo(file: File | null): Promise<{ ok: boolean; reason?: string }>;

  /** M12 (FR-24): the Canvas drawer's ratio — recomputes every slot fill. */
  setCanvas(ratioId: string): Promise<void>;

  /** M12 (FR-13): apply an effect / speed preset across the timeline. */
  setEffectAll(effect: PresetRef | null): void;
  setSpeedAll(speed: PresetRef): Promise<void>;
  /** M9 FR-26: import more media with the red + and append it to the end. */
  addMedia(files: File[]): Promise<{ added: number; failures: ImportFailure[] }>;
  /** M9: swap a slot's clip for a newly imported file — one undo step. */
  replaceSlotMedia(index: number, file: File): Promise<{ ok: boolean; reason?: string }>;
  /** M8: step back exactly one action (Stage 07: one shuffle is one step). */
  undo(): void;
  /** M8: step forward again after an undo. */
  redo(): void;

  /** M11 Flow H: the device's draft list for Home (FR-28). */
  drafts: Project[];
  /** M11: boot — reopen the last active draft (Flow H step 1). Runs once. */
  init(): Promise<void>;
  /** M11: reload the draft list from storage (Home, after a menu action). */
  refreshDrafts(): Promise<void>;
  /** M11: open a draft — the editor restores exactly (Flow H step 3). */
  openDraft(id: string): Promise<{ ok: boolean; reason?: string }>;
  /** M11: the card's ⋮ menu — delete this draft (Flow H). */
  deleteDraft(id: string): Promise<void>;
  /** M11: the card's ⋮ menu — duplicate this draft (Flow H). */
  duplicateDraft(id: string): Promise<void>;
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

/** M7: the Building screen's Cancel flag (same pattern as the import batch). */
let buildCancel = false;

/** Flow A step 5 — the brief's four named building steps, in order. */
const BUILD_STEPS: ReadonlyArray<{ id: string; label: string }> = [
  { id: "reading", label: "Reading clips" },
  { id: "best-parts", label: "Finding best parts" },
  { id: "beats", label: "Finding beats" },
  { id: "edit", label: "Building edit" },
];

/** One turn of the event loop: React commits and the browser paints. */
function hold(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** A friendly message for a caught import/analysis error (Flow J). */
function reasonOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * FR-9 for one batch of videos (Stage 07 rules), with progress and Cancel.
 * Shared by the initial import (Flow A step 3) and M9's add / replace media
 * (Flow E): the results land in the same per-media-id cache either way. A
 * failure never blocks the callers — they fall back to the head slice
 * (Flow J) and name the problem in their failures list.
 */
async function analyzeVideos(
  videos: BatchItem[],
  token: CancelToken,
  runner: AnalysisRunner,
  onProgress: (progress: BatchProgress) => void,
): Promise<{ analyses: Map<string, MediaAnalysis>; failures: ImportFailure[] }> {
  if (videos.length === 0) return { analyses: new Map(), failures: [] };
  try {
    const result = await analyzeBatch(videos, {
      windowSec: config.sample.videoSliceSec,
      store: { load: getAnalysis, save: putAnalysis },
      runner,
      token,
      onProgress,
    });
    return { analyses: new Map(result.analyses), failures: result.failures };
  } catch (error) {
    // Analysis never blocks the import itself (Flow J): name the problem.
    return {
      analyses: new Map(),
      failures: [{ name: "video analysis", reason: reasonOf(error) }],
    };
  }
}

/** A project without its music (M5 cancel/remove paths). */
function withoutMusic(project: Project | null): Project | null {
  if (!project || !project.music) return project;
  const rest = { ...project };
  delete rest.music;
  return rest;
}

/**
 * What a lock pins, by slot index (M8 FR-16/17): derived from the project
 * itself, so locks travel with the edit through shuffle, style changes and
 * music re-snaps. Clip, trimmed part and duration — nothing else.
 */
function locksFrom(project: Project): Map<number, LockedSlot> {
  const locks = new Map<number, LockedSlot>();
  project.slots.forEach((slot, index) => {
    if (slot.locked) {
      locks.set(index, {
        mediaId: slot.mediaId,
        sourceIn: slot.sourceIn,
        sourceOut: slot.sourceOut,
        duration: slot.duration,
        speed: slot.speed,
      });
    }
  });
  return locks;
}

/**
 * P2-M9: a rebuild re-derives the planner's items from Details (they follow
 * the recipe and the seed) but keeps the user's own Text-drawer titles
 * verbatim — the two sets are told apart by TextItem.origin, so shuffle,
 * style and music re-snap never eat a manual title and never carry a stale
 * planned word.
 */
function manualText(items: readonly TextItem[]): TextItem[] {
  return items.filter((item) => item.origin !== "plan");
}

/**
 * A rebuilt edit (M8 shuffle / style change) keeps what the user owns: mix,
 * manual text, name and the attached track — the engine step re-rolls
 * everything else (Stage 09 step 7: the action reruns the engine for its
 * slots). The rebuilt project already carries the freshly planned text and
 * the Details from buildInputs (P2-M9).
 */
function carryOver(rebuilt: Project, active: Project): Project {
  return {
    ...rebuilt,
    mix: active.mix,
    text: [...manualText(active.text), ...rebuilt.text],
    name: active.name,
    ...(active.music ? { music: active.music } : {}),
  };
}

/**
 * M8 undo (Stage 07: "One shuffle is one undo step"; Stage 09 step 7: one
 * store action produces one history entry): a snapshot of the project and
 * its build inputs before the action, newest last. A new action clears the
 * redo branch — history moves forward, not sideways. Capped by
 * config.history.limit (oldest dropped first).
 */
function withHistory(state: {
  history: HistoryEntry[];
  future: HistoryEntry[];
  activeProject: Project | null;
  buildInputs: BuildInputs | null;
}): Pick<AppState, "history" | "future"> {
  if (!state.activeProject) return { history: state.history, future: state.future };
  const entry: HistoryEntry = { project: state.activeProject, buildInputs: state.buildInputs };
  return {
    history: [...state.history, entry].slice(-config.history.limit),
    future: [],
  };
}

/**
 * M10 Flow G: attaching a track switches the balance to the audible default
 * (flagged call — Stage 08's 0 = original only would leave music silent);
 * detaching returns to original-only. The rest of the mix (ducking switch,
 * double tick) is always the user's own. A beats-found re-snap of the track
 * already attached leaves a balance the user has since moved alone.
 */
function balanceFor(active: Project, music: { mediaId: string; offset: number } | undefined): MixSettings {
  const balance = music
    ? active.music?.mediaId === music.mediaId
      ? active.mix.balance
      : config.sound.balanceWithMusic
    : 0;
  return balance === active.mix.balance ? active.mix : { ...active.mix, balance };
}

/**
 * M7 Flow G: rebuild the edit from the batch's inputs against `beatMap` (or
 * the default tempo grid when it is null), keeping the user's mix, text and
 * name — "beats are found, the edit re-snaps to them" (Stage 05 Flow G).
 * When no inputs are stored (nothing built this session), only the music
 * field moves.
 */
function resnapProject(
  state: { activeProject: Project | null; buildInputs: BuildInputs | null },
  beatMap: BeatMap | null,
  music?: { mediaId: string; offset: number },
): Project | null {
  const { activeProject, buildInputs } = state;
  if (!activeProject) return activeProject;
  const mix = balanceFor(activeProject, music);
  if (!buildInputs) {
    if (music) return { ...activeProject, music, mix };
    const stripped = withoutMusic(activeProject);
    return stripped ? { ...stripped, mix } : null;
  }
  const rebuilt = buildProject({
    ...buildInputs,
    beatMap,
    // M8: the re-snap keeps locked slots pinned and the order toggle (FR-16).
    locks: locksFrom(activeProject),
    keepOrder: activeProject.keepOrder,
  });
  const merged = {
    ...rebuilt,
    mix,
    // P2-M9: the re-plan lands with the new beats; manual titles ride along.
    text: [...manualText(activeProject.text), ...rebuilt.text],
    name: activeProject.name,
  };
  return music ? { ...merged, music } : merged;
}

/**
 * M10: what the audio paths need beyond the Project itself — each slot's
 * cached analysis (ducking reads its speechRanges) and the attached track's
 * OPFS path (preview and export decode the same bytes). Analyses are cached
 * per media id for the session, so every preview re-attach after a trim or
 * reorder reads IndexedDB once; a record that does not exist yet is simply
 * not cached, so the next call retries after analysis lands.
 */
const analysisCache = new Map<string, MediaAnalysis>();

export async function loadSoundExtras(project: Project): Promise<{
  analyses: ReadonlyMap<string, MediaAnalysis>;
  musicPath: string | null;
}> {
  const analyses = new Map<string, MediaAnalysis>();
  for (const id of new Set(project.slots.map((slot) => slot.mediaId))) {
    const cached = analysisCache.get(id);
    if (cached) {
      analyses.set(id, cached);
      continue;
    }
    try {
      const analysis = await getAnalysis(id);
      if (analysis) {
        analysisCache.set(id, analysis);
        analyses.set(id, analysis);
      }
    } catch {
      // No record: that clip simply ducks nothing (silent / still media).
    }
  }
  const { musicTrack } = useAppStore.getState();
  const musicPath =
    musicTrack && project.music && musicTrack.id === project.music.mediaId
      ? musicTrack.opfsPath
      : null;
  return { analyses, musicPath };
}

/**
 * M11 Flow H step 3: put a stored Project back into the editor exactly as
 * it was left. Everything around the Project is reconstructed from
 * IndexedDB records written during import and build — the preview pool
 * (including Flow C's skipped clips), the music track with its cached
 * beats, and the build inputs, so shuffle / style / music re-snap keep
 * working after a reload (FR-28 "restores exactly"). Any record that is
 * gone degrades to what remains instead of throwing; a corrupt draft never
 * crashes the app — the caller stays on Home.
 */
async function restoreProject(project: Project): Promise<boolean> {
  try {
    // The pool: every batch item still on the device (the skipped ones
    // stay candidates, exactly like the end of a fresh build).
    const ids = [...new Set([...project.mediaIds, ...project.skippedMediaIds])];
    const records = (await Promise.all(ids.map((id) => getMedia(id)))).filter(
      (item): item is MediaItem & { kind: "video" | "photo" } =>
        item !== undefined && item.kind !== "audio",
    );
    const pool: PoolItem[] = records.map(({ id, kind, opfsPath }) => ({ id, kind, opfsPath }));

    // Music: the track record plus its cached beats (Stage 08 stores).
    const musicTrack = project.music ? ((await getMedia(project.music.mediaId)) ?? null) : null;
    const beatMap = project.music ? ((await getBeatMap(project.music.mediaId)) ?? null) : null;

    // Build inputs rebuilt from the same records, so the M8 actions run on
    // a restored session exactly as they ran on the built one.
    const analyses = new Map<string, MediaAnalysis>();
    for (const item of records) {
      const analysis = await getAnalysis(item.id);
      if (analysis) {
        analyses.set(item.id, analysis);
        analysisCache.set(item.id, analysis);
      }
    }
    const buildInputs: BuildInputs = {
      media: records.map(({ id, kind, duration, width, height }) => ({
        id,
        kind,
        duration,
        width,
        height,
      })),
      length: { targetLength: project.targetLength, fitMode: project.fitMode },
      analyses,
      beatMap,
      styleId: project.style,
      seed: project.seed,
      now: project.createdAt,
      projectId: project.id,
      keepOrder: project.keepOrder,
      locks: locksFrom(project),
      // P2-M5 / P4: restore replays the recipe that already ran — Auto
      // re-resolves only on a full rebuild, so a draft reopens exactly as
      // it was saved (resolved null = pre-recipe draft stays recipe-less).
      recipeId: project.recipeId,
      recipe: project.resolved ? getRecipe(project.resolved.recipeId) ?? undefined : undefined,
      recipeReason: project.resolved?.reason,
      flavorId: project.flavorId,
      energy: project.energy,
      // P2-M9: Details ride along so a reopened draft re-plans text on the
      // next shuffle / style change exactly like the session that saved it.
      details: project.details,
    };

    useAppStore.setState({
      screen: "editor",
      activeProject: project,
      previewMedia: pool,
      musicTrack,
      beatMap,
      musicPhase: "idle",
      musicFraction: 0,
      buildInputs,
      // A reopened draft starts a fresh undo history (M8: history is
      // session-scoped — flagged M11 call, not persisted across reloads).
      history: [],
      future: [],
      pending: [],
      importing: null,
      analyzing: null,
      lengthSheet: null,
      building: null,
    });
    return true;
  } catch {
    return false;
  }
}

/** M11 boot: only the first `init()` call may reopen a draft. */
let booted = false;

/** M11 autosave: the one pending draft write (debounced). */
let saveTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * M11 Flow H (FR-28): write the active project as a device draft and mark
 * it as the draft boot reopens. Failures (private mode, quota) never
 * interrupt the session — the next change simply tries again.
 */
async function persistActiveDraft(): Promise<void> {
  const project = useAppStore.getState().activeProject;
  if (!project) return;
  try {
    await saveDraft(project);
    await setActiveDraftId(project.id);
  } catch {
    // No storage: the session continues without a draft write.
  }
}

/** Debounce after the last project change (config.storage.autosaveMs). */
function scheduleDraftSave(): void {
  if (saveTimer !== null) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    void persistActiveDraft();
  }, config.storage.autosaveMs);
}

/** Write now (tab hidden / page going away) instead of losing the tail. */
function flushDraftSave(): void {
  if (saveTimer !== null) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  void persistActiveDraft();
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
  videoType: "auto", // P2-M5: Auto first and selected (ER-1)
  energy: null, // P2-M10: untouched = the selected recipe's default
  building: null,
  buildInputs: null,
  history: [],
  future: [],
  drafts: [],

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

    // M7 entry path: the batch's files back a real Engine v1 build that opens
    // straight in the editor (Stage 05 Flow A steps 5–6). The Project carries
    // the length sheet's choice (M6: Project.targetLength / fitMode).
    const usable = imported.filter(
      (item): item is (typeof imported)[number] & { kind: "video" | "photo" } =>
        item.kind === "video" || item.kind === "photo",
    );
    const fittingItems = usable.map(({ kind, duration }) => ({ kind, duration }));

    // P2-M5: a new batch starts on Auto (ER-1 "Auto first and selected");
    // the cancel loop below re-opens the sheet without re-entering here, so
    // a choice made for this batch survives a cancelled build. P2-M10: a
    // fresh batch also drops any Energy the last one dragged.
    set({ importing: null, videoType: "auto", energy: null });

    // M6, Flow A step 4 + FR-10: the length sheet opens while the analysis
    // phase runs behind it — the batch continues only when the user has
    // built AND analysis is done. No footage (everything failed): no sheet,
    // the default choice applies (Flow J keeps this path unchanged).
    const sheetPromise =
      usable.length > 0
        ? get().openLengthSheet(fittingItems)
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
      const videos = usable
        .filter(
          (item): item is (typeof usable)[number] & { kind: "video" } =>
            item.kind === "video" && item.duration > 0,
        )
        .map((item) => ({
          id: item.id,
          name: item.name,
          opfsPath: item.opfsPath,
          duration: item.duration,
          hasAudio: item.hasAudio,
        }));
      if (videos.length === 0) {
        return { analyses: new Map<string, MediaAnalysis>(), failures: [] as ImportFailure[] };
      }

      const token = new CancelToken();
      const runner = createAnalysisRunner();
      activeToken = token;
      activeRunner = runner;
      set({ analyzing: { total: videos.length, done: 0, current: null, fraction: 0 } });
      try {
        return await analyzeVideos(videos, token, runner, (progress) =>
          set({
            analyzing: {
              total: progress.total,
              done: progress.done,
              current: progress.current,
              fraction: progress.fraction,
            },
          }),
        );
      } finally {
        runner.dispose();
        activeToken = null;
        activeRunner = null;
        set({ analyzing: null });
      }
    })();

    const [choice, analysis] = await Promise.all([sheetPromise, analysisPromise]);

    // M7, Flow A step 5 (Stage 06 screen 4): the Building screen runs the
    // brief's four named steps while the real builder works. Every step is
    // engine work; the yields let React paint the step first, and each step
    // is held for config.build.minStepMs so the named progress view is
    // actually seen and Cancel stays reachable (no artificial work). Null
    // means the user cancelled — the batch goes back to the length sheet.
    const runBuild = async (inputs: BuildInputs): Promise<Project | null> => {
      buildCancel = false;
      const steps = BUILD_STEPS.map((step) => ({ ...step, done: false }));
      set({ screen: "building", building: { steps, current: 0 } });

      let target = 0;
      let windows: Map<string, AnalysisWindow> | null = null;
      let grid: BeatGrid | null = null;
      let project: Project | null = null;

      // P2-M5: the same recipe setup the builder uses — the grid step has to
      // agree with buildProject, or parts.grid would silently drop the
      // recipe's fallback BPM and its flavor's style (an Auto pick would
      // cut to the wrong tempo).
      const setup = recipeSetup(inputs);
      const gridStyle = getStyle(inputs.styleId ?? setup.styleId ?? DEFAULT_STYLE_ID);
      const makeBuildGrid = (): BeatGrid =>
        makeGrid(gridStyle, target, inputs.beatMap ?? null, setup.recipe?.fallbackBpm);

      for (let i = 0; i < steps.length; i += 1) {
        const startedAt = Date.now();
        await hold(0); // paint this step as the current one before its work
        if (buildCancel) break;

        const step = steps[i]!;
        if (step.id === "reading") {
          target = resolveTargetLength(inputs.media, inputs.length);
        } else if (step.id === "best-parts") {
          windows = findBestParts(inputs.media, inputs.analyses);
        } else if (step.id === "beats") {
          grid = makeBuildGrid();
        } else {
          project = buildProject(inputs, {
            windows: windows ?? findBestParts(inputs.media, inputs.analyses),
            grid: grid ?? makeBuildGrid(),
          });
        }
        if (buildCancel) break;

        steps[i] = { ...step, done: true };
        set({ building: { steps: [...steps], current: Math.min(i + 1, steps.length - 1) } });
        const left = config.build.minStepMs - (Date.now() - startedAt);
        if (left > 0) await hold(left);
        if (buildCancel) break;
      }

      set({ building: null });
      return buildCancel ? null : project;
    };

    const buildMedia: BuildMediaInput[] = usable.map(({ id, kind, duration, width, height }) => ({
      id,
      kind,
      duration,
      width,
      height,
    }));

    let project: Project | null = null;
    let builtInputs: BuildInputs | null = null;

    if (usable.length === 0) {
      // No footage (Flow J): the default choice builds an empty project —
      // no building screen, exactly as the pre-M7 path (home below).
      builtInputs = {
        media: [],
        length: choice,
        analyses: analysis.analyses,
        seed: config.build.defaultSeed,
        now: Date.now(),
        projectId: nanoid(),
        // P2-M5: with no footage the picker resolves nothing (Flow J keeps
        // the empty build recipe-less), but the setting rides along.
        recipeId: get().videoType,
        // P2-M10: the sheet's Energy rides too — undefined = the recipe's
        // own default (buildProject's rule).
        energy: get().energy ?? undefined,
      };
      project = buildProject(builtInputs);
    } else {
      let currentChoice = choice;
      for (;;) {
        const inputs: BuildInputs = {
          media: buildMedia,
          length: currentChoice,
          analyses: analysis.analyses,
          seed: config.build.defaultSeed,
          now: Date.now(),
          projectId: nanoid(),
          // P2-M5 (ER-1): the Video Type the sheet's chips hold — read per
          // attempt so the cancel loop's re-pick builds with the new chip.
          recipeId: get().videoType,
          // P2-M10: the sheet's Energy — read per attempt like the chip;
          // null rides as undefined so the recipe's default applies.
          energy: get().energy ?? undefined,
        };
        project = await runBuild(inputs);
        if (project) {
          builtInputs = inputs;
          break;
        }
        // Cancel returns to the picker with the length sheet re-opened for
        // this batch (the promise was consumed); the loop builds again.
        set({ screen: "picker" });
        currentChoice = await get().openLengthSheet(fittingItems);
      }
    }

    const playable = (project?.slots.length ?? 0) > 0;

    set({
      pending: [],
      activeProject: playable ? project : null,
      buildInputs: playable ? builtInputs : null,
      // A fresh batch starts a fresh undo history (M8).
      history: [],
      future: [],
      // Every batch item stays in the pool: skipped clips can be added back
      // (Flow C) and a music re-snap can re-select slots (Flow G, M8).
      previewMedia: playable
        ? usable.map((item) => ({ id: item.id, kind: item.kind, opfsPath: item.opfsPath }))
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

  cancelBuilding: () => {
    buildCancel = true;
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
      // find beats with visible progress and Cancel (Stage 07, Flow G). The
      // M7 re-snap keeps the edit consistent while they are searched: the
      // track is attached under the default tempo grid until its beats land.
      set((state) => ({
        musicTrack: item,
        beatMap: null,
        musicPhase: "analyzing" as const,
        musicFraction: 0,
        activeProject: resnapProject(state, null, { mediaId: item.id, offset: 0 }),
      }));

      const beatMap = await runner.run(
        { mediaId: item.id, opfsPath: item.opfsPath, duration: item.duration },
        (fraction) => set({ musicFraction: fraction }),
      );
      await putBeatMap(beatMap); // cached per media id (Stage 07/08)

      // Drop the result if the track was replaced or removed meanwhile; with
      // it, the edit re-snaps to the track's beats (M7 Flow G: beats found →
      // cuts land on them, mix/text/name untouched).
      set((state) =>
        state.musicTrack?.id === item.id
          ? {
              beatMap,
              musicPhase: "idle" as const,
              musicFraction: 1,
              activeProject: resnapProject(state, beatMap, { mediaId: item.id, offset: 0 }),
            }
          : { musicPhase: "idle" as const, musicFraction: 0 },
      );
    } catch (error) {
      if (token.cancelled) {
        // The user asked to stop: the track detaches entirely (Stage 07),
        // and the edit re-snaps back to the default tempo grid (M7).
        set((state) => ({
          musicTrack: null,
          beatMap: null,
          musicPhase: "idle" as const,
          musicFraction: 0,
          activeProject: resnapProject(state, null),
        }));
        return;
      }
      // Flow J: the track stays attached without beats; the drawer toasts.
      // The attach step already put the edit on the default grid, so the
      // project and beatMap state agree — nothing to re-snap here.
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
    // Detaching the track also drops its beat grid: the edit re-snaps to
    // the default tempo (M7 Flow G), keeping mix/text/name.
    set((state) => ({
      musicTrack: null,
      beatMap: null,
      musicPhase: "idle",
      musicFraction: 0,
      activeProject: resnapProject(state, null),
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

  setVideoType: (id, flavorId) => {
    const { activeProject, buildInputs, beatMap } = get();
    // The length sheet's chip: pre-build state, no history (P2-M5).
    if (!activeProject || !buildInputs) {
      set({ videoType: id });
      return;
    }
    set({ videoType: id });
    // P2-M10 Stage 06: in the editor the same pick re-plans the unlocked
    // slots — one action, one undo step, on the seams setStyle/shuffle use
    // (locks and keepOrder ride along; the seed is NOT re-rolled, so the
    // recipe alone is the change). Picking what is set spends no step.
    const nextFlavor =
      flavorId ?? (id === activeProject.recipeId ? activeProject.flavorId : "");
    if (activeProject.recipeId === id && activeProject.flavorId === nextFlavor) return;
    // A flavor pick carries its base style: the recipe setup derives it too,
    // but an explicit Style-drawer pick would otherwise mask the flavor.
    const recipe = getRecipe(id === "auto" ? activeProject.resolved?.recipeId ?? "" : id);
    const flavor = flavorId ? recipe?.flavors.find((row) => row.id === flavorId) ?? null : null;
    const styleId = flavor ? flavor.baseStyleId ?? buildInputs.styleId : buildInputs.styleId;
    const rebuilt = buildProject({
      ...buildInputs,
      recipeId: id,
      flavorId: nextFlavor,
      styleId,
      beatMap,
      locks: locksFrom(activeProject),
      keepOrder: activeProject.keepOrder,
    });
    set((state) => ({
      ...withHistory(state),
      activeProject: carryOver(rebuilt, activeProject),
      buildInputs: { ...buildInputs, recipeId: id, flavorId: nextFlavor, styleId },
    }));
  },

  setEnergy: (value) => {
    const { activeProject, buildInputs, beatMap } = get();
    // The sheet's slider: pre-build state, no history (P2-M10).
    if (!activeProject || !buildInputs || value === null) {
      set({ energy: value });
      return;
    }
    set({ energy: value });
    // In the editor one commit rebuilds the unlocked slots — one undo step
    // (the setStyle seam); the seed is kept, only Energy changes.
    if (activeProject.energy === value) return;
    const rebuilt = buildProject({
      ...buildInputs,
      energy: value,
      beatMap,
      locks: locksFrom(activeProject),
      keepOrder: activeProject.keepOrder,
    });
    set((state) => ({
      ...withHistory(state),
      activeProject: carryOver(rebuilt, activeProject),
      buildInputs: { ...buildInputs, energy: value },
    }));
  },

  shuffle: () => {
    const { activeProject, buildInputs, beatMap } = get();
    if (!activeProject || !buildInputs || activeProject.slots.length === 0) return false;
    // FR-19: everything locked — the drawer says so instead of shuffling,
    // and no history entry is spent (Stage 07: only a shuffle is a step).
    if (activeProject.slots.every((slot) => slot.locked)) return false;

    const seed = Math.floor(Math.random() * 0x7fffffff);
    const rebuilt = buildProject({
      ...buildInputs,
      beatMap,
      seed,
      locks: locksFrom(activeProject),
      keepOrder: activeProject.keepOrder,
      // Stage 07: the new seed picks the windows from the stored alternatives.
      shuffleWindows: true,
    });
    set((state) => ({
      ...withHistory(state),
      activeProject: carryOver(rebuilt, activeProject),
      buildInputs: { ...buildInputs, seed, keepOrder: activeProject.keepOrder, shuffleWindows: true },
    }));
    return true;
  },

  setStyle: (styleId) => {
    const { activeProject, buildInputs, beatMap } = get();
    if (!activeProject || !buildInputs || activeProject.style === styleId) return;
    // Flow F: the engine rebuilds the unlocked slots with the new style.
    const rebuilt = buildProject({
      ...buildInputs,
      styleId,
      beatMap,
      locks: locksFrom(activeProject),
      keepOrder: activeProject.keepOrder,
    });
    set((state) => ({
      ...withHistory(state),
      activeProject: carryOver(rebuilt, activeProject),
      buildInputs: { ...buildInputs, styleId },
    }));
  },

  setKeepOrder: (keepOrder) => {
    const { activeProject, buildInputs } = get();
    if (!activeProject || activeProject.keepOrder === keepOrder) return;
    // FR-18: a setting the next shuffle reads — not an edit, so no undo step.
    set({
      activeProject: { ...activeProject, keepOrder },
      buildInputs: buildInputs ? { ...buildInputs, keepOrder } : buildInputs,
    });
  },

  setLockedAll: (locked) => {
    const { activeProject } = get();
    if (!activeProject || activeProject.slots.every((slot) => slot.locked === locked)) return;
    set((state) => ({
      ...withHistory(state),
      activeProject: {
        ...activeProject,
        slots: activeProject.slots.map((slot) =>
          slot.locked === locked ? slot : { ...slot, locked },
        ),
      },
    }));
  },

  setSlotPreset: (index, field, value, media) => {
    const { activeProject } = get();
    const slot = activeProject?.slots[index];
    if (!activeProject || !slot) return;
    const current =
      field === "effect"
        ? slot.effect
        : field === "transitionOut"
          ? slot.transitionOut
          : field === "speed"
            ? slot.speed
            : slot.camera;
    // Picking the row that is already active spends no undo step.
    if ((current?.id ?? null) === (value?.id ?? null)) return;
    // FR-23: switching the transition re-derives the slot's sound effect
    // from the active style's map (M10).
    const slots = withPreset(
      activeProject.slots,
      index,
      field,
      value,
      media,
      field === "transitionOut" ? getStyle(activeProject.style).allowed.sfx : undefined,
    );
    set((state) => ({ ...withHistory(state), activeProject: { ...activeProject, slots } }));
  },

  trimSlot: (index, next) => {
    const { activeProject } = get();
    if (!activeProject || !activeProject.slots[index]) return;
    const slots = applyTrim(activeProject.slots, index, next);
    set((state) => ({ ...withHistory(state), activeProject: { ...activeProject, slots } }));
  },

  moveSlot: (from, to) => {
    const { activeProject } = get();
    if (!activeProject || from === to || !activeProject.slots[from] || !activeProject.slots[to]) return;
    const slots = moveSlotIn(activeProject.slots, from, to);
    set((state) => ({ ...withHistory(state), activeProject: { ...activeProject, slots } }));
  },

  deleteSlot: (index) => {
    const { activeProject } = get();
    // The renderer and the rebuild paths need at least one clip; the UI says
    // so before calling (flagged to the owner — an empty timeline may come).
    if (!activeProject || activeProject.slots.length <= 1 || !activeProject.slots[index]) return;
    const slots = removeSlot(activeProject.slots, index);
    set((state) => ({ ...withHistory(state), activeProject: { ...activeProject, slots } }));
  },

  toggleSlotLock: (index) => {
    const { activeProject } = get();
    if (!activeProject || !activeProject.slots[index]) return;
    const slots = toggleLock(activeProject.slots, index);
    set((state) => ({ ...withHistory(state), activeProject: { ...activeProject, slots } }));
  },

  setMix: (patch) => {
    const { activeProject } = get();
    if (!activeProject) return;
    const current = activeProject.mix;
    const mix: MixSettings = {
      ducking: patch.ducking ?? current.ducking,
      balance:
        patch.balance === undefined
          ? current.balance
          : Math.min(1, Math.max(0, patch.balance)),
      muteOriginal: patch.muteOriginal ?? current.muteOriginal,
      // P2-M10 (Stage 06): the Sound effects switch and volume (0..1,
      // clamped like balance — the drawer shows it as a percent).
      sfxEnabled: patch.sfxEnabled ?? current.sfxEnabled,
      sfxVolume:
        patch.sfxVolume === undefined
          ? current.sfxVolume
          : Math.min(1, Math.max(0, patch.sfxVolume)),
    };
    // Picking the state that is already set spends no undo step (M8 rule).
    if (
      mix.ducking === current.ducking &&
      mix.balance === current.balance &&
      mix.muteOriginal === current.muteOriginal &&
      mix.sfxEnabled === current.sfxEnabled &&
      mix.sfxVolume === current.sfxVolume
    )
      return;
    set((state) => ({ ...withHistory(state), activeProject: { ...activeProject, mix } }));
  },

  addText: () => {
    const { activeProject } = get();
    if (!activeProject) return null;
    if (activeProject.text.length >= config.text.maxItems) return null;
    const total = projectDuration(activeProject);
    const item: TextItem = {
      id: nanoid(),
      text: "Title",
      start: 0,
      duration: Math.max(0.1, Math.min(config.text.defaultDurationSec, total || config.text.defaultDurationSec)),
      animation: { id: config.text.defaults.animation },
      position: { x: config.text.defaults.x, y: config.text.defaults.y },
      fontId: config.text.defaults.fontId,
      color: config.text.defaults.color,
    };
    set((state) => ({
      ...withHistory(state),
      activeProject: { ...activeProject, text: [...activeProject.text, item] },
    }));
    return item.id;
  },

  updateText: (id, patch) => {
    const { activeProject } = get();
    if (!activeProject) return;
    const index = activeProject.text.findIndex((item) => item.id === id);
    if (index < 0) return;
    const current = activeProject.text[index];
    const total = projectDuration(activeProject);
    // Timing stays inside the timeline: a title cannot outlive the edit.
    const start = Math.min(Math.max(patch.start ?? current.start, 0), Math.max(total - 0.1, 0));
    const duration = Math.min(
      Math.max(patch.duration ?? current.duration, 0.1),
      Math.max(total - start, 0.1),
    );
    const next: TextItem = { ...current, ...patch, id, start, duration };
    const changed = (Object.keys(patch) as (keyof TextItem)[]).some(
      (key) => JSON.stringify(current[key]) !== JSON.stringify(next[key]),
    );
    if (!changed) return;
    const text = [...activeProject.text];
    text[index] = next;
    set((state) => ({ ...withHistory(state), activeProject: { ...activeProject, text } }));
  },

  removeText: (id) => {
    const { activeProject } = get();
    if (!activeProject) return;
    const text = activeProject.text.filter((item) => item.id !== id);
    if (text.length === activeProject.text.length) return;
    set((state) => ({ ...withHistory(state), activeProject: { ...activeProject, text } }));
  },

  setDetails: (patch) => {
    const { activeProject, buildInputs, beatMap } = get();
    if (!activeProject) return;
    // Merge the patch; an explicit undefined clears the key (the sheet's
    // Remove logo, an emptied field).
    const details: Details = { ...activeProject.details };
    for (const key of ["title", "subtitle", "cta", "logoMediaId"] as const) {
      if (!(key in patch)) continue;
      const value = patch[key];
      if (value === undefined) delete details[key];
      else details[key] = value;
    }
    // Picking what is already set spends no undo step (M8's setMix rule).
    if (JSON.stringify(details) === JSON.stringify(activeProject.details)) return;

    // Stage 09 step 6, the store's half: re-plan from the same inputs the
    // builder reads (grid the edit is cut to, stored sections, resolved
    // recipe) WITHOUT rebuilding — a Details edit never moves a slot. Empty
    // fields plan to nothing: nothing is invented (addendum ER-12).
    let planned: TextItem[] = [];
    const recipe = activeProject.resolved
      ? getRecipe(activeProject.resolved.recipeId)
      : null;
    if (recipe && buildInputs) {
      const target = resolveTargetLength(buildInputs.media, buildInputs.length);
      const grid = makeGrid(
        getStyle(activeProject.style),
        target,
        beatMap ?? buildInputs.beatMap ?? null,
        recipe.fallbackBpm,
      );
      planned = planText({
        details,
        recipe,
        energy: activeProject.energy,
        grid,
        sections: activeProject.sections,
        duration: target,
        seed: activeProject.seed,
      });
    }

    const text = [...manualText(activeProject.text), ...planned];
    set((state) => ({
      ...withHistory(state),
      activeProject: { ...activeProject, details, text },
      // Later shuffles / style changes re-plan from the same sheet (P2-M9).
      buildInputs: buildInputs ? { ...buildInputs, details } : buildInputs,
    }));
  },

  setLogo: async (file) => {
    const { activeProject } = get();
    if (!activeProject) return { ok: false, reason: "Nothing is open." };
    if (!file) {
      if (activeProject.details.logoMediaId) get().setDetails({ logoMediaId: undefined });
      return { ok: true };
    }
    // The logo is an image, never footage: it is not added to the batch,
    // the slots or the pool — the end card reads it through the logo cache.
    if (kindFromFile(file.name, file.type) !== "photo") {
      return { ok: false, reason: "Pick an image file (PNG, JPG or WebP)." };
    }
    let item: MediaItem;
    try {
      item = await importFile(file);
    } catch (error) {
      return { ok: false, reason: reasonOf(error) };
    }
    get().setDetails({ logoMediaId: item.id });
    return { ok: true };
  },

  setCanvas: async (ratioId) => {
    const { activeProject } = get();
    if (!activeProject) return;
    const ratio = config.canvas.ratios.find((candidate) => candidate.id === ratioId);
    if (!ratio) return;
    if (activeProject.canvas.width === ratio.width && activeProject.canvas.height === ratio.height) return;
    const canvas = { width: ratio.width, height: ratio.height, fps: activeProject.canvas.fps };
    const aspect = ratio.width / ratio.height;
    // FR-24: the blurred-fill decision depends on the canvas shape, so every
    // slot's fill is recomputed from the same rule the builder used.
    let records = new Map<string, MediaItem>();
    try {
      records = new Map((await getAllMedia()).map((item) => [item.id, item]));
    } catch {
      // IndexedDB unavailable — slots keep their current fill.
    }
    const slots = activeProject.slots.map((slot) => {
      const media = records.get(slot.mediaId);
      if (!media) return slot;
      return { ...slot, fill: fillFor({ width: media.width, height: media.height }, aspect) };
    });
    set((state) => ({ ...withHistory(state), activeProject: { ...activeProject, canvas, slots } }));
  },

  setEffectAll: (effect) => {
    const { activeProject } = get();
    if (!activeProject) return;
    const changed = activeProject.slots.some((slot) => (slot.effect?.id ?? null) !== (effect?.id ?? null));
    if (!changed) return;
    // Each slot gets its own ref copy (same rule as the builder's picks).
    const slots = activeProject.slots.map((slot) => ({
      ...slot,
      effect: effect ? { ...effect, ...(effect.params ? { params: { ...effect.params } } : {}) } : null,
    }));
    set((state) => ({ ...withHistory(state), activeProject: { ...activeProject, slots } }));
  },

  setSpeedAll: async (speed) => {
    const { activeProject } = get();
    if (!activeProject) return;
    // The refit needs each source's real length and shape (slotEdit).
    let records = new Map<string, MediaItem>();
    try {
      records = new Map((await getAllMedia()).map((item) => [item.id, item]));
    } catch {
      return; // no media records: nothing can be refit safely
    }
    let slots = [...activeProject.slots];
    let changed = 0;
    for (let index = 0; index < slots.length; index++) {
      const slot = slots[index];
      if (slot.speed.id === speed.id) continue;
      // A lock freezes the slot's duration and a speed change refits it
      // (FR-16/FR-17): locked clips are left alone — flagged call.
      if (slot.locked) continue;
      const media = records.get(slot.mediaId);
      if (!media) continue;
      slots = withPreset(slots, index, "speed", speed, {
        kind: media.kind,
        duration: media.duration,
        width: media.width,
        height: media.height,
      });
      changed += 1;
    }
    if (changed === 0) return;
    set((state) => ({ ...withHistory(state), activeProject: { ...activeProject, slots } }));
  },

  addMedia: async (files) => {
    const { activeProject, importing, analyzing } = get();
    if (!activeProject || importing || analyzing || files.length === 0) {
      return { added: 0, failures: [] };
    }

    // 1. Store the files first (probe → OPFS → thumbnail → IndexedDB); the
    // timeline adds clips, not music, so audio files are named and skipped.
    const failures: ImportFailure[] = [];
    const imported: MediaItem[] = [];
    for (const file of files) {
      const kind = kindFromFile(file.name, file.type);
      if (!kind || kind === "audio") {
        failures.push({ name: file.name, reason: "Not a photo or video." });
        continue;
      }
      try {
        imported.push(await importFile(file));
      } catch (error) {
        failures.push({ name: file.name, reason: reasonOf(error) });
      }
    }
    const usable = imported.filter(
      (item): item is MediaItem & { kind: "video" | "photo" } =>
        item.kind === "video" || item.kind === "photo",
    );
    if (usable.length === 0) return { added: 0, failures };

    // 2. FR-9 applies to added clips too: find their best part, with progress
    // and Cancel in the editor banner (a Cancel just stops the search — the
    // files are stored and the slots land with the head-slice fallback).
    let analyses = new Map<string, MediaAnalysis>();
    const videos = usable.filter((item) => item.kind === "video" && item.duration > 0);
    if (videos.length > 0) {
      const token = new CancelToken();
      const runner = createAnalysisRunner();
      activeToken = token;
      activeRunner = runner;
      set({ analyzing: { total: videos.length, done: 0, current: null, fraction: 0 } });
      try {
        const result = await analyzeVideos(videos, token, runner, (progress) =>
          set({
            analyzing: {
              total: progress.total,
              done: progress.done,
              current: progress.current,
              fraction: progress.fraction,
            },
          }),
        );
        analyses = result.analyses;
        failures.push(...result.failures);
      } finally {
        runner.dispose();
        activeToken = null;
        activeRunner = null;
        set({ analyzing: null });
      }
    }

    // 3. Append at the end — one history entry for the whole add (Flow E).
    set((state) => {
      if (!state.activeProject) return {};
      const addedSlots = usable.map((item) =>
        makeAddedSlot(item, analyses.get(item.id)?.windows[0] ?? null),
      );
      const inputs: BuildMediaInput[] = usable.map((item) => ({
        id: item.id,
        kind: item.kind,
        duration: item.duration,
        width: item.width,
        height: item.height,
      }));
      return {
        ...withHistory(state),
        activeProject: {
          ...state.activeProject,
          slots: appendSlots(state.activeProject.slots, addedSlots),
          // The batch's library grows with it, so a later shuffle/style
          // rebuild can pick the new clips too (buildInputs kept in sync).
          mediaIds: [...state.activeProject.mediaIds, ...usable.map((item) => item.id)],
        },
        buildInputs: state.buildInputs
          ? { ...state.buildInputs, media: [...state.buildInputs.media, ...inputs] }
          : state.buildInputs,
        previewMedia: [
          ...(state.previewMedia ?? []),
          ...usable.map((item) => ({ id: item.id, kind: item.kind, opfsPath: item.opfsPath })),
        ],
      };
    });
    return { added: usable.length, failures };
  },

  replaceSlotMedia: async (index, file) => {
    const { activeProject, importing, analyzing } = get();
    const slot = activeProject?.slots[index];
    if (!activeProject || !slot || importing || analyzing) {
      return { ok: false, reason: "No clip to replace right now." };
    }
    const kind = kindFromFile(file.name, file.type);
    if (!kind || kind === "audio") return { ok: false, reason: "Not a photo or video." };

    let item: MediaItem;
    try {
      item = await importFile(file);
    } catch (error) {
      return { ok: false, reason: reasonOf(error) };
    }
    if (item.kind !== "video" && item.kind !== "photo") {
      return { ok: false, reason: "Not a photo or video." };
    }

    // The new clip gets the same treatment as an added one: FR-9 finds its
    // best part first (progress + Cancel), then the swap keeps the slot's
    // position, duration and presets (Replace in the Stage 06 slot panel).
    let window: AnalysisWindow | null = null;
    if (item.kind === "video" && item.duration > 0) {
      const token = new CancelToken();
      const runner = createAnalysisRunner();
      activeToken = token;
      activeRunner = runner;
      set({ analyzing: { total: 1, done: 0, current: item.name, fraction: 0 } });
      try {
        const result = await analyzeVideos([item], token, runner, (progress) =>
          set({
            analyzing: {
              total: progress.total,
              done: progress.done,
              current: progress.current,
              fraction: progress.fraction,
            },
          }),
        );
        window = result.analyses.get(item.id)?.windows[0] ?? null;
      } finally {
        runner.dispose();
        activeToken = null;
        activeRunner = null;
        set({ analyzing: null });
      }
    }

    // Selection may have moved while the file imported — then the swap is
    // dropped (the stored file stays; it can be picked again any time).
    const current = get().activeProject;
    if (!current || current.slots[index]?.mediaId !== slot.mediaId) {
      return { ok: false, reason: "The selection changed while importing." };
    }

    const trim = trimFor(item, window, slot.duration, refRate(slot.speed));
    const input: BuildMediaInput = {
      id: item.id,
      kind: item.kind,
      duration: item.duration,
      width: item.width,
      height: item.height,
    };
    set((state) => {
      if (!state.activeProject) return {};
      const slots = state.activeProject.slots.slice();
      const target = slots[index];
      if (!target) return {};
      slots[index] = {
        ...target,
        mediaId: item.id,
        sourceIn: trim.sourceIn,
        sourceOut: trim.sourceOut,
        duration: trim.duration,
        // The project's canvas decides the fill (M12 Canvas drawer), not config.
        fill: fillFor(item, state.activeProject.canvas.width / state.activeProject.canvas.height),
      };
      return {
        ...withHistory(state),
        activeProject: {
          ...state.activeProject,
          slots: reflow(slots),
          mediaIds: state.activeProject.mediaIds.includes(item.id)
            ? state.activeProject.mediaIds
            : [...state.activeProject.mediaIds, item.id],
        },
        // The library grows (the original file stays a candidate, like a
        // skipped clip — flagged): undo/redo snapshot both sides already.
        buildInputs: state.buildInputs
          ? {
              ...state.buildInputs,
              media: state.buildInputs.media.some((m) => m.id === item.id)
                ? state.buildInputs.media
                : [...state.buildInputs.media, input],
            }
          : state.buildInputs,
        previewMedia: [...(state.previewMedia ?? []), { id: item.id, kind: item.kind, opfsPath: item.opfsPath }],
      };
    });
    return { ok: true };
  },

  undo: () => {
    const { history, future, activeProject, buildInputs } = get();
    const entry = history[history.length - 1];
    if (!entry || !activeProject) return;
    set({
      history: history.slice(0, -1),
      future: [...future, { project: activeProject, buildInputs }].slice(-config.history.limit),
      activeProject: entry.project,
      buildInputs: entry.buildInputs,
    });
  },

  redo: () => {
    const { history, future, activeProject, buildInputs } = get();
    const entry = future[future.length - 1];
    if (!entry || !activeProject) return;
    set({
      future: future.slice(0, -1),
      history: [...history, { project: activeProject, buildInputs }].slice(-config.history.limit),
      activeProject: entry.project,
      buildInputs: entry.buildInputs,
    });
  },

  /* ---------------- M11 drafts (Flow H, FR-28) ---------------- */

  init: async () => {
    // Module-level guard: boot runs once even under StrictMode's double
    // effects, and only the first call may reopen a draft.
    if (booted) return;
    booted = true;
    try {
      const id = await getActiveDraftId();
      if (id) await get().openDraft(id);
    } catch {
      // Unreadable storage or draft: stay on Home (Flow H never crashes).
    }
  },

  refreshDrafts: async () => {
    try {
      set({ drafts: await listDraftRecords() });
    } catch {
      set({ drafts: [] });
    }
  },

  openDraft: async (id) => {
    // Write out any pending tail edit of the project being left behind,
    // so switching drafts within the debounce window loses nothing.
    flushDraftSave();
    try {
      const parsed = await getDraft(id);
      if (!parsed.ok) return { ok: false, reason: parsed.reason };
      // A degenerate empty draft has nothing to play — stay Home.
      if (parsed.project.slots.length === 0) return { ok: false, reason: "empty draft" };
      if (!(await restoreProject(parsed.project))) {
        return { ok: false, reason: "could not restore the draft" };
      }
      // Marked immediately (not via the autosave debounce) so a close
      // within the debounce window still reopens this draft next time.
      await setActiveDraftId(id);
      return { ok: true };
    } catch (error) {
      return { ok: false, reason: reasonOf(error) };
    }
  },

  deleteDraft: async (id) => {
    // Flush first: the open project (if any) keeps its tail edit, and the
    // record written here is the one the delete below then removes — a
    // pending autosave can never resurrect a deleted draft.
    flushDraftSave();
    const { activeProject } = get();
    try {
      await deleteDraftRecord(id);
    } catch {
      // Storage failure: the list refresh below shows the truth.
    }
    // Deleting the open draft closes its session — nothing to return to.
    if (activeProject?.id === id) {
      set({
        activeProject: null,
        previewMedia: null,
        buildInputs: null,
        musicTrack: null,
        beatMap: null,
        screen: "home",
        history: [],
        future: [],
      });
    }
    await get().refreshDrafts();
  },

  duplicateDraft: async (id) => {
    try {
      const parsed = await getDraft(id);
      if (parsed.ok) await duplicateDraftRecord(parsed.project);
    } catch {
      // Storage failure: the list refresh below shows the truth.
    }
    await get().refreshDrafts();
  },
}));

/**
 * M11 autosave: every project change schedules one debounced write; the
 * tab going away flushes it so at most the debounce window is at risk
 * (Stage 07: closing the app mid-build never corrupts a draft — the build
 * writes once, at the end). The listener runs in the browser only.
 */
useAppStore.subscribe((state, previous) => {
  if (state.activeProject && state.activeProject !== previous.activeProject) {
    scheduleDraftSave();
  }
});

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushDraftSave();
  });
  window.addEventListener("pagehide", () => flushDraftSave());
}

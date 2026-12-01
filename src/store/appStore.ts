/**
 * App store (M1–M2): screen navigation, the pending selection from the
 * picker, import progress, and the sample Project that opens the editor
 * after a batch (M2 entry path, until M6's length sheet and M7's builder
 * take over). Store actions are the only way the UI drives imports
 * (Stage 09 step 5, Stage 12 layering).
 */
import { create } from "zustand";
import { nanoid } from "nanoid";
import { importFile } from "@/media/importFile";
import { kindFromFile, type MediaKind, type PickerTab } from "@/media/metadata";
import { buildSampleProject } from "@/engine/sampleProject";
import type { Project } from "@/engine/types";
import type { PoolItem } from "@/render/mediaPool";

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
}

interface AppState {
  screen: Screen;
  /** Picker tab (All / Video / Photo), kept so it survives re-renders. */
  pickerTab: PickerTab;
  pending: PendingItem[];
  importing: ImportProgress | null;
  /** Set when an import batch finishes, so the toast can announce it once. */
  importResult: ImportResult | null;
  /** The sample Project the editor plays (M2), built from the last batch. */
  activeProject: Project | null;
  /** OPFS-backed media for activeProject, handed straight to the player. */
  previewMedia: PoolItem[] | null;

  setScreen(screen: Screen): void;
  setPickerTab(tab: PickerTab): void;
  chooseFiles(files: File[]): void;
  togglePending(id: string): void;
  clearPending(): void;
  startImport(): Promise<void>;
  clearImportResult(): void;
}

export const useAppStore = create<AppState>((set, get) => ({
  screen: "home",
  pickerTab: "all",
  pending: [],
  importing: null,
  importResult: null,
  activeProject: null,
  previewMedia: null,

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
    // that opens straight in the editor (Stage 05 Flow A step 6). M6's length
    // sheet and M7's builder replace this hand-off.
    const usable = imported.filter(
      (item): item is (typeof imported)[number] & { kind: "video" | "photo" } =>
        item.kind === "video" || item.kind === "photo",
    );
    const project = buildSampleProject(usable);
    const playable = project.slots.length > 0;

    set({
      importing: null,
      pending: [],
      activeProject: playable ? project : null,
      previewMedia: playable
        ? usable
            .filter((item) => project.mediaIds.includes(item.id))
            .map((item) => ({ id: item.id, kind: item.kind, opfsPath: item.opfsPath }))
        : null,
      screen: playable ? "editor" : "home",
      importResult: { imported: selected.length - failures.length, failures },
    });
  },

  clearImportResult: () => set({ importResult: null }),
}));

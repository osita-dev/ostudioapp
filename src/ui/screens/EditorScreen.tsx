/**
 * Editor (M2 slice, Stage 06 screen 5): top bar, the preview canvas (its
 * shape follows Project.canvas — 9:16 by default, M12), the playback
 * controls and the tool row. Music's drawer arrived with M5
 * (Flow G), Style and Shuffle with M8 (Flow F/D) and the undo/redo pair near
 * the controls (Stage 06). M9 adds the editing surfaces: the timeline under
 * the preview (thumbnails, centre playhead, ruler, per-slot locks, the red +
 * that adds media and trim handles on the selected slot) and the slot panel
 * with its preset dropdowns — Flow E, every action undoable. The Sound
 * drawer landed with M10 (balance, auto-ducking, the double-tick mute) and
 * M12 adds the last four tool drawers — Text (FR-27), Canvas (FR-24),
 * Effects and Speed (FR-13/14) — plus the M10 music waveform row.
 * Export arrived with M3. The canvas is created by the player and appended
 * here (StrictMode-safe: the effect attaches and detaches cleanly), and all
 * playback state comes from playerStore (Stage 10: UI → store → player).
 */
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  CircleHelp,
  FileText,
  Frame,
  Gauge,
  ListVideo,
  Maximize,
  Music as MusicIcon,
  Palette,
  Pause,
  Play,
  Redo2,
  Shuffle,
  Sparkles,
  Type,
  Undo2,
  Volume2,
  Zap,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { loadSoundExtras, useAppStore } from "@/store/appStore";
import { useExportStore } from "@/store/exportStore";
import { usePlayerStore } from "@/store/playerStore";
import ExportSheet from "@/ui/components/ExportSheet";
import CanvasDrawer from "@/ui/components/CanvasDrawer";
import DetailsDrawer from "@/ui/components/DetailsDrawer";
import EffectsDrawer from "@/ui/components/EffectsDrawer";
import EnergyDrawer from "@/ui/components/EnergyDrawer";
import MusicDrawer from "@/ui/components/MusicDrawer";
import ShuffleDrawer from "@/ui/components/ShuffleDrawer";
import SlotPanel from "@/ui/components/SlotPanel";
import SoundDrawer from "@/ui/components/SoundDrawer";
import SpeedDrawer from "@/ui/components/SpeedDrawer";
import StyleDrawer from "@/ui/components/StyleDrawer";
import TextDrawer from "@/ui/components/TextDrawer";
import Timeline from "@/ui/components/Timeline";
import TypeDrawer from "@/ui/components/TypeDrawer";
import { useMediaInfo } from "@/ui/hooks/useMediaInfo";

/**
 * Stage 06 tool row: each tool opens a bottom drawer. P2-M9 added Details;
 * P2-M10 (Stage 06 "add Type and Energy") makes eleven — Type leads (the
 * recipe the edit is planned from), Energy right behind it.
 */
const TOOLS = [
  { id: "type", label: "Type", icon: ListVideo },
  { id: "energy", label: "Energy", icon: Zap },
  { id: "style", label: "Style", icon: Palette },
  { id: "shuffle", label: "Shuffle", icon: Shuffle },
  { id: "music", label: "Music", icon: MusicIcon },
  { id: "sound", label: "Sound", icon: Volume2 },
  { id: "details", label: "Details", icon: FileText },
  { id: "text", label: "Text", icon: Type },
  { id: "canvas", label: "Canvas", icon: Frame },
  { id: "effects", label: "Effects", icon: Sparkles },
  { id: "speed", label: "Speed", icon: Gauge },
] as const;

/** "0:07.3" — the reference shows one decimal (screenshot 223645). */
function formatTime(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const minutes = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe * 10) % 10);
  return `${minutes}:${String(secs).padStart(2, "0")}.${tenths}`;
}

const EditorScreen = () => {
  const { toast } = useToast();
  const project = useAppStore((s) => s.activeProject);
  const previewMedia = useAppStore((s) => s.previewMedia);
  const setScreen = useAppStore((s) => s.setScreen);
  const status = usePlayerStore((s) => s.status);
  const time = usePlayerStore((s) => s.time);
  const duration = usePlayerStore((s) => s.duration);
  const error = usePlayerStore((s) => s.error);
  const attach = usePlayerStore((s) => s.attach);
  const toggle = usePlayerStore((s) => s.toggle);
  const pause = usePlayerStore((s) => s.pause);
  const destroy = usePlayerStore((s) => s.destroy);
  const exportOpen = useExportStore((s) => s.open);
  const openExport = useExportStore((s) => s.openSheet);
  const history = useAppStore((s) => s.history);
  const future = useAppStore((s) => s.future);
  const undo = useAppStore((s) => s.undo);
  const redo = useAppStore((s) => s.redo);
  const [musicOpen, setMusicOpen] = useState(false);
  const [styleOpen, setStyleOpen] = useState(false);
  const [shuffleOpen, setShuffleOpen] = useState(false);
  const [soundOpen, setSoundOpen] = useState(false);
  // P2-M10: the Type and Energy drawers (Stage 06 "add Type and Energy").
  const [typeOpen, setTypeOpen] = useState(false);
  const [energyOpen, setEnergyOpen] = useState(false);
  // M12: the last four tool drawers.
  const [textOpen, setTextOpen] = useState(false);
  const [canvasOpen, setCanvasOpen] = useState(false);
  const [effectsOpen, setEffectsOpen] = useState(false);
  const [speedOpen, setSpeedOpen] = useState(false);
  // P2-M9: the Details sheet (title / subtitle / CTA / logo).
  const [detailsOpen, setDetailsOpen] = useState(false);
  // M9: the selected slot index — the panel shows it, the timeline shows
  // its trim handles. UI-only state, so it lives here, not in the store.
  const [selected, setSelected] = useState<number | null>(null);
  const info = useMediaInfo();
  const analyzing = useAppStore((s) => s.analyzing);
  const cancelAnalysis = useAppStore((s) => s.cancelAnalysis);

  const previewRef = useRef<HTMLDivElement>(null);
  const playing = status === "playing";
  const canPlay = status === "ready" || status === "paused" || playing;

  useEffect(() => {
    const container = previewRef.current;
    if (!container || !project || !previewMedia) return;
    // M10: the mix needs each clip's analysis (ducking) and the track's
    // path before the player attaches — stale-guarded like the attach itself.
    let stale = false;
    void (async () => {
      const sound = await loadSoundExtras(project);
      if (stale) return;
      await attach(container, project, previewMedia, sound);
    })();
    return () => {
      stale = true;
      destroy();
    };
  }, [project, previewMedia, attach, destroy]);

  const leave = () => setScreen("home");

  // Like the drawers, the slot panel opens on a paused preview — nothing
  // moves behind it while a trim gesture is being dragged (M9 Flow E).
  const selectSlot = (index: number | null) => {
    pause();
    setSelected(index);
  };

  // Music (M5) auditions the track itself; every other tool opens its
  // drawer on a paused preview (M8/M10/M12) — nothing moves behind them.
  const openTool = (id: string, label: string) => {
    if (id === "type") {
      pause();
      setTypeOpen(true);
    } else if (id === "energy") {
      pause();
      setEnergyOpen(true);
    } else if (id === "music") {
      pause();
      setMusicOpen(true);
    } else if (id === "style") {
      pause();
      setStyleOpen(true);
    } else if (id === "shuffle") {
      pause();
      setShuffleOpen(true);
    } else if (id === "sound") {
      pause();
      setSoundOpen(true);
    } else if (id === "details") {
      pause();
      setDetailsOpen(true);
    } else if (id === "text") {
      pause();
      setTextOpen(true);
    } else if (id === "canvas") {
      pause();
      setCanvasOpen(true);
    } else if (id === "effects") {
      pause();
      setEffectsOpen(true);
    } else if (id === "speed") {
      pause();
      setSpeedOpen(true);
    } else {
      toast({ title: `${label} arrives in a later milestone.` });
    }
  };

  const toggleFullscreen = () => {
    const element = previewRef.current;
    if (!element) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void element.requestFullscreen().catch(() => {
        toast({ title: "Fullscreen is not available here." });
      });
    }
  };

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-editor text-editor-foreground">
      <header className="flex items-center gap-1 px-3 pb-1 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <button
          aria-label="Back"
          onClick={leave}
          className="rounded-full p-2 transition active:scale-95"
        >
          <ArrowLeft className="h-6 w-6" />
        </button>
        <button
          aria-label="Help"
          onClick={() => toast({ title: "Help arrives in a later milestone." })}
          className="rounded-full p-2 transition active:scale-95"
        >
          <CircleHelp className="h-6 w-6" />
        </button>
        <button
          aria-label="Export"
          onClick={() => {
            pause(); // the sheet opens on a paused preview (M3)
            openExport();
          }}
          className="ml-auto rounded-full px-3 py-1.5 text-sm font-semibold transition active:scale-95"
        >
          Export
        </button>
      </header>

      {/* M9 add/replace media: FR-9's analysis of new clips shows progress
          with Cancel in the editor as well (Stage 07, Flow E). */}
      {analyzing && (
        <div
          data-testid="analysis-banner"
          className="mx-3 mb-1 flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-editor-foreground"
        >
          <span className="min-w-0 flex-1 truncate">
            Finding best parts {Math.min(analyzing.done + 1, analyzing.total)} of{" "}
            {analyzing.total}
            {analyzing.current ? ` — ${analyzing.current}` : ""}
          </span>
          <button
            aria-label="Cancel analysis"
            onClick={cancelAnalysis}
            className="rounded-full border border-white/20 px-2.5 py-1 text-[11px] transition active:scale-95"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Body (Stage 06:42, FR-31): phone keeps the exact stack below —
          preview, controls, time, then the editing strip. On tablet and
          desktop this row splits into two columns: the preview block docks
          left (46%), the editing strip fills the right and parks along its
          bottom — same components, same state, only the wrappers change. */}
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <div className="flex min-h-0 flex-1 flex-col md:w-[46%] md:flex-none md:border-r md:border-white/10">
          {/* Light preview area (Stage 06): the 9:16 canvas centred on it.
              min-h-0 lets this row shrink so the header and controls stay pinned. */}
          <div
            ref={previewRef}
            className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-preview-bg [&:fullscreen]:bg-black"
          >
            {status === "loading" && (
              <p
                role="status"
                className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground"
              >
                Loading preview…
              </p>
            )}
            {status === "error" && (
              <p
                role="alert"
                className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm font-medium text-destructive"
              >
                {error ?? "The preview could not start."}
              </p>
            )}
          </div>

          {/* Controls: undo/redo left, play centred, fullscreen right (Stage 06:
              "Undo and redo near the controls" — one shuffle is one step, M8). */}
          <div className="grid grid-cols-3 items-center px-4 py-2">
            <div className="flex items-center gap-1 justify-self-start">
              <button
                aria-label="Undo"
                data-testid="undo"
                disabled={history.length === 0}
                onClick={undo}
                className="rounded-full p-2 transition active:scale-95 disabled:opacity-30"
              >
                <Undo2 className="h-5 w-5" />
              </button>
              <button
                aria-label="Redo"
                data-testid="redo"
                disabled={future.length === 0}
                onClick={redo}
                className="rounded-full p-2 transition active:scale-95 disabled:opacity-30"
              >
                <Redo2 className="h-5 w-5" />
              </button>
            </div>
            <button
              aria-label={playing ? "Pause" : "Play"}
              disabled={!canPlay}
              onClick={() => void toggle()}
              className="justify-self-center rounded-full p-3 transition active:scale-95 disabled:opacity-40"
            >
              {playing ? <Pause className="h-9 w-9" /> : <Play className="h-9 w-9" />}
            </button>
            <button
              aria-label="Fullscreen"
              onClick={toggleFullscreen}
              className="justify-self-end rounded-full p-2 transition active:scale-95"
            >
              <Maximize className="h-6 w-6" />
            </button>
          </div>

          <div className="flex justify-between px-5 pb-2 text-sm tabular-nums text-editor-foreground/80">
            <span data-testid="preview-time">{formatTime(time)}</span>
            <span>{formatTime(duration)}</span>
          </div>
        </div>

        <div className="flex flex-col md:min-h-0 md:flex-1 md:justify-end">
          {/* Timeline (M9, Stage 06): slot thumbnails, the centre playhead, the
              ruler, per-slot locks, trim handles on the selection and the red +
              that adds media. The music waveform row joins it with M10. md+:
              `justify-end` parks the strip along the bottom of the right
              column — "the timeline along the bottom with more room". */}
          <Timeline selected={selected} onSelect={selectSlot} info={info} />

          {/* The slot panel (Stage 06 screen 5) sits between the timeline and
              the tool row — non-modal, so the strip stays usable for trim and
              reorder while it is open (the reference keeps both visible). */}
          {selected !== null && (
            <SlotPanel index={selected} info={info} onClose={() => setSelected(null)} />
          )}

          {/* Tool row (Stage 06): Music is live (M5); Style and Shuffle
              joined in M8, Details in P2-M9, Type and Energy in P2-M10 —
              eleven buttons, so the grid lays out two rows of six under
              lg and one row of eleven above it (flagged layout call). */}
          <div
            data-testid="tool-row"
            className="grid grid-cols-6 gap-1 px-2 pb-1 lg:grid-cols-11"
          >
            {TOOLS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                data-testid={`tool-${id}`}
                onClick={() => openTool(id, label)}
                className="flex flex-col items-center gap-1 rounded-lg py-2 transition active:scale-95 active:bg-white/10"
              >
                <Icon className="h-5 w-5" aria-hidden />
                <span className="text-[10px] leading-none text-editor-foreground/80">{label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="pb-[max(0.5rem,env(safe-area-inset-bottom))]" />

      {exportOpen && <ExportSheet />}
      {musicOpen && <MusicDrawer onClose={() => setMusicOpen(false)} />}
      {styleOpen && <StyleDrawer onClose={() => setStyleOpen(false)} />}
      {shuffleOpen && <ShuffleDrawer onClose={() => setShuffleOpen(false)} />}
      {soundOpen && <SoundDrawer onClose={() => setSoundOpen(false)} />}
      {typeOpen && <TypeDrawer onClose={() => setTypeOpen(false)} />}
      {energyOpen && <EnergyDrawer onClose={() => setEnergyOpen(false)} />}
      {detailsOpen && <DetailsDrawer onClose={() => setDetailsOpen(false)} />}
      {textOpen && <TextDrawer onClose={() => setTextOpen(false)} />}
      {canvasOpen && <CanvasDrawer onClose={() => setCanvasOpen(false)} />}
      {effectsOpen && <EffectsDrawer onClose={() => setEffectsOpen(false)} />}
      {speedOpen && <SpeedDrawer onClose={() => setSpeedOpen(false)} />}
    </div>
  );
};

export default EditorScreen;

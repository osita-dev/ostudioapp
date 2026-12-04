/**
 * Editor (M2 slice, Stage 06 screen 5): top bar, the 9:16 preview canvas,
 * the playback controls and the tool row. Music's drawer arrived with M5
 * (Flow G), Style and Shuffle with M8 (Flow F/D) and the undo/redo pair near
 * the controls (Stage 06) — the other tools toast until their drawers arrive
 * with M9, which also brings the timeline, trim handles and slot panels.
 * Export arrived with M3. The canvas is created by the player and appended
 * here (StrictMode-safe: the effect attaches and detaches cleanly), and all
 * playback state comes from playerStore (Stage 10: UI → store → player).
 */
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  CircleHelp,
  Frame,
  Gauge,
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
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useAppStore } from "@/store/appStore";
import { useExportStore } from "@/store/exportStore";
import { usePlayerStore } from "@/store/playerStore";
import ExportSheet from "@/ui/components/ExportSheet";
import MusicDrawer from "@/ui/components/MusicDrawer";
import ShuffleDrawer from "@/ui/components/ShuffleDrawer";
import StyleDrawer from "@/ui/components/StyleDrawer";

/** Stage 06 tool row: each tool opens a bottom drawer. */
const TOOLS = [
  { id: "style", label: "Style", icon: Palette },
  { id: "shuffle", label: "Shuffle", icon: Shuffle },
  { id: "music", label: "Music", icon: MusicIcon },
  { id: "sound", label: "Sound", icon: Volume2 },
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

  const previewRef = useRef<HTMLDivElement>(null);
  const playing = status === "playing";
  const canPlay = status === "ready" || status === "paused" || playing;

  useEffect(() => {
    const container = previewRef.current;
    if (!container || !project || !previewMedia) return;
    void attach(container, project, previewMedia);
    return () => destroy();
  }, [project, previewMedia, attach, destroy]);

  const leave = () => setScreen("home");

  // Music (M5) auditions the track itself; Style (M8 Flow F) and Shuffle (M8
  // Flow D) open their drawers on a paused preview. The other tools toast
  // until M9 lands their drawers.
  const openTool = (id: string, label: string) => {
    if (id === "music") {
      pause();
      setMusicOpen(true);
    } else if (id === "style") {
      pause();
      setStyleOpen(true);
    } else if (id === "shuffle") {
      pause();
      setShuffleOpen(true);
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

      {/* Tool row (Stage 06): Music is live (M5); Style and Shuffle joined
          in M8; the rest arrive with M9. */}
      <div
        data-testid="tool-row"
        className="grid grid-cols-8 gap-1 px-2 pb-1"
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

      <div className="pb-[max(0.5rem,env(safe-area-inset-bottom))]" />

      {exportOpen && <ExportSheet />}
      {musicOpen && <MusicDrawer onClose={() => setMusicOpen(false)} />}
      {styleOpen && <StyleDrawer onClose={() => setStyleOpen(false)} />}
      {shuffleOpen && <ShuffleDrawer onClose={() => setShuffleOpen(false)} />}
    </div>
  );
};

export default EditorScreen;

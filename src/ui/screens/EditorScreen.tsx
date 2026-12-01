/**
 * Editor (M2 slice, Stage 06 screen 5): top bar, the 9:16 preview canvas and
 * the playback controls. Everything below the controls — timeline, tool row,
 * undo/redo, slot drawers — arrives with M9; Export with M3. The canvas is
 * created by the player and appended here (StrictMode-safe: the effect
 * attaches and detaches cleanly), and all playback state comes from
 * playerStore (Stage 10: UI → store → player).
 */
import { useEffect, useRef } from "react";
import { ArrowLeft, CircleHelp, Maximize, Pause, Play } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useAppStore } from "@/store/appStore";
import { usePlayerStore } from "@/store/playerStore";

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
  const destroy = usePlayerStore((s) => s.destroy);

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
          onClick={() => toast({ title: "Export arrives in the next milestone." })}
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

      {/* Controls: play centred, fullscreen right (undo/redo join in M9). */}
      <div className="grid grid-cols-3 items-center px-4 py-2">
        <span aria-hidden="true" />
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

      <div className="flex justify-between px-5 pb-[max(1rem,env(safe-area-inset-bottom))] text-sm tabular-nums text-editor-foreground/80">
        <span data-testid="preview-time">{formatTime(time)}</span>
        <span>{formatTime(duration)}</span>
      </div>
    </div>
  );
};

export default EditorScreen;

/**
 * Canvas drawer (M12, FR-24 / Stage 06 tool row): pick the canvas shape.
 * FR-24 confirms 9:16 as the default; the brief names no others, so the
 * short set in config.canvas.ratios is ours (flagged). One tap is one
 * action: the store rewrites Project.canvas and recomputes every slot's
 * blurred-fill decision from the new aspect (Stage 10: UI → store →
 * engine), one undo step, and the sheet closes to show the new preview —
 * same pattern as the Style drawer (Flow F).
 */
import { Check, X } from "lucide-react";
import { config } from "@/config";
import { useAppStore } from "@/store/appStore";

const CanvasDrawer = ({ onClose }: { onClose: () => void }) => {
  const project = useAppStore((s) => s.activeProject);
  const setCanvas = useAppStore((s) => s.setCanvas);

  if (!project) return null;

  const pick = (ratioId: string) => {
    void setCanvas(ratioId);
    onClose(); // back to the preview: the new shape is on screen
  };

  return (
    <div data-testid="canvas-drawer" className="fixed inset-0 z-50 bg-black/70" onClick={onClose}>
      <div
        data-testid="canvas-drawer-panel"
        className="absolute inset-x-0 bottom-0 rounded-t-2xl border-t border-white/10 bg-editor px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 text-editor-foreground shadow-2xl md:inset-y-0 md:left-auto md:right-0 md:w-[26rem] md:max-w-[90vw] md:rounded-l-2xl md:rounded-tr-none md:border-t-0 md:border-l md:pb-4"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Canvas</h2>
          <button
            aria-label="Close canvas"
            onClick={onClose}
            className="rounded-full p-2 transition active:scale-95"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-3 flex flex-col gap-2 pb-2">
          {config.canvas.ratios.map((ratio) => {
            const selected =
              project.canvas.width === ratio.width && project.canvas.height === ratio.height;
            return (
              <button
                key={ratio.id}
                data-testid={`canvas-${ratio.id}`}
                aria-pressed={selected}
                onClick={() => pick(ratio.id)}
                className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition active:scale-[0.99] ${
                  selected ? "border-primary bg-primary/10" : "border-white/15 hover:bg-white/5"
                }`}
              >
                <span
                  aria-hidden
                  className={`shrink-0 rounded border-2 ${
                    selected ? "border-primary" : "border-white/40"
                  }`}
                  style={{
                    // The little shape glyph keeps the ratio legible at a glance.
                    width: ratio.width >= ratio.height ? 22 : 22 * (ratio.width / ratio.height),
                    height: ratio.height > ratio.width ? 22 : 22 * (ratio.height / ratio.width),
                  }}
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{ratio.label}</span>
                  <span className="block text-xs text-white/50">
                    {ratio.width}×{ratio.height}
                  </span>
                </span>
                {selected && <Check className="h-5 w-5 shrink-0 text-primary" />}
              </button>
            );
          })}
        </div>

        <p className="pb-2 text-xs text-white/45">
          Photos and clips that don't fit the canvas get a blurred background fill.
        </p>
      </div>
    </div>
  );
};

export default CanvasDrawer;

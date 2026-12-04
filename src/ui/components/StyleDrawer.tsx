/**
 * Style drawer (M8, Stage 05 Flow F / Stage 06 tool row). No reference
 * screenshot exists for this screen, so it follows the brief's spec in our
 * established dark-sheet look: pick another style and the engine rebuilds
 * the unlocked slots with it (locks stay pinned — FR-16/17). The one-liners
 * come from Stage 07's style examples; only styles the engine ships are
 * listed, and the selection reflects Project.style (Stage 10: UI → store →
 * engine), so undo visibly restores it.
 */
import { Check, X } from "lucide-react";
import { listStyles } from "@/engine/styles";
import { useAppStore } from "@/store/appStore";

/** Short, calm, helpful (Stage 06 microcopy): what this style feels like. */
const ONE_LINERS: Record<string, string> = {
  energetic: "Fast cuts, punchy and bright",
  cinematic: "Slow push-ins, calm and film-like",
};

const StyleDrawer = ({ onClose }: { onClose: () => void }) => {
  const project = useAppStore((s) => s.activeProject);
  const setStyle = useAppStore((s) => s.setStyle);

  if (!project) return null;

  const pick = (styleId: string) => {
    setStyle(styleId);
    onClose(); // back to the preview: Flow F watches the rebuilt edit
  };

  return (
    <div data-testid="style-drawer" className="fixed inset-0 z-50 bg-black/70" onClick={onClose}>
      <div
        className="absolute inset-x-0 bottom-0 rounded-t-2xl border-t border-white/10 bg-editor px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 text-editor-foreground shadow-2xl md:inset-y-0 md:left-auto md:right-0 md:w-[26rem] md:max-w-[90vw] md:rounded-l-2xl md:rounded-tr-none md:border-t-0 md:border-l md:pb-4"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Style</h2>
          <button
            aria-label="Close style"
            onClick={onClose}
            className="rounded-full p-2 transition active:scale-95"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-3 flex flex-col gap-2 pb-2">
          {listStyles().map((style) => {
            const selected = project.style === style.id;
            return (
              <button
                key={style.id}
                data-testid={`style-${style.id}`}
                aria-pressed={selected}
                onClick={() => pick(style.id)}
                className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition active:scale-[0.99] ${
                  selected ? "border-primary bg-primary/10" : "border-white/15 hover:bg-white/5"
                }`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{style.label}</span>
                  <span className="block text-xs text-white/50">{ONE_LINERS[style.id] ?? ""}</span>
                </span>
                {selected && <Check className="h-5 w-5 shrink-0 text-primary" />}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default StyleDrawer;

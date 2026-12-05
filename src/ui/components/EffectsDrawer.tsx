/**
 * Effects drawer (M12, FR-13/FR-14 / Stage 06 tool row): apply one of the
 * registered effect presets across the whole timeline (or clear them) in a
 * single undo step. The style builder already picks effects per slot on
 * build and shuffle (Stage 07's heavy-effect cap); this is the manual,
 * project-level override — one tap, the sheet closes and the preview shows
 * the result, like the Style drawer (Flow F).
 *
 * Only registry-registered ids appear (Stage 14 rule 2); the labels match
 * the slot panel's Effect row so the two surfaces read the same.
 */
import { Check, X } from "lucide-react";
import type { PresetRef } from "@/engine/types";
import { useAppStore } from "@/store/appStore";

/** Registered effect ids (resolveEffect in presets/registry.ts). */
const EFFECT_OPTIONS: { id: string | null; label: string; ref: PresetRef | null }[] = [
  { id: null, label: "None", ref: null },
  { id: "shake", label: "Camera shake", ref: { id: "shake" } },
  { id: "glitch", label: "Glitch", ref: { id: "glitch" } },
  { id: "grain", label: "Film grain", ref: { id: "grain" } },
  { id: "vignette", label: "Vignette", ref: { id: "vignette" } },
];

const EffectsDrawer = ({ onClose }: { onClose: () => void }) => {
  const project = useAppStore((s) => s.activeProject);
  const setEffectAll = useAppStore((s) => s.setEffectAll);

  if (!project) return null;

  // Highlight the option only when every slot already carries it.
  const first = project.slots[0]?.effect?.id ?? null;
  const uniform =
    project.slots.length > 0 && project.slots.every((slot) => (slot.effect?.id ?? null) === first)
      ? first
      : undefined;

  const pick = (effect: PresetRef | null) => {
    setEffectAll(effect);
    onClose(); // back to the preview: the look applies immediately
  };

  return (
    <div data-testid="effects-drawer" className="fixed inset-0 z-50 bg-black/70" onClick={onClose}>
      <div
        data-testid="effects-drawer-panel"
        className="absolute inset-x-0 bottom-0 rounded-t-2xl border-t border-white/10 bg-editor px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 text-editor-foreground shadow-2xl md:inset-y-0 md:left-auto md:right-0 md:w-[26rem] md:max-w-[90vw] md:rounded-l-2xl md:rounded-tr-none md:border-t-0 md:border-l md:pb-4"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Effects</h2>
          <button
            aria-label="Close effects"
            onClick={onClose}
            className="rounded-full p-2 transition active:scale-95"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-3 flex flex-col gap-2 pb-2">
          {EFFECT_OPTIONS.map((option) => {
            const selected = uniform === option.id;
            return (
              <button
                key={option.id ?? "none"}
                data-testid={`effect-${option.id ?? "none"}`}
                aria-pressed={selected}
                onClick={() => pick(option.ref)}
                className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition active:scale-[0.99] ${
                  selected ? "border-primary bg-primary/10" : "border-white/15 hover:bg-white/5"
                }`}
              >
                <span className="min-w-0 flex-1 text-sm font-medium">{option.label}</span>
                {selected && <Check className="h-5 w-5 shrink-0 text-primary" />}
              </button>
            );
          })}
        </div>

        <p className="pb-2 text-xs text-white/45">
          Applies to every clip. The Style's own picks stay on shuffle.
        </p>
      </div>
    </div>
  );
};

export default EffectsDrawer;

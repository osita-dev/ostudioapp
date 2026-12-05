/**
 * Speed drawer (M12, FR-13/FR-14 / Stage 06 tool row): apply one of the
 * registered speed presets across the timeline in a single undo step. The
 * refit needs each source's real length, so the store action reads the
 * media records itself; locked clips are left alone because a lock freezes
 * the slot's duration and a speed change refits it (FR-16/FR-17, flagged).
 *
 * Same one-tap pattern as the Style drawer: pick, the sheet closes, the
 * preview shows the result. Per-clip changes stay in the slot panel (FR-13).
 */
import { Check, X } from "lucide-react";
import { config } from "@/config";
import type { PresetRef } from "@/engine/types";
import { useAppStore } from "@/store/appStore";

const SPEED_OPTIONS: { id: string; label: string; ref: PresetRef }[] = [
  { id: "normal", label: "Normal", ref: { id: "normal" } },
  { id: "slow", label: "Slow", ref: { id: "slow" } },
  { id: "fast", label: "Fast", ref: { id: "fast" } },
];

const SPEED_RATES: Record<string, number> = {
  normal: 1,
  slow: config.presets.slowRate,
  fast: config.presets.fastRate,
};

const SpeedDrawer = ({ onClose }: { onClose: () => void }) => {
  const project = useAppStore((s) => s.activeProject);
  const setSpeedAll = useAppStore((s) => s.setSpeedAll);

  if (!project) return null;

  // Highlight the option only when every slot already carries it.
  const first = project.slots[0]?.speed.id ?? null;
  const uniform =
    project.slots.length > 0 && project.slots.every((slot) => slot.speed.id === first)
      ? first
      : undefined;

  const pick = (speed: PresetRef) => {
    void setSpeedAll(speed);
    onClose(); // back to the preview: the new pacing is on screen
  };

  return (
    <div data-testid="speed-drawer" className="fixed inset-0 z-50 bg-black/70" onClick={onClose}>
      <div
        data-testid="speed-drawer-panel"
        className="absolute inset-x-0 bottom-0 rounded-t-2xl border-t border-white/10 bg-editor px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 text-editor-foreground shadow-2xl md:inset-y-0 md:left-auto md:right-0 md:w-[26rem] md:max-w-[90vw] md:rounded-l-2xl md:rounded-tr-none md:border-t-0 md:border-l md:pb-4"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Speed</h2>
          <button
            aria-label="Close speed"
            onClick={onClose}
            className="rounded-full p-2 transition active:scale-95"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-3 flex flex-col gap-2 pb-2">
          {SPEED_OPTIONS.map((option) => {
            const selected = uniform === option.id;
            return (
              <button
                key={option.id}
                data-testid={`speed-${option.id}`}
                aria-pressed={selected}
                onClick={() => pick(option.ref)}
                className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition active:scale-[0.99] ${
                  selected ? "border-primary bg-primary/10" : "border-white/15 hover:bg-white/5"
                }`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{option.label}</span>
                  <span className="block text-xs text-white/50">{SPEED_RATES[option.id]}×</span>
                </span>
                {selected && <Check className="h-5 w-5 shrink-0 text-primary" />}
              </button>
            );
          })}
        </div>

        <p className="pb-2 text-xs text-white/45">
          Applies to every unlocked clip. Locked clips keep their speed.
        </p>
      </div>
    </div>
  );
};

export default SpeedDrawer;

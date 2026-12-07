/**
 * Energy drawer (P2-M10, Stage 06 "Editor tool row: add Energy"): the
 * Calm → Hype slider against the built project's Energy (0..100). The
 * thumb follows the pointer live; ONE commit re-plans the unlocked slots
 * through one appStore action — one undo step (Stage 09 step 7). The
 * sheet STAYS OPEN after a commit (the Sound drawer's A/B rule): the user
 * slides while the edit re-plans behind it. It reads Project.energy, not
 * the pre-build sheet state, so undo restores the slider with the project
 * (history carries the project only).
 */
import { useState } from "react";
import { X } from "lucide-react";
import { useAppStore } from "@/store/appStore";
import { Slider } from "@/ui/components/slider";

const EnergyDrawer = ({ onClose }: { onClose: () => void }) => {
  const energy = useAppStore((s) => s.activeProject?.energy);
  const setEnergy = useAppStore((s) => s.setEnergy);

  // The thumb follows the pointer live; the commit writes one history entry.
  const [dragging, setDragging] = useState<number | null>(null);
  if (energy === undefined) return null;
  const value = dragging ?? energy;

  return (
    <div
      data-testid="energy-drawer"
      className="fixed inset-0 z-50 bg-black/70"
      onClick={onClose}
    >
      <div
        data-testid="energy-drawer-panel"
        className="absolute inset-x-0 bottom-0 rounded-t-2xl border-t border-white/10 bg-editor px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 text-editor-foreground shadow-2xl md:inset-y-0 md:left-auto md:right-0 md:w-[26rem] md:max-w-[90vw] md:rounded-l-2xl md:rounded-tr-none md:border-t-0 md:border-l md:pb-4"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Energy</h2>
          <button
            aria-label="Close energy"
            onClick={onClose}
            className="rounded-full p-2 transition active:scale-95"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="pt-4">
          <div className="flex items-baseline justify-between text-sm">
            <span className="font-medium">Energy</span>
            <span data-testid="energy-value" className="tabular-nums text-white/60">
              {value}
            </span>
          </div>
          <Slider
            data-testid="energy-drawer-slider"
            aria-label="Energy"
            className="mt-3"
            min={0}
            max={100}
            step={1}
            value={[value]}
            onValueChange={(values) => setDragging(values[0] ?? 0)}
            onValueCommit={(values) => {
              setDragging(null);
              setEnergy(values[0] ?? 0);
            }}
          />
          <div className="mt-1 flex justify-between text-xs text-white/50">
            <span data-testid="energy-drawer-low">Calm</span>
            <span data-testid="energy-drawer-high">Hype</span>
          </div>
          <p className="mt-2 text-xs text-white/45">
            Re-plans the unlocked clips — locked ones keep their edit.
          </p>
        </div>
      </div>
    </div>
  );
};

export default EnergyDrawer;

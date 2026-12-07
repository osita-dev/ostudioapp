/**
 * Shuffle drawer (M8, Stage 06 screen 6 / Stage 05 Flow D). No reference
 * screenshot exists for this screen, so it follows the brief's spec in our
 * established dark-sheet look (same pattern as MusicDrawer): a big Shuffle
 * button, the Keep order / Random order toggle (FR-18) and Lock all / Unlock
 * all (FR-19). A lock pins a slot's clip, trimmed part and duration only
 * (FR-17) — effect, transition and camera around it still change on a
 * shuffle; per-slot lock toggles join the timeline with M9, so the count
 * line and Lock all are how locks surface here. Everything lives in
 * appStore (Stage 10: UI → store).
 *
 * P2-M10 (Stage 06): the note under the Shuffle button — a shuffle never
 * changes the type, so it always keeps the recipe style the edit is
 * planned from ("Shuffle keeps the … style").
 */
import { Lock, LockOpen, Shuffle as ShuffleIcon, X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { getRecipe } from "@/engine/recipes";
import { useAppStore } from "@/store/appStore";
import { Button } from "@/ui/components/button";

const ShuffleDrawer = ({ onClose }: { onClose: () => void }) => {
  const { toast } = useToast();
  const project = useAppStore((s) => s.activeProject);
  const shuffle = useAppStore((s) => s.shuffle);
  const setKeepOrder = useAppStore((s) => s.setKeepOrder);
  const setLockedAll = useAppStore((s) => s.setLockedAll);

  if (!project) return null;
  const total = project.slots.length;
  const lockedCount = project.slots.filter((slot) => slot.locked).length;
  const allLocked = total > 0 && lockedCount === total;
  // P2-M10: the recipe style this edit is planned from (Phase 1 builds
  // resolve nothing → no note).
  const recipe = project.resolved ? getRecipe(project.resolved.recipeId) : null;

  const runShuffle = () => {
    if (!shuffle()) {
      // FR-19: shuffle says so instead of doing nothing.
      toast({ title: "Everything is locked. Unlock a clip to shuffle" });
      return;
    }
    onClose(); // back to the preview: Flow D watches, then locks what to keep
  };

  const orderButton = (keep: boolean, label: string, testid: string) => (
    <button
      data-testid={testid}
      aria-pressed={project.keepOrder === keep}
      onClick={() => setKeepOrder(keep)}
      className={`flex-1 rounded-md px-3 py-2 text-sm font-medium transition active:scale-[0.98] ${
        project.keepOrder === keep
          ? "bg-primary text-primary-foreground"
          : "text-white/60 hover:bg-white/10"
      }`}
    >
      {label}
    </button>
  );

  return (
    <div data-testid="shuffle-drawer" className="fixed inset-0 z-50 bg-black/70" onClick={onClose}>
      <div
        className="absolute inset-x-0 bottom-0 rounded-t-2xl border-t border-white/10 bg-editor px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 text-editor-foreground shadow-2xl md:inset-y-0 md:left-auto md:right-0 md:w-[26rem] md:max-w-[90vw] md:rounded-l-2xl md:rounded-tr-none md:border-t-0 md:border-l md:pb-4"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Shuffle</h2>
          <button
            aria-label="Close shuffle"
            onClick={onClose}
            className="rounded-full p-2 transition active:scale-95"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p data-testid="shuffle-locked" className="mt-1 text-xs text-white/50">
          {lockedCount} of {total} clips locked
        </p>
        {allLocked && (
          <p data-testid="shuffle-all-locked" className="mt-2 text-sm text-white/70">
            Everything is locked. Unlock a clip to shuffle
          </p>
        )}

        <div className="mt-4 flex gap-2">
          {orderButton(true, "Keep order", "shuffle-order-keep")}
          {orderButton(false, "Random order", "shuffle-order-random")}
        </div>

        <Button
          data-testid="shuffle-run"
          onClick={runShuffle}
          className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-full text-base"
        >
          <ShuffleIcon className="h-5 w-5" />
          Shuffle
        </Button>

        {recipe && (
          <p data-testid="shuffle-note" className="mt-2 text-center text-xs text-white/50">
            Shuffle keeps the {recipe.label} style
          </p>
        )}

        <div className="mt-3 flex gap-2 pb-2">
          <button
            data-testid="shuffle-lock-all"
            onClick={() => setLockedAll(true)}
            disabled={allLocked}
            className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-white/25 py-2.5 text-sm font-medium text-white transition hover:bg-white/10 active:scale-[0.98] disabled:opacity-40"
          >
            <Lock className="h-4 w-4" />
            Lock all
          </button>
          <button
            data-testid="shuffle-unlock-all"
            onClick={() => setLockedAll(false)}
            disabled={lockedCount === 0}
            className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-white/25 py-2.5 text-sm font-medium text-white transition hover:bg-white/10 active:scale-[0.98] disabled:opacity-40"
          >
            <LockOpen className="h-4 w-4" />
            Unlock all
          </button>
        </div>
      </div>
    </div>
  );
};

export default ShuffleDrawer;

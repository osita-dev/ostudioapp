/**
 * Stage overlay (flow per the owner: Home circle → this stage → NEW → the
 * Recent picker). Reference screenshot 223252: Home stays visible behind a
 * washed-out white veil, the NEW pill with its dashed + square floats centred,
 * and the drafts list hangs below it — drafts arrive with M11, so until then
 * only the pill shows (no fake list).
 */
import { Plus } from "lucide-react";
import DraftsList from "@/ui/components/DraftsList";

interface StageOverlayProps {
  onNew: () => void;
  onClose: () => void;
}

const StageOverlay = ({ onNew, onClose }: StageOverlayProps) => (
  <div
    className="fixed inset-0 z-40 flex items-center justify-center bg-white/85"
    onClick={onClose}
    role="presentation"
  >
    {/* Clicks inside the stage must not dismiss it. */}
    <div
      className="flex w-[58%] max-w-sm flex-col gap-4"
      onClick={(event) => event.stopPropagation()}
    >
      <button
        type="button"
        aria-label="New project"
        onClick={onNew}
        className="flex h-16 items-center justify-between rounded-2xl bg-primary pl-7 pr-4 shadow-lg transition active:scale-[0.98]"
      >
        <span className="text-xl font-extrabold tracking-wide text-primary-foreground">
          NEW
        </span>
        <span className="flex h-12 w-12 items-center justify-center rounded-xl border-2 border-dashed border-primary-foreground/80">
          <Plus className="h-6 w-6 text-primary-foreground" strokeWidth={2.5} />
        </span>
      </button>
      {/* Draft cards (thumbnail, date, length, ⋮ menu) with the "N drafts"
          footer, M11 (reference 223252). */}
      <DraftsList />
    </div>
  </div>
);

export default StageOverlay;

/**
 * Slot panel (M9, Stage 06 screen 5): "Tapping a slot opens its panel:
 * Effect, Transition, Speed, Camera, Replace, Delete, Lock." It sits
 * between the timeline and the tool row — NOT a modal, so the timeline
 * stays interactive for trim and reorder while the panel is up (the
 * reference's selected clip keeps its handles visible, screenshots
 * 023633/023646). The four preset rows are shadcn Dropdowns bound to the
 * registry (Stage 10: UI → store → engine); every pick is one store action
 * and therefore one undo step (Flow E, FR-25). M12 fills the Effect row
 * with the four registered effect presets (glitch, shake, grain, vignette).
 */
import { Check, ChevronDown, Lock, LockOpen, Repeat, Trash2, X } from "lucide-react";
import type { PresetRef } from "@/engine/types";
import { useToast } from "@/hooks/use-toast";
import { useAppStore } from "@/store/appStore";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/ui/components/dropdown-menu";
import type { SlotMediaInfo } from "@/ui/hooks/useMediaInfo";

interface Option {
  /** The stored id; null means "no preset" (cutless transition, no effect). */
  id: string | null;
  label: string;
  ref: PresetRef | null;
}

const NONE: Option = { id: null, label: "None", ref: null };

/** Only ids the registry can resolve (Stage 14: no fake entries). */
const EFFECTS: Option[] = [
  NONE,
  { id: "shake", label: "Camera shake", ref: { id: "shake" } },
  { id: "glitch", label: "Glitch", ref: { id: "glitch" } },
  { id: "grain", label: "Film grain", ref: { id: "grain" } },
  { id: "vignette", label: "Vignette", ref: { id: "vignette" } },
];

const TRANSITIONS: Option[] = [
  NONE,
  { id: "cut", label: "Cut", ref: { id: "cut" } },
  { id: "fade", label: "Fade", ref: { id: "fade" } },
];

const SPEEDS: Option[] = [
  { id: "normal", label: "Normal", ref: { id: "normal" } },
  { id: "slow", label: "Slow", ref: { id: "slow" } },
  { id: "fast", label: "Fast", ref: { id: "fast" } },
  // P2-M8: the velocity ramp (engine refits sweepSec to the slot length).
  { id: "ramp", label: "Ramp", ref: { id: "ramp" } },
];

const CAMERAS: Option[] = [
  { id: "none", label: "None", ref: { id: "none" } },
  { id: "push-in", label: "Push in", ref: { id: "push-in" } },
  { id: "pull-out", label: "Pull out", ref: { id: "pull-out" } },
];

interface SlotPanelProps {
  index: number;
  info: Map<string, SlotMediaInfo>;
  onClose(): void;
}

const SlotPanel = ({ index, info, onClose }: SlotPanelProps) => {
  const { toast } = useToast();
  const project = useAppStore((s) => s.activeProject);
  const setSlotPreset = useAppStore((s) => s.setSlotPreset);
  const deleteSlot = useAppStore((s) => s.deleteSlot);
  const replaceSlotMedia = useAppStore((s) => s.replaceSlotMedia);
  const toggleSlotLock = useAppStore((s) => s.toggleSlotLock);

  const slot = project?.slots[index];
  if (!project || !slot) return null;
  const media = info.get(slot.mediaId);
  const mediaReady = media !== undefined;

  const current = (field: "effect" | "transitionOut" | "speed" | "camera"): string => {
    if (field === "effect") return slot.effect?.id ?? "null";
    if (field === "transitionOut") return slot.transitionOut?.id ?? "null";
    if (field === "speed") return slot.speed.id;
    return slot.camera.id;
  };

  const row = (field: "effect" | "transitionOut" | "speed" | "camera", label: string, options: Option[]) => {
    const active = options.find((option) => option.id === current(field)) ?? NONE;
    // Testids read like the row's visible label ("Transition"), not the Slot field name.
    const slug = field === "transitionOut" ? "transition" : field;
    return (
      <DropdownMenu key={field}>
        <DropdownMenuTrigger asChild>
          <button
            data-testid={`slot-${slug}`}
            disabled={!mediaReady && field === "speed"} // the refit needs the source's length
            className="flex w-full items-center justify-between gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-left transition active:scale-[0.99] disabled:opacity-50"
          >
            <span className="text-xs text-white/60">{label}</span>
            <span className="flex items-center gap-1 text-sm font-medium">
              <span data-testid={`slot-${slug}-value`}>{active.label}</span>
              <ChevronDown className="h-4 w-4 text-white/50" />
            </span>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          className="min-w-36 border-white/10 bg-editor text-editor-foreground"
        >
          {options.map((option) => (
            <DropdownMenuItem
              key={option.id ?? "none"}
              data-testid={`slot-${slug}-${option.id ?? "none"}`}
              className="data-[highlighted]:bg-white/10"
              onSelect={() => {
                setSlotPreset(index, field, option.ref, {
                  kind: media?.kind ?? "photo",
                  duration: media?.duration ?? 0,
                  width: media?.width ?? 0,
                  height: media?.height ?? 0,
                });
              }}
            >
              {option.label}
              {active.id === option.id && <Check className="ml-auto" />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  };

  const doReplace = async (file: File | undefined) => {
    if (!file) return;
    const result = await replaceSlotMedia(index, file);
    if (result.ok) toast({ title: "Clip replaced." });
    else toast({ title: "Couldn't replace the clip.", description: result.reason });
  };

  const doDelete = () => {
    if (project.slots.length <= 1) {
      // The renderer and the rebuild paths need one clip (flagged to the owner).
      toast({ title: "This is the last clip." });
      return;
    }
    deleteSlot(index);
    onClose();
    toast({ title: "Clip deleted." });
  };

  return (
    <div data-testid="slot-panel" className="px-3 pb-2 pt-2">
      <div className="mb-2 flex items-center gap-2">
        <span className="text-sm font-semibold">Clip {index + 1}</span>
        <span className="min-w-0 flex-1 truncate text-xs text-white/50">
          {media ? `${media.name} · ${slot.duration.toFixed(1)}s` : "Loading…"}
        </span>
        <button
          aria-label="Close slot panel"
          onClick={onClose}
          className="rounded-full p-1.5 transition active:scale-95"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {row("effect", "Effect", EFFECTS)}
        {row("transitionOut", "Transition", TRANSITIONS)}
        {row("speed", "Speed", SPEEDS)}
        {row("camera", "Camera", CAMERAS)}
      </div>

      <div className="mt-2 grid grid-cols-3 gap-2">
        <label className="flex cursor-pointer flex-col items-center gap-1 rounded-xl border border-white/15 bg-white/5 py-2 text-xs transition active:scale-[0.99]">
          <Repeat className="h-4 w-4" />
          Replace
          <input
            type="file"
            accept="image/*,video/*"
            hidden
            data-testid="slot-replace-input"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              void doReplace(file);
            }}
          />
        </label>
        <button
          data-testid="slot-delete"
          onClick={doDelete}
          className="flex flex-col items-center gap-1 rounded-xl border border-white/15 bg-white/5 py-2 text-xs transition active:scale-[0.99]"
        >
          <Trash2 className="h-4 w-4" />
          Delete
        </button>
        <button
          data-testid="slot-lock"
          aria-pressed={slot.locked}
          onClick={() => toggleSlotLock(index)}
          className="flex flex-col items-center gap-1 rounded-xl border border-white/15 bg-white/5 py-2 text-xs transition active:scale-[0.99]"
        >
          {slot.locked ? <Lock className="h-4 w-4 text-primary" /> : <LockOpen className="h-4 w-4" />}
          {slot.locked ? "Locked" : "Lock"}
        </button>
      </div>
    </div>
  );
};

export default SlotPanel;

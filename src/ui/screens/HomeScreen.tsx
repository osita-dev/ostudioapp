/**
 * Home (M1, Stage 06 screen 1), laid out like the reference: the whole
 * screen carries the warm gradient, the brand sits top-left with the
 * settings icon, the middle stays open for the drafts list (M11), and the
 * CREATE NEW card near the bottom holds the round entry buttons. A circle
 * opens the stage overlay (NEW → Recent picker) with that tab preselected.
 */
import { useEffect, useRef, type ChangeEvent, type ReactNode } from "react";
import { Clapperboard, Image, Settings } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useAppStore } from "@/store/appStore";
import StageOverlay from "@/ui/screens/StageOverlay";
import DraftsList from "@/ui/components/DraftsList";
import type { PickerTab } from "@/media/metadata";

type CreateTab = Exclude<PickerTab, "all">;

const HomeScreen = () => {
  const inputRef = useRef<HTMLInputElement>(null);
  const screen = useAppStore((s) => s.screen);
  const setScreen = useAppStore((s) => s.setScreen);
  const chooseFiles = useAppStore((s) => s.chooseFiles);
  const setPickerTab = useAppStore((s) => s.setPickerTab);
  const refreshDrafts = useAppStore((s) => s.refreshDrafts);
  const { toast } = useToast();

  // M11: the card list always shows what storage holds (Flow H step 2),
  // including right after a menu action elsewhere in the app.
  useEffect(() => {
    void refreshDrafts();
  }, [refreshDrafts]);

  // The circle picks which picker tab the Recent view opens on (the dialog
  // itself always offers photos and videos, so the tabs can widen the view).
  const startPick = (tab: CreateTab) => {
    setPickerTab(tab);
    setScreen("stage");
  };

  const onPick = (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files && files.length > 0) chooseFiles(Array.from(files));
    event.target.value = ""; // allow re-picking the same files later
  };

  const circle = (tab: CreateTab, label: string, gradient: string, icon: ReactNode) => (
    <button
      type="button"
      aria-label={`New ${label.toLowerCase()} project`}
      onClick={() => startPick(tab)}
      className="flex flex-col items-center gap-3 transition-transform active:scale-95"
    >
      <span
        className={`flex h-24 w-24 items-center justify-center rounded-full text-white shadow-lg ${gradient}`}
      >
        {icon}
      </span>
      <span className="text-base text-muted-foreground">{label}</span>
    </button>
  );

  return (
    <div className="gradient-warm flex min-h-dvh flex-col">
      <header className="flex items-center justify-between px-5 pb-4 pt-[max(1.25rem,env(safe-area-inset-top))]">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">O Studio</h1>
        <button
          type="button"
          aria-label="Settings"
          onClick={() => toast({ title: "Settings arrives in a later milestone." })}
          className="flex h-10 w-10 items-center justify-center rounded-full text-foreground/80 transition active:scale-95"
        >
          <Settings className="h-6 w-6" />
        </button>
      </header>

      {/* Brief (Stage 06 screen 1): the New button first, the drafts list
          below it; on tablet/desktop the whole column centers (M11). */}
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <p className="mb-4 px-5 text-sm font-bold uppercase tracking-wider text-foreground/75">
          Create new
        </p>
        <div className="rounded-3xl bg-card px-4 py-7 shadow-xl">
          <div className="flex items-start justify-around">
            {circle("video", "Video", "create-video", (
              <Clapperboard className="h-10 w-10" strokeWidth={2} />
            ))}
            {circle("photo", "Photo", "create-photo", (
              <Image className="h-10 w-10" strokeWidth={2} />
            ))}
          </div>
        </div>

        <div className="mt-6 min-h-0 flex-1">
          <DraftsList />
        </div>
      </main>

      <input
        ref={inputRef}
        type="file"
        multiple
        accept="image/*,video/*"
        className="hidden"
        onChange={onPick}
      />

      {screen === "stage" && (
        <StageOverlay
          onNew={() => inputRef.current?.click()}
          onClose={() => setScreen("home")}
        />
      )}
    </div>
  );
};

export default HomeScreen;

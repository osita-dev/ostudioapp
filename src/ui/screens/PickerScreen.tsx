/**
 * Picker (M1, Stage 06 screen 2), laid out like the reference: no top
 * header — the All / Video / Photo filters sit at the top right (active one
 * red), the grid is full-bleed and square, and the bottom bar carries the
 * close (✕), the selected count the brief requires, and the single mint
 * "+ Add" confirm. While the batch imports — and then while each video is
 * analysed for its usable part (M4) — the grid is replaced by progress with
 * a Cancel button, and the M6 length sheet opens over that phase (Flow A).
 */
import { useEffect, useMemo } from "react";
import { Check, Plus, X } from "lucide-react";
import { Button } from "@/ui/components/button";
import { Progress } from "@/ui/components/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/ui/components/tabs";
import { filterByTab, progressPercent, type PickerTab } from "@/media/metadata";
import { useAppStore } from "@/store/appStore";
import LengthSheet from "@/ui/components/LengthSheet";

const PickerScreen = () => {
  const pending = useAppStore((s) => s.pending);
  const importing = useAppStore((s) => s.importing);
  const analyzing = useAppStore((s) => s.analyzing);
  const lengthSheet = useAppStore((s) => s.lengthSheet);
  const tab = useAppStore((s) => s.pickerTab);
  const setPickerTab = useAppStore((s) => s.setPickerTab);
  const togglePending = useAppStore((s) => s.togglePending);
  const clearPending = useAppStore((s) => s.clearPending);
  const startImport = useAppStore((s) => s.startImport);
  const cancelAnalysis = useAppStore((s) => s.cancelAnalysis);

  // Nothing to show (user cancelled mid-flow) — return home.
  useEffect(() => {
    if (pending.length === 0 && !importing) clearPending();
  }, [pending.length, importing, clearPending]);

  // One object URL per pending item, revoked when the list changes.
  const urls = useMemo(
    () => new Map(pending.map((item) => [item.id, URL.createObjectURL(item.file)])),
    [pending],
  );
  useEffect(
    () => () => {
      for (const url of urls.values()) URL.revokeObjectURL(url);
    },
    [urls],
  );

  const visible = filterByTab(pending, tab);
  const selectedCount = pending.filter((item) => item.selected).length;

  // Two phases share one calm progress view: copying the files, then the
  // analysis that finds each video's usable part (M4, Stage 07 progress +
  // cancel). They never overlap, so one block covers both.
  const busy = importing ?? analyzing;
  const percent = importing
    ? progressPercent(importing.done, importing.total)
    : analyzing
      ? ((analyzing.done + analyzing.fraction) / Math.max(1, analyzing.total)) * 100
      : 0;
  const label = importing
    ? `Importing ${Math.min(importing.done + 1, importing.total)} of ${importing.total}${
        importing.current ? ` — ${importing.current}` : ""
      }`
    : analyzing
      ? `Finding best parts ${Math.min(analyzing.done + 1, analyzing.total)} of ${analyzing.total}${
          analyzing.current ? ` — ${analyzing.current}` : ""
        }`
      : "";

  const cell = (item: (typeof pending)[number]) => {
    const url = urls.get(item.id);
    return (
      <div key={item.id} className="relative aspect-square overflow-hidden bg-muted">
        {item.kind === "photo" ? (
          <img src={url} alt={item.file.name} className="h-full w-full object-cover" />
        ) : (
          <video
            src={url}
            muted
            playsInline
            preload="metadata"
            className="h-full w-full object-cover"
          />
        )}
        <button
          type="button"
          aria-label={`Select ${item.file.name}`}
          aria-pressed={item.selected}
          onClick={() => togglePending(item.id)}
          className={`absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full border-2 transition ${
            item.selected
              ? "border-primary bg-primary text-primary-foreground"
              : "border-white/80 bg-black/30 text-transparent"
          }`}
        >
          <Check className="h-4 w-4" strokeWidth={3} />
        </button>
      </div>
    );
  };

  return (
    <div className="flex min-h-dvh flex-col bg-card">
      {/* M6 Flow A step 4: over the analysis phase (which stays cancellable). */}
      {lengthSheet && <LengthSheet />}
      {busy ? (
        <div
          className={`flex flex-1 flex-col items-center justify-center gap-4 px-6 ${
            // With the length sheet open over the analysis (M6 Flow A), the
            // block centers in the space ABOVE the sheet — the sheet is
            // bottom-anchored and taller since P2-M10 added Energy, so a
            // centered Cancel would otherwise hide underneath it (M4 keeps
            // Cancel clickable; the dim alone is not enough).
            lengthSheet ? "pb-[50vh]" : ""
          }`}
          data-testid={analyzing ? "analysis-progress" : "import-progress"}
        >
          <Progress value={percent} className="w-full max-w-sm" />
          <p className="text-center text-sm text-muted-foreground" aria-live="polite">
            {label}
          </p>
          {analyzing && (
            <Button
              variant="outline"
              onClick={cancelAnalysis}
              className="h-10 rounded-full px-6"
              data-testid="analysis-cancel"
            >
              Cancel
            </Button>
          )}
        </div>
      ) : (
        <>
          <Tabs
            value={tab}
            onValueChange={(value) => setPickerTab(value as PickerTab)}
            className="pt-[max(1rem,env(safe-area-inset-top))]"
          >
            <TabsList className="h-auto w-full justify-end gap-5 rounded-none bg-transparent p-0 px-4">
              <TabsTrigger
                value="all"
                className="rounded-none px-0 text-sm font-semibold uppercase tracking-wide text-muted-foreground data-[state=active]:bg-transparent data-[state=active]:text-add data-[state=active]:shadow-none"
              >
                All
              </TabsTrigger>
              <TabsTrigger
                value="video"
                className="rounded-none px-0 text-sm font-semibold uppercase tracking-wide text-muted-foreground data-[state=active]:bg-transparent data-[state=active]:text-add data-[state=active]:shadow-none"
              >
                Video
              </TabsTrigger>
              <TabsTrigger
                value="photo"
                className="rounded-none px-0 text-sm font-semibold uppercase tracking-wide text-muted-foreground data-[state=active]:bg-transparent data-[state=active]:text-add data-[state=active]:shadow-none"
              >
                Photo
              </TabsTrigger>
            </TabsList>
            <TabsContent value={tab} className="mt-3">
              <div
                data-testid="picker-grid"
                className="grid grid-cols-4 gap-[2px] md:grid-cols-5 lg:grid-cols-6"
              >
                {visible.map(cell)}
              </div>
              {visible.length === 0 && (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  No {tab === "all" ? "" : tab} items here.
                </p>
              )}
            </TabsContent>
          </Tabs>

          <div className="mt-auto flex items-center justify-between gap-3 border-t px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <button
              type="button"
              aria-label="Cancel"
              onClick={clearPending}
              className="flex h-10 w-10 items-center justify-center rounded-full text-foreground transition active:scale-95"
            >
              <X className="h-5 w-5" />
            </button>
            <p className="text-sm text-muted-foreground">{selectedCount} selected</p>
            <Button
              onClick={() => void startImport()}
              disabled={selectedCount === 0}
              className="h-11 rounded-full px-6 text-base"
            >
              <Plus /> Add
            </Button>
          </div>
        </>
      )}
    </div>
  );
};

export default PickerScreen;

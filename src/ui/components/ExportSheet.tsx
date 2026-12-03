/**
 * Export sheet (M3, Stage 06 screen 8 / Flow I): the reference panel over a
 * dimmed editor — white EXPORT card, then Resolution / Frame Rate / Format /
 * Estimated size rows (screenshot 223755) — then progress with Cancel, then
 * save or share. Reference layout with our tokens and components (Stage 06);
 * every state lives in exportStore (Stage 10: UI → store).
 */
import type { MouseEvent, ReactNode } from "react";
import { Check, ChevronRight, Download, Share2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { config } from "@/config";
import { formatBytes } from "@/render/exportSchedule";
import { useExportStore } from "@/store/exportStore";
import { Button } from "@/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/ui/components/dropdown-menu";
import { Progress } from "@/ui/components/progress";

/** One right-aligned settings row: label … value (+ chevron when it opens). */
function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex w-full items-center justify-end gap-3 py-[19px]">
      <span className="flex-1 text-right text-sm text-white/60">{label}</span>
      {children}
    </div>
  );
}

const ExportSheet = () => {
  const { toast } = useToast();
  const phase = useExportStore((s) => s.phase);
  const support = useExportStore((s) => s.support);
  const resolutionWidth = useExportStore((s) => s.resolutionWidth);
  const fps = useExportStore((s) => s.fps);
  const progress = useExportStore((s) => s.progress);
  const error = useExportStore((s) => s.error);
  const result = useExportStore((s) => s.result);
  const estimatedBytes = useExportStore((s) => s.estimatedBytes);
  const closeSheet = useExportStore((s) => s.closeSheet);
  const setResolution = useExportStore((s) => s.setResolution);
  const setFps = useExportStore((s) => s.setFps);
  const start = useExportStore((s) => s.start);
  const cancel = useExportStore((s) => s.cancel);
  const save = useExportStore((s) => s.save);
  const share = useExportStore((s) => s.share);

  const shareResult = () => {
    void share().then((ok) => {
      if (!ok) toast({ title: "Sharing is not available here." });
    });
  };

  // The dimmed editor stays visible behind the panel (reference: everything
  // darkens, the sheet floats on top). The backdrop dismisses everything
  // except a running export — that one has an explicit Cancel.
  const backdrop = (panel: ReactNode) => (
    <div
      data-testid="export-sheet"
      className="fixed inset-0 z-50 bg-black/70"
      onClick={() => {
        if (phase !== "running") closeSheet();
      }}
    >
      {panel}
    </div>
  );

  const stop = (event: MouseEvent) => event.stopPropagation();

  if (phase === "running") {
    return backdrop(
      <div className="absolute inset-0 flex items-center justify-center px-8" onClick={stop}>
        <div className="w-full max-w-xs rounded-2xl border border-white/10 bg-editor p-5 text-editor-foreground shadow-2xl">
          <div className="flex items-baseline justify-between">
            <p className="text-sm font-semibold">Exporting…</p>
            <p className="text-sm tabular-nums text-editor-foreground/70" data-testid="export-percent">
              {Math.round(progress * 100)}%
            </p>
          </div>
          <Progress value={progress * 100} className="mt-3" />
          {/* Explicit dark styling: the shadcn outline variant carries the
              light background token and would vanish on this panel. */}
          <button
            className="mt-4 w-full rounded-lg border border-white/25 py-2.5 text-sm font-medium text-white transition hover:bg-white/10 active:scale-[0.98]"
            onClick={() => cancel()}
            data-testid="export-cancel"
          >
            Cancel
          </button>
        </div>
      </div>,
    );
  }

  if (phase === "done" && result) {
    return backdrop(
      <div className="absolute inset-0 flex items-center justify-center px-8" onClick={stop}>
        <div className="w-full max-w-xs rounded-2xl border border-white/10 bg-editor p-5 text-editor-foreground shadow-2xl">
          <p className="text-sm font-semibold">Export ready</p>
          <p className="mt-1 truncate text-xs text-editor-foreground/70">{result.fileName}</p>
          <p className="text-xs tabular-nums text-editor-foreground/70">
            {formatBytes(result.bytes)}
          </p>
          <Button
            className="mt-4 w-full"
            onClick={() => void save()}
            data-testid="export-save"
          >
            <Download className="mr-2 h-4 w-4" />
            Save
          </Button>
          {result.shareable && (
            <button
              className="mt-2 w-full rounded-lg border border-white/25 py-2.5 text-sm font-medium text-white transition hover:bg-white/10 active:scale-[0.98]"
              onClick={shareResult}
              data-testid="export-share"
            >
              <Share2 className="mr-2 inline h-4 w-4 align-text-bottom" />
              Share
            </button>
          )}
          <button
            className="mt-3 w-full text-xs text-editor-foreground/60 transition hover:text-editor-foreground"
            onClick={() => closeSheet()}
          >
            Close
          </button>
        </div>
      </div>,
    );
  }

  if (phase === "error") {
    return backdrop(
      <div className="absolute inset-0 flex items-center justify-center px-8" onClick={stop}>
        <div className="w-full max-w-xs rounded-2xl border border-white/10 bg-editor p-5 text-editor-foreground shadow-2xl">
          <p className="text-sm font-semibold">Export failed</p>
          <p className="mt-1 text-xs leading-relaxed text-editor-foreground/70">
            {error ?? "Something went wrong while exporting."}
          </p>
          <button
            className="mt-4 w-full rounded-lg border border-white/25 py-2.5 text-sm font-medium text-white transition hover:bg-white/10 active:scale-[0.98]"
            onClick={() => closeSheet()}
            data-testid="export-close"
          >
            Close
          </button>
        </div>
      </div>,
    );
  }

  // Settings panel (idle + checking): the card waits for a green check on
  // the current settings; a failed check shows Flow J's message underneath
  // while the rows stay usable so the fix (720p) can be picked right there.
  const canStart = support?.ok === true;
  return backdrop(
    <div
      className="absolute right-4 top-[104px] flex w-[54%] max-w-[220px] flex-col items-end"
      onClick={stop}
    >
      <button
        data-testid="export-start"
        disabled={!canStart}
        onClick={() => void start()}
        className="w-full rounded-2xl bg-white py-4 text-center text-base font-bold uppercase tracking-wide text-black shadow-lg transition active:scale-[0.98] disabled:opacity-60"
      >
        Export
      </button>

      <div className="mt-1 w-full text-white">
        <Row label="Resolution">
          <DropdownMenu>
            <DropdownMenuTrigger className="flex items-center gap-1 outline-none">
              <span className="text-base font-bold">
                {config.export.resolutions.find((r) => r.width === resolutionWidth)?.label ??
                  `${resolutionWidth}p`}
              </span>
              <ChevronRight className="h-5 w-5" aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="min-w-28 border-white/10 bg-zinc-950 text-white"
            >
              {config.export.resolutions.map((resolution) => (
                <DropdownMenuItem
                  key={resolution.width}
                  onSelect={() => setResolution(resolution.width)}
                  className="justify-between gap-6"
                >
                  {resolution.label}
                  {resolution.width === resolutionWidth && <Check className="h-4 w-4" />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </Row>

        <Row label="Frame Rate">
          <DropdownMenu>
            <DropdownMenuTrigger className="flex items-center gap-1 outline-none">
              <span className="text-base font-bold">{fps}fps</span>
              <ChevronRight className="h-5 w-5" aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="min-w-28 border-white/10 bg-zinc-950 text-white"
            >
              {config.export.fpsOptions.map((option) => (
                <DropdownMenuItem
                  key={option}
                  onSelect={() => setFps(option)}
                  className="justify-between gap-6"
                >
                  {option}fps
                  {option === fps && <Check className="h-4 w-4" />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </Row>

        {/* Format is static MP4 (owner decision, 2026-12-03). */}
        <Row label="Format">
          <span className="text-base font-bold">MP4</span>
          <span className="h-5 w-5" aria-hidden />
        </Row>

        <div className="my-2.5 ml-auto h-px w-[86%] bg-white/30" />

        <Row label="Estimated size">
          <span className="text-base font-bold tabular-nums">{formatBytes(estimatedBytes)}</span>
          <span className="h-5 w-5" aria-hidden />
        </Row>
      </div>

      {support && !support.ok && (
        <p className="mt-3 w-full text-right text-xs leading-relaxed text-white/70">
          {support.reason}
        </p>
      )}
    </div>,
  );
};

export default ExportSheet;

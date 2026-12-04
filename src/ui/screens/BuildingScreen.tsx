/**
 * Building screen (M7, Stage 06 screen 4 / Flow A step 5): the calm progress
 * view between the length sheet and the editor. It names the brief's four
 * building steps — reading clips, finding best parts, finding beats,
 * building edit — ticking each as the real builder finishes it, with a
 * progress bar and Cancel. Cancel returns to the length sheet with the
 * choice intact (the store re-opens it for the same batch). No reference
 * screenshot exists for this screen, so it follows the brief's spec with
 * our established dark look (Stage 06); all state lives in appStore.
 */
import { Check, Loader2 } from "lucide-react";
import { useAppStore } from "@/store/appStore";
import { Button } from "@/ui/components/button";
import { Progress } from "@/ui/components/progress";

const BuildingScreen = () => {
  const building = useAppStore((s) => s.building);
  const cancelBuilding = useAppStore((s) => s.cancelBuilding);

  if (!building) return null;
  const { steps, current } = building;
  const done = steps.filter((step) => step.done).length;
  const percent = (done / Math.max(1, steps.length)) * 100;

  return (
    <div
      data-testid="building-screen"
      className="flex min-h-dvh flex-col bg-card text-card-foreground"
    >
      <div className="flex flex-1 flex-col items-center justify-center gap-7 px-6">
        <Progress value={percent} className="w-full max-w-sm" />

        {/* One row per Flow A step: finished ticks, current spins, rest dim. */}
        <ul className="w-full max-w-sm space-y-3.5" aria-live="polite">
          {steps.map((step, index) => {
            const isCurrent = index === current && !step.done;
            return (
              <li
                key={step.id}
                data-testid={`building-step-${step.id}`}
                data-state={step.done ? "done" : isCurrent ? "current" : "pending"}
                className="flex items-center gap-3 text-sm"
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                    step.done
                      ? "bg-primary text-primary-foreground"
                      : isCurrent
                        ? "text-primary"
                        : "text-muted-foreground/40"
                  }`}
                >
                  {step.done ? (
                    <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />
                  ) : isCurrent ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                  ) : (
                    <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
                  )}
                </span>
                <span
                  className={
                    step.done || isCurrent ? "font-medium text-foreground" : "text-muted-foreground"
                  }
                >
                  {step.label}
                </span>
              </li>
            );
          })}
        </ul>

        <p className="text-xs text-muted-foreground">Building your edit…</p>
      </div>

      <div className="border-t px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <Button
          variant="outline"
          onClick={cancelBuilding}
          data-testid="building-cancel"
          className="h-10 w-full rounded-full"
        >
          Cancel
        </Button>
      </div>
    </div>
  );
};

export default BuildingScreen;

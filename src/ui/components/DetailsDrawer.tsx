/**
 * Details sheet (P2-M9, addendum Stage 06 "Details sheet: title, subtitle or
 * call to action, and logo. Optional" / ER-12): the fields the text planner
 * reads — words pop on beats from HERE, the end card holds title, call to
 * action and logo, and empty Details place NO text (the planner's rule, not
 * this sheet's: it only edits `project.details`).
 *
 * Commit rules mirror the Text drawer: typing commits on blur (one undo step
 * per field — one entry per keystroke would re-plan the words every key),
 * discrete picks (logo) commit immediately, and the sheet stays open while
 * editing (a surface, not a one-tap action). The logo imports as media that
 * is deliberately NOT batch footage — the end card reads it through the logo
 * cache, never as a slot.
 */
import { useRef, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useAppStore } from "@/store/appStore";

interface FieldProps {
  testId: string;
  label: string;
  hint?: string;
  value: string;
  onCommit: (value: string) => void;
}

/** One optional line of Details — commits on blur, like the Text drawer. */
const Field = ({ testId, label, hint, value, onCommit }: FieldProps) => {
  const [draft, setDraft] = useState(value);
  return (
    <div className="mt-4">
      <div className="flex items-baseline justify-between">
        <label htmlFor={testId} className="text-sm font-medium">
          {label}
        </label>
        {hint && <span className="text-xs text-white/45">{hint}</span>}
      </div>
      <input
        id={testId}
        data-testid={testId}
        type="text"
        value={draft}
        placeholder={hint}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => onCommit(draft)}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
        }}
        className="mt-2 w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-sm outline-none focus:border-primary"
      />
    </div>
  );
};

const DetailsDrawer = ({ onClose }: { onClose: () => void }) => {
  const project = useAppStore((s) => s.activeProject);
  const setDetails = useAppStore((s) => s.setDetails);
  const setLogo = useAppStore((s) => s.setLogo);
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  // The drawer remounts on open (parent keys it), so local drafts reset per
  // open — commits below pass through the store's no-change guard.
  const details = project?.details ?? {};

  if (!project) return null;

  const pickLogo = async (file: File | undefined) => {
    if (!file) return;
    const result = await setLogo(file);
    if (!result.ok) toast({ title: result.reason ?? "That logo could not be added." });
  };

  return (
    <div data-testid="details-drawer" className="fixed inset-0 z-50 bg-black/70" onClick={onClose}>
      <div
        data-testid="details-drawer-panel"
        className="absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-2xl border-t border-white/10 bg-editor px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 text-editor-foreground shadow-2xl md:inset-y-0 md:left-auto md:right-0 md:w-[26rem] md:max-w-[90vw] md:rounded-l-2xl md:rounded-tr-none md:border-t-0 md:border-l md:pb-4"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Details</h2>
          <button
            aria-label="Close details"
            onClick={onClose}
            className="rounded-full p-2 transition active:scale-95"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-1 text-xs leading-snug text-white/50">
          Your words pop on the beat and close on an end card. Leave this empty and no text
          is added.
        </p>

        <Field
          testId="details-title"
          label="Title"
          hint="The headline of your edit"
          value={details.title ?? ""}
          onCommit={(value) => setDetails({ title: value })}
        />
        <Field
          testId="details-subtitle"
          label="Subtitle"
          hint="An optional line under the title"
          value={details.subtitle ?? ""}
          onCommit={(value) => setDetails({ subtitle: value })}
        />
        <Field
          testId="details-cta"
          label="Call to action"
          hint="What viewers should do — “Follow for more”"
          value={details.cta ?? ""}
          onCommit={(value) => setDetails({ cta: value })}
        />

        {/* Logo: an image import, never batch footage (P2-M9). */}
        <div className="mt-4">
          <p className="text-sm font-medium">Logo</p>
          <input
            ref={fileRef}
            data-testid="details-logo-input"
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => {
              void pickLogo(event.target.files?.[0]);
              event.target.value = ""; // the same file may be re-picked
            }}
          />
          <div className="mt-2 flex items-center gap-2">
            {details.logoMediaId ? (
              <>
                <span className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-white/15 px-3 py-2.5 text-sm text-white/70">
                  <ImagePlus className="h-4 w-4 shrink-0" aria-hidden />
                  <span className="truncate">Logo added</span>
                </span>
                <button
                  data-testid="details-logo-remove"
                  onClick={() => void setLogo(null)}
                  className="rounded-xl border border-white/15 px-3 py-2.5 text-sm text-white/60 transition active:scale-95"
                >
                  Remove
                </button>
              </>
            ) : (
              <button
                data-testid="details-logo-add"
                onClick={() => fileRef.current?.click()}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-white/25 px-4 py-2.5 text-sm text-white/70 transition active:scale-[0.99] hover:bg-white/5"
              >
                <ImagePlus className="h-4 w-4" aria-hidden />
                Choose logo
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default DetailsDrawer;

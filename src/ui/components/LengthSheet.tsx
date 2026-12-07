/**
 * Length sheet (M6, Stage 06 screen 3 / Flow A step 4): the bottom sheet
 * that appears once a batch imports — while the analysis phase runs behind
 * it (FR-10) — with the length dropdown (Auto first, FR-4), greyed options
 * that keep their note (FR-5), and a single Build button. Tapping a greyed
 * option shows the three suggestions with the first pre-selected (FR-7/FR-8,
 * Flow B/C); Build applies the choice and the batch continues. P2-M5 adds
 * the minimal Video Type row (ER-1): Auto first and selected plus one chip
 * per recipe with a one-line description of the pick — store state, so
 * confirmLength's signature never changed. P2-M10 adds the Energy slider
 * below it (Stage 06: Calm to Hype, starting at the selected recipe's
 * default, optional — ignore it and Build). No reference screenshot exists
 * for this screen, so it follows the brief's spec with our established
 * dark-sheet look (Stage 06); all rules live in the pure engine modules
 * (fitting, recipes), all state in appStore (Stage 10).
 */
import { useMemo, useState } from "react";
import { Check, ChevronDown, ChevronUp } from "lucide-react";
import { config } from "@/config";
import { applyChoice, lengthOptions, type LengthOption } from "@/engine/fitting";
import { listRecipes, type Recipe } from "@/engine/recipes";
import { useAppStore } from "@/store/appStore";
import { Button } from "@/ui/components/button";
import { Slider } from "@/ui/components/slider";

/**
 * One dropdown row: enabled options pick their length; greyed ones (FR-5)
 * are still tappable — they open the suggestions (Flow B/C) — so they carry
 * data-enabled rather than aria-disabled, which would mark them inert.
 */
const OptionRow = ({
  option,
  selected,
  onPick,
}: {
  option: LengthOption;
  selected: boolean;
  onPick: (option: LengthOption) => void;
}) => (
  <button
    type="button"
    data-testid={`length-option-${option.id}`}
    data-enabled={String(option.enabled)}
    onClick={() => onPick(option)}
    className={`flex w-full items-start gap-2 px-3 py-2.5 text-left transition active:bg-white/10 ${
      option.enabled ? "text-white" : "text-white/40"
    }`}
  >
    <span className="flex-1">
      <span className="block text-sm font-medium">{option.label}</span>
      {option.note && <span className="mt-0.5 block text-xs leading-snug">{option.note}</span>}
    </span>
    {selected && <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />}
  </button>
);

const LengthSheet = () => {
  const sheet = useAppStore((s) => s.lengthSheet);
  const confirmLength = useAppStore((s) => s.confirmLength);
  const videoType = useAppStore((s) => s.videoType);
  const setVideoType = useAppStore((s) => s.setVideoType);
  const energy = useAppStore((s) => s.energy);
  const setEnergy = useAppStore((s) => s.setEnergy);

  const options = useMemo(() => (sheet ? lengthOptions(sheet.items) : []), [sheet]);
  const recipes = useMemo(() => listRecipes(), []);
  const [selectedId, setSelectedId] = useState("auto");
  const [listOpen, setListOpen] = useState(false);
  const [suggestionIndex, setSuggestionIndex] = useState(0);

  if (!sheet) return null;
  const selected = options.find((option) => option.id === selectedId) ?? options[0];
  const activeRecipe: Recipe | null = recipes.find((row) => row.id === videoType) ?? null;
  // P2-M10: untouched = the selected recipe's default. Auto cannot know
  // its pick before Build, so it shows the neutral config default (the
  // built project still takes the picked recipe's own default).
  const energyValue = energy ?? activeRecipe?.defaultEnergy ?? config.recipes.defaultEnergy;
  const chips = [
    { id: "auto", label: "Auto" },
    ...recipes.map((row) => ({ id: row.id, label: row.label })),
  ];

  const pick = (option: LengthOption) => {
    setSelectedId(option.id);
    setSuggestionIndex(0); // FR-7/FR-8: the first suggestion is the default
    setListOpen(false);
  };

  const build = () => confirmLength(applyChoice(selected, suggestionIndex));

  return (
    <>
      {/* The dimmed background stays clickable: the analysis phase behind
          the sheet keeps its Cancel button (Stage 07, Flow J). */}
      <div className="fixed inset-0 z-40 bg-black/30 pointer-events-none" />
      <div
        data-testid="length-sheet"
        className="fixed inset-x-0 bottom-0 z-50 rounded-t-2xl border-t border-white/10 bg-editor px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 text-editor-foreground shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Length</h2>
          <p className="text-xs text-white/50">How long should this edit be?</p>
        </div>

        <button
          type="button"
          data-testid="length-trigger"
          aria-expanded={listOpen}
          onClick={() => setListOpen((open) => !open)}
          className="mt-3 flex w-full items-center justify-between rounded-lg border border-white/25 px-3 py-3 text-sm font-medium transition hover:bg-white/10 active:scale-[0.99]"
        >
          {selected.label}
          {listOpen ? (
            <ChevronUp className="h-4 w-4 text-white/60" aria-hidden />
          ) : (
            <ChevronDown className="h-4 w-4 text-white/60" aria-hidden />
          )}
        </button>

        {listOpen && (
          <div className="mt-1 max-h-[45vh] overflow-y-auto rounded-lg border border-white/10 bg-white/5">
            {options.map((option) => (
              <OptionRow
                key={option.id}
                option={option}
                selected={option.id === selected.id}
                onPick={pick}
              />
            ))}
          </div>
        )}

        {/* Greyed pick: the three suggestions, first pre-selected (Flow B/C). */}
        {!selected.enabled && selected.suggestions.length > 0 && (
          <div
            data-testid="length-suggestions"
            className="mt-3 rounded-lg border border-white/10 bg-white/5 p-3"
            role="radiogroup"
            aria-label="Suggestions"
          >
            <p className="text-xs leading-snug text-white/60">{selected.note}</p>
            <div className="mt-2 space-y-1">
              {selected.suggestions.map((row, index) => (
                <button
                  key={row.id}
                  type="button"
                  role="radio"
                  aria-checked={index === suggestionIndex}
                  data-testid={`length-suggestion-${row.id}`}
                  onClick={() => setSuggestionIndex(index)}
                  className={`flex w-full items-start gap-2.5 rounded-md px-2 py-2 text-left transition active:bg-white/10 ${
                    index === suggestionIndex ? "bg-white/10" : ""
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 ${
                      index === suggestionIndex ? "border-primary" : "border-white/40"
                    }`}
                  >
                    {index === suggestionIndex && (
                      <span className="h-2 w-2 rounded-full bg-primary" />
                    )}
                  </span>
                  <span>
                    <span className="block text-sm font-medium">{row.title}</span>
                    <span className="block text-xs leading-snug text-white/50">{row.detail}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* P2-M5 (ER-1): Video Type — Auto first, then the v1 recipes as
            two-word chips, with the selected type's one-line description.
            Store state, so Build still just calls confirmLength. */}
        <div className="mt-4">
          <div className="flex items-baseline justify-between">
            <h3 className="text-sm font-semibold">Video Type</h3>
            <p className="text-xs text-white/50">Optional</p>
          </div>
          <div
            role="radiogroup"
            aria-label="Video Type"
            data-testid="video-type-row"
            className="mt-2 flex gap-2 overflow-x-auto pb-1"
          >
            {chips.map((chip) => (
              <button
                key={chip.id}
                type="button"
                role="radio"
                aria-checked={videoType === chip.id}
                data-testid={`video-type-${chip.id}`}
                onClick={() => setVideoType(chip.id)}
                className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition active:scale-[0.98] ${
                  videoType === chip.id
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-white/25 bg-white/5 text-white/70 hover:bg-white/10"
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>
          <p
            data-testid="video-type-description"
            className="mt-1.5 text-xs leading-snug text-white/50"
          >
            {activeRecipe
              ? activeRecipe.description
              : "Auto picks a type from your footage and music."}
          </p>
        </div>

        {/* P2-M10 (Stage 06): Energy — Calm to Hype, starting at the
            selected recipe's default. Optional: ignore it and Build. No
            undo pre-build (the sheet's state is not history), so a drag
            writes the store value directly. */}
        <div className="mt-4">
          <div className="flex items-baseline justify-between">
            <h3 className="text-sm font-semibold">Energy</h3>
            <p className="text-xs text-white/50">Optional</p>
          </div>
          <Slider
            data-testid="energy-slider"
            aria-label="Energy"
            className="mt-3"
            min={0}
            max={100}
            step={1}
            value={[energyValue]}
            onValueChange={(values) => setEnergy(values[0] ?? 0)}
          />
          <div className="mt-1 flex justify-between text-xs text-white/50">
            <span data-testid="energy-low">Calm</span>
            <span data-testid="energy-high">Hype</span>
          </div>
        </div>

        <Button
          data-testid="length-build"
          onClick={build}
          className="mt-4 h-12 w-full rounded-full text-base"
        >
          Build
        </Button>
      </div>
    </>
  );
};

export default LengthSheet;

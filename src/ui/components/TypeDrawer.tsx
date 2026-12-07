/**
 * Type drawer (P2-M10, Stage 06 "Editor tool row: add Type"): every recipe
 * with its one-line description and its flavors, Auto first (the length
 * sheet's rule carries over), plus the Stage 06 microcopy — "Auto picked …
 * Change it anytime" under the hint picker and "Add music for beat-synced
 * cuts" when the picked recipe wants a track and none is attached (the
 * music-required line P2-M6 deferred here).
 *
 * Picking a type — or one of its flavors — is ONE appStore action that
 * re-plans the unlocked slots: one undo step (Stage 09 step 7), on the
 * same seams shuffle and Style use (locks and keepOrder ride along, the
 * seed is not re-rolled). The sheet closes on a pick so the rebuilt edit
 * shows, exactly like the Style drawer (Flow F). Selection reads
 * Project.recipeId / flavorId — never the pre-build sheet state — so undo
 * restores the chips with the project (history carries the project only).
 */
import { Check, X } from "lucide-react";
import { getRecipe, listRecipes } from "@/engine/recipes";
import { useAppStore } from "@/store/appStore";

const TypeDrawer = ({ onClose }: { onClose: () => void }) => {
  const project = useAppStore((s) => s.activeProject);
  const setVideoType = useAppStore((s) => s.setVideoType);

  if (!project) return null;
  const recipes = listRecipes();
  const auto = project.recipeId === "auto";
  const resolved = project.resolved ? getRecipe(project.resolved.recipeId) : null;

  const pick = (id: string, flavorId?: string) => {
    setVideoType(id, flavorId);
    onClose(); // back to the preview: Flow F watches the rebuilt edit
  };

  return (
    <div data-testid="type-drawer" className="fixed inset-0 z-50 bg-black/70" onClick={onClose}>
      <div
        className="absolute inset-x-0 bottom-0 rounded-t-2xl border-t border-white/10 bg-editor px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 text-editor-foreground shadow-2xl md:inset-y-0 md:left-auto md:right-0 md:w-[26rem] md:max-w-[90vw] md:rounded-l-2xl md:rounded-tr-none md:border-t-0 md:border-l md:pb-4"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Type</h2>
          <button
            aria-label="Close type"
            onClick={onClose}
            className="rounded-full p-2 transition active:scale-95"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Stage 06 microcopy: what the hint picker did — and that the
            user can change it any time from this drawer. */}
        {auto && resolved && (
          <p data-testid="type-auto-note" className="mt-1 text-xs leading-snug text-primary">
            Auto picked {resolved.label} for this video. Change it anytime
          </p>
        )}

        {/* The music-required hint (P2-M6 deferred it to P2-M10): the
            picked recipe cuts on beats and no track is attached yet. */}
        {resolved?.musicRequired && !project.music && (
          <p data-testid="type-music-note" className="mt-1 text-xs leading-snug text-white/50">
            Add music for beat-synced cuts
          </p>
        )}

        <div className="mt-3 flex max-h-[60vh] flex-col gap-2 overflow-y-auto pb-2">
          <button
            data-testid="type-auto"
            aria-pressed={auto}
            onClick={() => pick("auto")}
            className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition active:scale-[0.99] ${
              auto ? "border-primary bg-primary/10" : "border-white/15 hover:bg-white/5"
            }`}
          >
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">Auto</span>
              <span className="block text-xs text-white/50">
                Picks a type from your footage and music
              </span>
            </span>
            {auto && <Check className="h-5 w-5 shrink-0 text-primary" />}
          </button>

          {recipes.map((recipe) => {
            const selected = project.recipeId === recipe.id;
            return (
              <div
                key={recipe.id}
                data-testid={`type-recipe-${recipe.id}`}
                className={`rounded-xl border ${
                  selected ? "border-primary bg-primary/10" : "border-white/15"
                }`}
              >
                <button
                  data-testid={`type-pick-${recipe.id}`}
                  aria-pressed={selected}
                  onClick={() => pick(recipe.id)}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left transition active:scale-[0.99]"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{recipe.label}</span>
                    <span className="block text-xs text-white/50">{recipe.description}</span>
                  </span>
                  {selected && <Check className="h-5 w-5 shrink-0 text-primary" />}
                </button>

                {/* The recipe's flavors (Stage 06 "…and their flavors"): one
                    tap = this recipe WITH this flavor, still one undo step —
                    even from Auto, where no row is checked yet. */}
                <div className="flex flex-wrap gap-1.5 px-4 pb-3">
                  {recipe.flavors.map((flavor) => {
                    const pressed = selected && project.flavorId === flavor.id;
                    return (
                      <button
                        key={flavor.id}
                        data-testid={`type-flavor-${recipe.id}-${flavor.id}`}
                        aria-pressed={pressed}
                        onClick={() => pick(recipe.id, flavor.id)}
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition active:scale-[0.97] ${
                          pressed
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-white/25 bg-white/5 text-white/70 hover:bg-white/10"
                        }`}
                      >
                        {flavor.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default TypeDrawer;

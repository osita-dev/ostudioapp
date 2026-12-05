/**
 * Text drawer (M12, FR-27 "basic animated text (titles)" / Stage 06 tool
 * row): add, edit and delete the Project's TextItems — text, animation
 * (the four preset ids FR-27 names), font, colour, position and timing.
 * Layout follows the reference's dark bottom sheet with our tokens
 * (Stage 06); every commit is one appStore action and therefore one undo
 * step (Stage 09 step 7).
 *
 * Commit rules mirror SoundDrawer: typing commits on blur (a keystroke per
 * history entry would also re-attach the preview each time), discrete picks
 * (animation, font, colour, position) commit immediately, the two timing
 * sliders track the pointer live and commit on release (one entry spent).
 * This sheet stays open while editing (flagged, like the Sound drawer):
 * it is a surface, not a one-tap action.
 */
import { useState } from "react";
import { ChevronLeft, Plus, Trash2, X } from "lucide-react";
import { config } from "@/config";
import type { TextItem } from "@/engine/types";
import { useAppStore } from "@/store/appStore";
import { usePlayerStore } from "@/store/playerStore";
import { Slider } from "@/ui/components/slider";

/** The four ids the registry resolves (Stage 14: registered entries only). */
const ANIMATIONS = [
  { id: "fade-up", label: "Fade up" },
  { id: "pop", label: "Pop" },
  { id: "slide", label: "Slide" },
  { id: "typewriter", label: "Typewriter" },
] as const;

/** 3×3 tap grid over normalised coordinates (FR-14: presets, no keyframes). */
const GRID_X = [0.25, 0.5, 0.75];
const GRID_Y = [0.25, 0.5, 0.75];

const chip = (active: boolean): string =>
  `rounded-full border px-3 py-1.5 text-sm transition active:scale-95 ${
    active ? "border-primary bg-primary/10 font-medium" : "border-white/15 text-white/70 hover:bg-white/5"
  }`;

interface EditorProps {
  item: TextItem;
  total: number;
  onBack: () => void;
}

/** One item's edit form; keyed by id by the parent so the draft resets. */
const TextEditor = ({ item, total, onBack }: EditorProps) => {
  const updateText = useAppStore((s) => s.updateText);
  const removeText = useAppStore((s) => s.removeText);
  const [draft, setDraft] = useState(item.text);
  const [dragStart, setDragStart] = useState<number | null>(null);
  const [dragDuration, setDragDuration] = useState<number | null>(null);

  const startMax = Math.max(total - 0.1, 0);
  const start = Math.min(dragStart ?? item.start, startMax);
  const duration = Math.min(
    Math.max(dragDuration ?? item.duration, 0.1),
    Math.max(total - start, 0.1),
  );

  const commitText = () => updateText(item.id, { text: draft });

  return (
    <div className="pt-3">
      <div className="flex items-center justify-between">
        <button
          data-testid="text-back"
          aria-label="Back to titles"
          onClick={onBack}
          className="-ml-2 rounded-full p-2 transition active:scale-95"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <span className="text-sm font-medium">Edit title</span>
        <button
          data-testid="text-delete"
          aria-label="Delete title"
          onClick={() => {
            removeText(item.id);
            onBack();
          }}
          className="rounded-full p-2 text-white/60 transition active:scale-95"
        >
          <Trash2 className="h-5 w-5" />
        </button>
      </div>

      <textarea
        data-testid="text-input"
        aria-label="Title text"
        rows={2}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commitText}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
        }}
        className="mt-3 w-full resize-none rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-sm outline-none focus:border-primary"
      />

      {/* FR-27's animation presets, one tap each. */}
      <div className="mt-4">
        <p className="text-sm font-medium">Animation</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {ANIMATIONS.map((animation) => (
            <button
              key={animation.id}
              data-testid={`text-anim-${animation.id}`}
              aria-pressed={item.animation.id === animation.id}
              className={chip(item.animation.id === animation.id)}
              onClick={() => updateText(item.id, { animation: { id: animation.id } })}
            >
              {animation.label}
            </button>
          ))}
        </div>
      </div>

      {/* System font stacks only — no downloads (Stage 10 offline rule). */}
      <div className="mt-4">
        <p className="text-sm font-medium">Font</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {config.text.fonts.map((font) => (
            <button
              key={font.id}
              data-testid={`text-font-${font.id}`}
              aria-pressed={item.fontId === font.id}
              className={chip(item.fontId === font.id)}
              onClick={() => updateText(item.id, { fontId: font.id })}
            >
              {font.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4">
        <p className="text-sm font-medium">Colour</p>
        <div className="mt-2 flex gap-2" data-testid="text-colors">
          {config.text.colors.map((color, index) => (
            <button
              key={color}
              data-testid={`text-color-${index}`}
              aria-label={`Colour ${index + 1}`}
              aria-pressed={item.color === color}
              onClick={() => updateText(item.id, { color })}
              className={`h-9 w-9 rounded-full border-2 transition active:scale-95 ${
                item.color === color ? "border-primary" : "border-white/20"
              }`}
              style={{ backgroundColor: color }}
            />
          ))}
        </div>
      </div>

      {/* Position: nine preset taps, normalised (FR-14: no keyframes). */}
      <div className="mt-4">
        <p className="text-sm font-medium">Position</p>
        <div className="mt-2 grid w-fit grid-cols-3 gap-1.5" data-testid="text-position">
          {GRID_Y.map((y, row) =>
            GRID_X.map((x, col) => {
              const active =
                Math.abs(item.position.x - x) < 0.01 && Math.abs(item.position.y - y) < 0.01;
              return (
                <button
                  key={`${row}-${col}`}
                  data-testid={`text-pos-${row}-${col}`}
                  aria-label={`Position row ${row + 1} column ${col + 1}`}
                  aria-pressed={active}
                  onClick={() => updateText(item.id, { position: { x, y } })}
                  className={`h-9 w-9 rounded-lg border transition active:scale-95 ${
                    active ? "border-primary bg-primary/20" : "border-white/15 hover:bg-white/5"
                  }`}
                />
              );
            }),
          )}
        </div>
      </div>

      {/* Timing: the thumb tracks the pointer, the commit writes one entry. */}
      <div className="mt-4">
        <div className="flex items-baseline justify-between text-sm">
          <span className="font-medium">Start</span>
          <span data-testid="text-start-value" className="tabular-nums text-white/60">
            {start.toFixed(1)}s
          </span>
        </div>
        <Slider
          data-testid="text-start"
          aria-label="Title start"
          className="mt-2"
          min={0}
          max={startMax}
          step={0.1}
          value={[start]}
          onValueChange={(values) => setDragStart(values[0] ?? 0)}
          onValueCommit={(values) => {
            setDragStart(null);
            updateText(item.id, { start: values[0] ?? 0 });
          }}
        />
      </div>

      <div className="mt-3">
        <div className="flex items-baseline justify-between text-sm">
          <span className="font-medium">Length</span>
          <span data-testid="text-duration-value" className="tabular-nums text-white/60">
            {duration.toFixed(1)}s
          </span>
        </div>
        <Slider
          data-testid="text-duration"
          aria-label="Title length"
          className="mt-2"
          min={0.1}
          max={Math.max(total - start, 0.1)}
          step={0.1}
          value={[duration]}
          onValueChange={(values) => setDragDuration(values[0] ?? 0.1)}
          onValueCommit={(values) => {
            setDragDuration(null);
            updateText(item.id, { duration: values[0] ?? 0.1 });
          }}
        />
      </div>
    </div>
  );
};

const TextDrawer = ({ onClose }: { onClose: () => void }) => {
  const project = useAppStore((s) => s.activeProject);
  const addText = useAppStore((s) => s.addText);
  const total = usePlayerStore((s) => s.duration);
  const [selected, setSelected] = useState<string | null>(null);

  if (!project) return null;
  const items = project.text;
  const current = items.find((item) => item.id === selected) ?? null;
  const atLimit = items.length >= config.text.maxItems;

  const add = () => {
    const id = addText();
    if (id) setSelected(id); // open the new title straight away
  };

  return (
    <div data-testid="text-drawer" className="fixed inset-0 z-50 bg-black/70" onClick={onClose}>
      <div
        data-testid="text-drawer-panel"
        className="absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-2xl border-t border-white/10 bg-editor px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 text-editor-foreground shadow-2xl md:inset-y-0 md:left-auto md:right-0 md:w-[26rem] md:max-w-[90vw] md:rounded-l-2xl md:rounded-tr-none md:border-t-0 md:border-l md:pb-4"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Text</h2>
          <button
            aria-label="Close text"
            onClick={onClose}
            className="rounded-full p-2 transition active:scale-95"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {current ? (
          <TextEditor key={current.id} item={current} total={total} onBack={() => setSelected(null)} />
        ) : (
          <div className="pt-3">
            <div className="flex flex-col gap-2">
              {items.map((item) => (
                <button
                  key={item.id}
                  data-testid="text-item"
                  onClick={() => setSelected(item.id)}
                  className="flex items-center gap-3 rounded-xl border border-white/15 px-4 py-3 text-left transition active:scale-[0.99] hover:bg-white/5"
                >
                  <span
                    aria-hidden
                    className="h-4 w-4 shrink-0 rounded-full border border-white/20"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">
                      {item.text || "(empty)"}
                    </span>
                    <span className="block text-xs text-white/50">
                      {ANIMATIONS.find((a) => a.id === item.animation.id)?.label ?? item.animation.id}
                      {" · "}
                      {item.start.toFixed(1)}s
                    </span>
                  </span>
                </button>
              ))}
              {items.length === 0 && (
                <p className="rounded-xl border border-dashed border-white/15 px-4 py-6 text-center text-xs text-white/50">
                  No titles yet — add one and it plays over your edit.
                </p>
              )}
            </div>

            <button
              data-testid="text-add"
              onClick={add}
              disabled={atLimit}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground transition active:scale-[0.99] disabled:opacity-40"
            >
              <Plus className="h-4 w-4" />
              Add title
            </button>
            <p className="mt-1.5 text-center text-xs text-white/45">
              {items.length} of {config.text.maxItems} titles
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default TextDrawer;

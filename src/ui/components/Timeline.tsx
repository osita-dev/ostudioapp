/**
 * Timeline (M9, Stage 06 screen 5): "slot thumbnails, a playhead in the
 * middle, trim handles, a lock icon on each slot, the red round plus button
 * at the left to add more media, and a music waveform row when music
 * exists". The waveform row arrived with M10: the attached track's own
 * peaks (Stage 08) drawn against timeline x, memoised so the playhead never
 * re-renders it. References: screenshots 023140 (playhead + ruler),
 * 023633/023646 (the selected clip's bracket handles), 022821 (the
 * contiguous filmstrip).
 * The playhead tracks the current moment: it travels along the ruler
 * while the preview plays, and grabbing it slides it back and forth to
 * scrub (a view position — never an undo step).
 *
 * Flow E lives here: a tap selects and opens the slot panel, a mouse drag
 * past `dragThresholdPx` (or a `longPressMs` touch lift) reorders the slot,
 * and the trim handles drag the clip's in/out points — each gesture
 * committing exactly one store action, so one undo step per gesture
 * (FR-9/FR-25/FR-26, Stage 09 step 7). Lock icons toggle per slot without
 * selecting it (Flow D).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Lock, LockOpen, Plus } from "lucide-react";
import { config } from "@/config";
import { trimAfterDrag, type TrimValues } from "@/engine/slotEdit";
import type { Section, SectionRole, Slot } from "@/engine/types";
import { useToast } from "@/hooks/use-toast";
import { useAppStore } from "@/store/appStore";
import { usePlayerStore } from "@/store/playerStore";
import type { SlotMediaInfo } from "@/ui/hooks/useMediaInfo";

/** "0:04" — the ruler's time labels (the reference shows m:ss). */
function formatMark(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
}

/**
 * P2-M10 (Stage 06 "Timeline: thin section markers over the slots"): the
 * arc planner's roles under the stage's names — Hook, Build, Peak, Breathe,
 * Body, Outro. Stored sections carry the role only (recipe labels stay on
 * the recipe), so the marker names come from this map. Phase 1 builds carry
 * no sections and show no markers.
 */
const SECTION_LABELS: Record<SectionRole, string> = {
  hook: "Hook",
  build: "Build",
  peak: "Peak",
  breathe: "Breathe",
  body: "Body",
  outro: "Outro",
};

const NO_SECTIONS: Section[] = [];

/** One reorder gesture's live state (one slot at a time). */
interface DragState {
  from: number;
  startX: number;
  startY: number;
  moved: boolean;
  rects: DOMRect[];
  /** Touch lift timer id; cleared when the gesture ends or is cancelled. */
  longPress: number | null;
}

/** One trim gesture's live state (commit on pointerup, never per move). */
interface TrimState {
  index: number;
  side: "left" | "right";
  startX: number;
  /** The slot as the gesture began — all clamps read this snapshot. */
  base: Slot;
}

interface TimelineProps {
  selected: number | null;
  onSelect(index: number | null): void;
  info: Map<string, SlotMediaInfo>;
}

const EMPTY: Slot[] = [];

const Timeline = ({ selected, onSelect, info }: TimelineProps) => {
  const { toast } = useToast();
  const project = useAppStore((s) => s.activeProject);
  const beatMap = useAppStore((s) => s.beatMap);
  const time = usePlayerStore((s) => s.time);
  const duration = usePlayerStore((s) => s.duration);
  const seek = usePlayerStore((s) => s.seek);
  const addMedia = useAppStore((s) => s.addMedia);
  const moveSlot = useAppStore((s) => s.moveSlot);
  const trimSlot = useAppStore((s) => s.trimSlot);
  const toggleSlotLock = useAppStore((s) => s.toggleSlotLock);

  const slots = project?.slots ?? EMPTY;
  const sections = project?.sections ?? NO_SECTIONS;
  const px = config.timeline.pxPerSecond;

  const scrollRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Array<HTMLDivElement | null>>([]);
  const dragRef = useRef<DragState | null>(null);
  const trimRef = useRef<TrimState | null>(null);
  const draftRef = useRef<{ index: number; values: TrimValues } | null>(null);
  const dropRef = useRef<number | null>(null);

  /**
   * A gesture that lifted (reorder or trim) still emits a `click` on
   * release. Tap-selection lives on `click` (see the slot's onClick), so
   * this flag swallows that trailing click. Cleared on every pointerdown,
   * so it can never leak into a genuine later tap.
   */
  const tapMoved = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const [dragging, setDragging] = useState<number | null>(null);
  const [dropping, setDropping] = useState<number | null>(null);
  const [draft, setDraft] = useState<{ index: number; values: TrimValues } | null>(null);
  const [scrubbing, setScrubbing] = useState(false);

  /**
   * Scrub gesture: grab the playhead and slide it left/right to move the
   * preview (Stage 06 "for play and read"). Time is taken as a delta from
   * the grab point, so it never depends on the view following along — no
   * feedback loop, no jumps. Seeking is a view position, not an edit: it
   * never spends an undo step.
   */
  const scrubRef = useRef<{ startX: number; base: number; last: number } | null>(null);

  const scrubDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.stopPropagation(); // never starts a tap-select or a reorder
    event.currentTarget.setPointerCapture(event.pointerId);
    scrubRef.current = { startX: event.clientX, base: time, last: time };
    setScrubbing(true);
  };

  const scrubMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const gesture = scrubRef.current;
    if (!gesture) return;
    const target = Math.max(
      0,
      Math.min(duration, gesture.base + (event.clientX - gesture.startX) / px),
    );
    if (Math.abs(target - gesture.last) < 1e-3) return; // skip jitter-free repeats
    gesture.last = target;
    seek(target);
  };

  const scrubUp = (event: React.PointerEvent<HTMLDivElement>) => {
    scrubRef.current = null;
    setScrubbing(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const writeDraft = (next: { index: number; values: TrimValues } | null) => {
    draftRef.current = next;
    setDraft(next);
  };

  const durationOf = (slot: Slot, index: number): number =>
    draft && draft.index === index ? draft.values.duration : slot.duration;
  const total = slots.reduce((sum, slot, index) => sum + durationOf(slot, index), 0);

  // Stage 06: the playhead sits at the current moment INSIDE the strip
  // (time × pxPerSecond), so it travels along the ruler while the preview
  // plays — the player's snapshots tick ten times a second. The view only
  // follows to keep the line on screen: the strip scrolls once the line
  // nears the right edge and returns to 0:00 when the project rebuilds.
  // While paused the effect is idle (time is frozen), so the user scrolls
  // freely — and a trim drag never fights an autoscroll either, because
  // dragging changes neither time nor px.
  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    const x = time * px;
    const keep = element.clientWidth - 32; // hold the line inside the right edge
    const max = element.scrollWidth - element.clientWidth;
    element.scrollLeft = Math.max(0, Math.min(x - keep, max));
  }, [time, px]);

  const ruler: number[] = [];
  for (let t = 0; t <= total + 1e-9; t += config.timeline.rulerStepSec) ruler.push(t);

  // ---- M10: the music waveform row -------------------------------------
  // The attached track's peaks (Stage 08, computed by the beat worker) drawn
  // against timeline x — the row shares the ruler's time axis, so the
  // playhead crosses it correctly. Memoised on (peaks, px, total, offset):
  // a ticking playhead or a reorder that keeps the length never rebuilds it.
  // Flow J (no beat map for the track) has no peaks, hence no row.
  const music = project?.music ?? null;
  const peaks =
    beatMap && music && beatMap.mediaId === music.mediaId ? (beatMap.peaks ?? null) : null;
  const musicOffset = music?.offset ?? 0;
  const rowHeight = config.sound.waveformRowHeightPx;
  const waveform = useMemo(() => {
    if (!peaks || peaks.length === 0 || total <= 0) return null;
    const pps = config.sound.peaksPerSec;
    const mid = rowHeight / 2;
    const from = Math.max(0, Math.floor(musicOffset * pps));
    const to = Math.min(peaks.length, Math.ceil((total + musicOffset) * pps));
    let path = "";
    for (let i = from; i < to; i += 1) {
      const peak = peaks[i] ?? 0;
      if (peak <= 0) continue;
      const x = (i / pps - musicOffset) * px + 0.5;
      const amp = Math.max(1, peak * (mid - 1));
      path += `M${x.toFixed(1)} ${(mid - amp).toFixed(1)}L${x.toFixed(1)} ${(mid + amp).toFixed(1)}`;
    }
    return path;
  }, [peaks, px, total, musicOffset, rowHeight]);

  // ---- reorder gesture ------------------------------------------------

  const slotDown = (event: React.PointerEvent<HTMLDivElement>, index: number) => {
    if (event.button !== 0) return;
    tapMoved.current = false; // fresh sequence: its click may select
    const rects = itemRefs.current.map((element) =>
      element ? element.getBoundingClientRect() : ({ left: 0, right: 0, width: 0 } as DOMRect),
    );
    const gesture: DragState = {
      from: index,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
      rects,
      longPress: null,
    };
    dragRef.current = gesture;
    event.currentTarget.setPointerCapture(event.pointerId);
    if (event.pointerType !== "mouse") {
      // Touch: hold to lift, otherwise the browser scrolls the strip.
      gesture.longPress = window.setTimeout(() => {
        if (dragRef.current === gesture && !gesture.moved) {
          gesture.moved = true;
          dropRef.current = index;
          setDragging(index);
          setDropping(index);
        }
      }, config.timeline.longPressMs);
    }
  };

  const slotMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const gesture = dragRef.current;
    if (!gesture) return;
    const distance = Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY);
    if (!gesture.moved) {
      // A mouse drag lifts past the threshold; touch waits for the timer.
      if (event.pointerType !== "mouse" || distance <= config.timeline.dragThresholdPx) return;
      gesture.moved = true;
      dropRef.current = gesture.from;
      setDragging(gesture.from);
      setDropping(gesture.from);
    }
    const rects = gesture.rects;
    let target = rects.length - 1;
    for (let i = 0; i < rects.length; i += 1) {
      const rect = rects[i];
      if (!rect) continue;
      if (event.clientX < rect.left) {
        target = i;
        break;
      }
      if (event.clientX <= rect.right) {
        target = i;
        break;
      }
    }
    dropRef.current = target;
    setDropping(target);
  };

  const slotUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const gesture = dragRef.current;
    dragRef.current = null;
    if (gesture?.longPress) window.clearTimeout(gesture.longPress);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (!gesture) return;
    if (gesture.moved) {
      const to = dropRef.current;
      if (to !== null && to !== gesture.from) {
        moveSlot(gesture.from, to);
        if (selected === gesture.from) onSelect(to); // the panel follows the clip
      }
      tapMoved.current = true; // the sequence still emits a click — swallow it
    }
    // A plain tap does NOT select here: it selects on the following `click`
    // (the slot's onClick below). Selecting in pointerup rendered the slot
    // panel between that event and the touch's compatibility click, which
    // then landed on panel controls — on mobile it hit Delete and deleted
    // the clip you had just tapped ("ghost click" / tap-through). Selecting
    // during `click` means the panel renders after the last event of the
    // tap, so nothing can appear under the finger in time to be hit.
    dropRef.current = null;
    setDragging(null);
    setDropping(null);
  };

  const slotCancel = () => {
    const gesture = dragRef.current;
    dragRef.current = null;
    if (gesture?.longPress) window.clearTimeout(gesture.longPress);
    tapMoved.current = false; // no click follows a cancel
    dropRef.current = null;
    setDragging(null);
    setDropping(null);
  };

  // ---- trim gesture (FR-9 fine-trim) ----------------------------------

  const trimDown = (
    event: React.PointerEvent<HTMLDivElement>,
    index: number,
    side: "left" | "right",
  ) => {
    event.stopPropagation(); // the handle never starts a reorder
    const slot = slots[index];
    if (!slot) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    trimRef.current = { index, side, startX: event.clientX, base: slot };
    writeDraft({
      index,
      values: { sourceIn: slot.sourceIn, sourceOut: slot.sourceOut, duration: slot.duration },
    });
  };

  const trimMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const gesture = trimRef.current;
    if (!gesture) return;
    const media = info.get(gesture.base.mediaId);
    if (!media) return; // the source's duration is unknown yet
    const deltaSec = (event.clientX - gesture.startX) / px;
    writeDraft({
      index: gesture.index,
      values: trimAfterDrag(gesture.base, media, gesture.side, deltaSec),
    });
  };

  const trimUp = () => {
    const gesture = trimRef.current;
    const shown = draftRef.current;
    trimRef.current = null;
    if (gesture && shown && shown.index === gesture.index) {
      const { values } = shown;
      const moved =
        Math.abs(values.sourceIn - gesture.base.sourceIn) +
          Math.abs(values.sourceOut - gesture.base.sourceOut) +
          Math.abs(values.duration - gesture.base.duration) >
        1e-6;
      if (moved) trimSlot(gesture.index, values); // one gesture, one undo step
    }
    writeDraft(null);
  };

  const trimCancel = () => {
    trimRef.current = null;
    writeDraft(null);
  };

  // ---- add media (FR-26, the red round +) -----------------------------

  const onFiles = async (files: File[]) => {
    if (files.length === 0) return;
    const result = await addMedia(files);
    if (result.added > 0) {
      toast({ title: `Added ${result.added} clip${result.added === 1 ? "" : "s"}.` });
    }
    const failure = result.failures[0];
    if (failure) {
      const count = result.failures.length;
      toast({
        title: `${count} file${count === 1 ? "" : "s"} couldn't be added.`,
        description: `${failure.name} — ${failure.reason}`,
      });
    }
  };

  return (
    <div data-testid="timeline" className="px-2">
      <input
        ref={fileRef}
        type="file"
        accept="image/*,video/*"
        multiple
        hidden
        data-testid="add-media-input"
        onChange={(event) => {
          // Copy first: clearing value="" empties the live FileList.
          const files = Array.from(event.target.files ?? []);
          event.target.value = ""; // the same file may be added again later
          void onFiles(files);
        }}
      />

      <div className="flex items-center gap-2">
        {/* Stage 06: the red round plus at the left adds more media. */}
        <button
          data-testid="timeline-add"
          aria-label="Add more media"
          onClick={() => fileRef.current?.click()}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-add text-white shadow-md transition active:scale-95"
        >
          <Plus className="h-6 w-6" />
        </button>

        <div className="relative min-w-0 flex-1">
          <div ref={scrollRef} className="overflow-x-auto overflow-y-hidden">
            <div className="relative w-max pr-6">
              {/* Stage 06: the playhead — a line at the current moment that
                  moves along the ruler while the preview plays, and slides
                  under your finger when grabbed (scrub back and forth). It
                  lives in the strip's own coordinates, so it stays glued to
                  the right position through free scrolling and rebuilds
                  alike. The wide invisible zone makes it easy to grab; the
                  glide only applies during playback, so a drag lands
                  exactly where the finger puts it. */}
              <div
                data-testid="playhead"
                className={[
                  "absolute inset-y-0 z-30 w-4 -translate-x-1/2 cursor-grab touch-none select-none active:cursor-grabbing",
                  scrubbing ? "" : "transition-[left] duration-100 ease-linear",
                ].join(" ")}
                style={{ left: time * px }}
                onPointerDown={scrubDown}
                onPointerMove={scrubMove}
                onPointerUp={scrubUp}
                onPointerCancel={scrubUp}
              >
                <span className="pointer-events-none absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 rounded bg-white shadow-[0_0_4px_rgba(0,0,0,0.6)]" />
              </div>
              {/* The filmstrip: contiguous slot thumbnails (reference 022821). */}
              <div className="flex h-14 bg-black/30">
                {slots.map((slot, index) => {
                  const media = info.get(slot.mediaId);
                  const isSelected = selected === index;
                  const isDragging = dragging === index;
                  const isDropTarget = dragging !== null && dropping === index && dragging !== index;
                  return (
                    <div
                      key={slot.id}
                      ref={(element) => {
                        itemRefs.current[index] = element;
                      }}
                      data-testid={`timeline-slot-${index}`}
                      data-duration={durationOf(slot, index)}
                      data-locked={slot.locked}
                      aria-label={[
                        `Clip ${index + 1}`,
                        media?.name ?? "clip",
                        `${durationOf(slot, index).toFixed(1)} seconds`,
                        slot.locked ? "locked" : null,
                      ]
                        .filter(Boolean)
                        .join(", ")}
                      className={[
                        "relative h-full shrink-0 select-none overflow-hidden bg-white/10",
                        isSelected ? "z-10 ring-2 ring-primary" : "",
                        isDragging ? "z-20 opacity-50" : "",
                        isDropTarget ? "ring-2 ring-add" : "",
                        dragging === null ? "cursor-pointer" : "",
                      ].join(" ")}
                      style={{ width: durationOf(slot, index) * px }}
                      draggable={false}
                      onPointerDown={(event) => slotDown(event, index)}
                      onPointerMove={slotMove}
                      onPointerUp={slotUp}
                      onPointerCancel={slotCancel}
                      onClick={() => {
                        // The tap's click — the LAST event of the sequence —
                        // opens the panel (Stage 06: a tap opens the slot
                        // panel). Running after dispatch means the panel can
                        // never be under the tap that created it (mobile
                        // tap-through guard, see slotUp).
                        if (tapMoved.current) {
                          tapMoved.current = false;
                          return; // the trailing click of a drag, not a tap
                        }
                        onSelect(index);
                      }}
                    >
                      {media?.thumb ? (
                        <img
                          src={media.thumb}
                          alt=""
                          draggable={false}
                          className="pointer-events-none h-full w-full object-cover"
                        />
                      ) : (
                        <div className="h-full w-full bg-gradient-to-br from-white/15 to-white/5" />
                      )}

                      {/* Trim handles on the selected slot (Stage 06). */}
                      {isSelected && (
                        <>
                          <div
                            data-testid="trim-handle-left"
                            aria-label="Trim start"
                            className="absolute inset-y-0 left-0 z-10 w-4 cursor-ew-resize touch-none"
                            onPointerDown={(event) => trimDown(event, index, "left")}
                            onPointerMove={trimMove}
                            onPointerUp={trimUp}
                            onPointerCancel={trimCancel}
                          >
                            <span className="absolute inset-y-2 left-0.5 w-1 rounded-r bg-white shadow" />
                          </div>
                          <div
                            data-testid="trim-handle-right"
                            aria-label="Trim end"
                            className="absolute inset-y-0 right-0 z-10 w-4 cursor-ew-resize touch-none"
                            onPointerDown={(event) => trimDown(event, index, "right")}
                            onPointerMove={trimMove}
                            onPointerUp={trimUp}
                            onPointerCancel={trimCancel}
                          >
                            <span className="absolute inset-y-2 right-0.5 w-1 rounded-l bg-white shadow" />
                          </div>
                        </>
                      )}

                      {/* Stage 06: a lock icon on each slot (Flow D). It sits
                          above the trim handles and toggles without opening
                          the panel. */}
                      <button
                        data-testid={`slot-lock-${index}`}
                        aria-label={
                          slot.locked ? `Unlock clip ${index + 1}` : `Lock clip ${index + 1}`
                        }
                        aria-pressed={slot.locked}
                        onPointerDown={(event) => event.stopPropagation()}
                        onClick={(event) => {
                          event.stopPropagation();
                          toggleSlotLock(index);
                        }}
                        className="absolute left-1 top-1 z-20 rounded bg-black/60 p-1 transition active:scale-90"
                      >
                        {slot.locked ? (
                          <Lock className="h-3 w-3 text-primary" />
                        ) : (
                          <LockOpen className="h-3 w-3 text-white/80" />
                        )}
                      </button>
                    </div>
                  );
                })}
                {slots.length === 0 && (
                  <div className="flex h-full items-center px-3 text-xs text-white/50">
                    No clips yet — tap + to add some.
                  </div>
                )}
              </div>

              {/* P2-M10 (Stage 06): thin section markers over the slots —
                  one line per planned section, labelled by role. The layer
                  is pointer-events-none, so taps, locks and trims under it
                  keep working; the playhead (z-30) still crosses above. */}
              {sections.length > 0 && (
                <div
                  data-testid="section-markers"
                  className="pointer-events-none absolute left-0 right-0 top-0 z-20 h-14"
                >
                  {sections.map((section) => (
                    <div
                      key={`${section.role}-${section.start}`}
                      data-testid={`section-marker-${section.role}`}
                      className="absolute top-0 bottom-0 w-px"
                      style={{ left: section.start * px }}
                    >
                      <span className="absolute inset-y-0 left-0 w-px bg-white/40" />
                      <span className="absolute bottom-0.5 left-1 whitespace-nowrap text-[9px] font-medium uppercase tracking-wide text-white/70">
                        {SECTION_LABELS[section.role]}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* The ruler under the strip (reference 023140). */}
              <div className="relative h-4 border-t border-white/10 bg-black/30">
                {ruler.map((t) => (
                  <span
                    key={t}
                    className={`absolute top-0.5 text-[9px] tabular-nums text-white/60 ${
                      t === 0 ? "left-1" : "-translate-x-1/2"
                    }`}
                    style={t === 0 ? undefined : { left: t * px }}
                  >
                    {formatMark(t)}
                  </span>
                ))}
              </div>

              {/* M10: the music waveform row (done-when) — the track's peaks
                  on the timeline's own time axis. The playhead is absolute
                  inset-y-0 in this content box, so it spans this row too. */}
              {waveform && (
                <div
                  data-testid="waveform-row"
                  className="relative border-t border-white/10 bg-black/30"
                  style={{ height: rowHeight }}
                >
                  <svg
                    className="absolute left-0 top-0 text-white/45"
                    width={Math.max(total * px, 1)}
                    height={rowHeight}
                    aria-hidden="true"
                  >
                    <path d={waveform} stroke="currentColor" strokeWidth={1} fill="none" />
                  </svg>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Timeline;

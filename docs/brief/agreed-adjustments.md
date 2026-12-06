# Agreed adjustments — beat-cut model, cut-defined slots, Fixed to beat / Free

Recorded 2026-12-06 from the owner–agent discussion of the automatic-cut redesign.
Everything here is **CONFIRMED** (owner-approved) unless tagged otherwise.
Companion to `phase2-milestones.md` — the placement in §8 is reflected in its renumbering.

## 1. The model: automatic first, manual second

- The user imports, the engine derives cut points from the music and builds the slots,
  and the user watches.
- Afterwards the user can change anything the engine did: effects, transitions, sound
  effects, and which part of each clip plays. Manual editing is a full feature but a
  second step, and **the engine never depends on it**.

## 2. Beat-cut model

- **Three-band onset detection:** low ≤ 150 Hz, mid 150 Hz–2 kHz, high > 2 kHz, with a
  steeper band filter (approved). A speech guard keeps speech-like audio from driving
  cuts (approved). Richer synthetic percussion fixtures for the tests (approved).
- **Tier ranking:** each detected onset gets Tier 1/2/3 by strength and band; timeline
  onset markers are tier-coloured (markers UI lands with the UI milestone).
- **Hard sections** = hook, build, peak, and the main body of fast recipes. They cut on
  onsets using **per-recipe cut ratios**: Hype 90/10, Promo 75/25, Party 60/40,
  Fashion 70/30. The ratio is the share of *chosen* cuts, gated by the section's planned
  cut count and the minimum gap — not a raw threshold.
- **A clearly strong bass hit in a drop gets its own cut when the gap allows**; a
  three-hit drop can give up to three cuts.
- **Breathe, outro, and slow recipes** (Showcase, Cinematic opening and resolve) use the
  beat grid, with bass only for impacts.
- **Bass-poor tracks:** promote the strongest Tier 2 onset.
- **No usable onsets → beat grid fallback** (never fail the build).
- **Heavy hits only on Tier 1, light hits only on Tier 2.**
- **Minimum gap scales with Energy**; cut accuracy within one frame.
- **`cutLeadFrames`** lives in config, **signed** (positive and negative allowed) with a
  small default lead, tuned by watching. It applies to engine cuts only — **no lead on
  user drags**.
- **No copyrighted songs in the repo** — synthetic percussion fixtures only; the owner
  tests their own tracks locally.

## 3. Cut-defined slots

- **Slot start = a cut point, slot end = the next cut point**, so slot length varies with
  the music.
- The cut list is chosen so the **final slot stays inside normal min/max hold** (owner
  adjustment 2, §7).
- **Length dropdown unchanged**; tail-to-target policy (first slot from 0, last slot to
  the exact target length).
- **Clip-window picker:** tapping the slot's clip opens the **full clip** with a window
  exactly the slot's length (**slot duration × playback speed**); the user slides the
  window. The engine's best windows are shown as **hints**. **Photos have no window.**
- **Clip shorter than its slot:** the window stops at the clip limits and offers another
  clip or a slight slow-down.
- **Each window change or each edge drag is one undo step.**
- **A manual effect choice survives shuffle until reset** (needs per-slot provenance the
  current `carryOver` does not have yet).

## 4. Fixed to beat / Free

- **Default: slots are fixed to the beat.** Edges sit on cut points and cannot be
  dragged. Hits and sound effects stay attached to their cut.
- **Global toggle, suggested name "Fixed to beat / Free".** In Free mode the user drags
  a slot edge: **total length is unchanged, the neighbor slot absorbs the change, the hit
  and sound effect on that edge move with it, and the edge snaps to the nearest detected
  sound unless snapping is turned off.** Not called "Lock" — Lock already means
  protecting a clip and trim from shuffle.
- **Approved DEFAULTs:**
  - Fixed constrains **edges only** — trim, reorder, effects, transitions and speed stay
    editable in Fixed mode.
  - **Neighbor absorption with the locked-neighbor rule:** next neighbor absorbs; for the
    last edge the previous neighbor absorbs; if that neighbor is locked, the other side
    absorbs; both locked → refuse with a toast.
  - **One-hop snap cap:** absorb → snap → at most one neighbor move, never an unbounded
    cascade; a snap that would collide with the next edge skips to the next acceptable
    cut; a whole drag commits as **one** undo entry (on pointer-up).
  - **Tier-weighted snapping:** prefer Tier 1 in window, Tier 2 allowed, Tier 3 never;
    snapping off = one-frame steps.
  - **No `cutLeadFrames` on user drags** (the user sees the exact result).
  - **Bursts always fixed** (frame-locked 3–8-frame cuts are never draggable).
  - **Hits are keyed to slot edges** (`slotId` + edge, time derived at use); old drafts
    migrate cleanly.
  - **Window editing limited to constant-rate slots until velocity lands** (window =
    duration × speed holds only where speed is constant).
  - Manual effect choices survive shuffle (§3).

## 5. Length fitting

- How the target is chosen is unchanged (Auto = footage-based; the dropdown options stay
  exactly as they are).
- **Changed:** interior edges are cuts; cut selection guarantees the final gap lands
  inside normal hold min/max (adjustment 2); `planCount`/selection aim from the cuts
  available in [0, target]; hold floors and ceilings move **upstream** into cut
  selection, with the builder keeping its defensive checks; the fill phase becomes
  **media assignment** (can this clip cover the slot?) instead of beat-granular
  stretching; durations are uneven by design.
- **Gap longer than a clip or photo can fill — ladder** (engine never fails a build):
  1. **Window slide** — pick the clip's longest usable stretch (window = slot duration ×
     speed; the engine's best-window ranking already exists).
  2. **Slight slow-down** (video only), capped in config.
  3. **Another clip** from the pool; the slot panel offers the alternatives while the
     engine already picked a sensible default.
  4. **Residual shortfall:** keep the slot and the total length, default-fill with the
     neighbor's media, mark `needs-clip`, surface the offer in the UI.
- Photos: see adjustment 1 (§7) — a Tier 2 cut inside the gap first, stretch only if
  that fails.

## 6. Facts from the current code (for the implementer)

- Slot builder (`engine/build.ts`): select → walk (`snapEnd` = nearest beat in the
  comfort window, section clamps, burst exception) → beat-granular fill. A cut list is a
  **contained generalization of `snapEnd`** (arbitrary monotone times instead of
  `origin + n·beatSec`), or the walk can iterate cuts as boundaries and assign media per
  slot; selection, locks, `remapPlacements`, sections and hit planning all stay.
- Onsets exist only as **low-band times** (`BeatMap.onsets`), used beyond BPM nowhere;
  there are no bands, strengths or tiers yet.
- `carryOver` (store) keeps only mix, text, name and music — effects are re-rolled by
  shuffle today; `compileSfx` already derives sound events from slot boundaries (Free
  friendly), while `hit.time` is stored **absolute** (needs edge keying).
- `windowFor` ranks clip windows engine-side today but is not surfaced as hints.

## 7. The owner's two adjustments (CONFIRMED)

1. **Photos in long gaps:** before stretching a photo to cover a long gap, first try
   inserting a **Tier 2 cut inside the gap**. Only stretch if that fails.
2. **The final slot must stay inside normal min and max hold** — choose cuts so it does.

## 8. Placement (CONFIRMED)

Cut-based engine milestone comes next, **before** velocity:

1. **P2-M7** — cut-based engine (new)
2. **P2-M8** — velocity edits (was P2-M7)
3. **P2-M9** — kinetic text, Details and end card (was P2-M8)
4. **P2-M10** — UI (was P2-M9)
5. **P2-M11** — manual editing (new)
6. **P2-M12** — auto type, tuning, five-set review, real-phone test (was P2-M10)

No code starts until the owner says start.

# Phase 2 — Edit Recipes (milestone plan)

Companion to `docs/brief/` (Phase 1 plan) and `Addendum/O Studio Edit Recipes Brief
(Addendum for OpenCode).md`. Phase 1 (M0–M12) is finished and frozen: nothing in this
plan rebuilds it, and every milestone keeps the Phase 1 suite green (229 unit / 38 e2e
baseline — grow, never shrink) with existing drafts opening through the migration ladder.

**Numbering:** Phase 2 milestones are `P2-M1…` — no clash with the finished `M0…M12`.

**Gates:** one milestone at a time; each ends with a report at its *Done when* line and
waits for the owner's go-ahead. P2-M1 (audit) starts only when the owner says so.

## Standing rules (from AGENTS.md)

- Rule-based, seeded, deterministic; engine/ pure; presets are pure functions of time;
  all tunable numbers in `src/config.ts`; check library docs before use; no placeholders;
  no scope beyond the brief.
- Sound files: `public/sfx/` + `manifest.json` (id, file, type, duration, license, source
  URL, author, date). Never a file without a manifest entry; default sounds are synthesized
  (`src/audio/synth.ts`), real samples override by id. Same-origin `/sfx/**` is the only
  allowed fetch.
- Tags: CONFIRMED / DEFAULT / LATER.

## Agreed at STEP 1 (owner-approved)

- **P1** Sections: `role` stays the 6-value planning semantic (`hook build peak breathe
  body outro`); each recipe section gains a `label` for display and markers.
- **P2** Recipes live in `engine/` as pure data; `presets/` only gains hit-envelope presets.
- **P3** Length-sheet Energy defaults to 50 under Auto, snapping to the recipe's default
  when a specific type is picked.
- **P4** Auto resolves at build time: `recipeId` stays `'auto'` (the user's setting) plus
  a stored resolved id + reason; shuffle/undo never re-pick silently. Auto re-resolves on
  every **full rebuild** (build, music resnap, type/length change) — visible in the editor —
  never mid-session (DEFAULT, from the P2-M1 audit: the first build usually has no music yet).
- **P5** One `project.sfx[]`: transition sounds (slot-derived) and hit sounds are compiled
  into a single timeline at build — one mixer path for preview and export.
- **P6** Section shares get per-section minimum-second floors and re-normalization;
  Hype's "repeat Build and Peak twice" means the pair runs twice in total after the first
  pass, shares scaled proportionally (CONFIRMED — owner approved the STEP 1 wording).
- **P7** "Clips have speech" Auto hint → LATER (a voice-band heuristic does exist in
  `analysis/speech.ts` and drives ducking, but we keep it out of the Auto picker for v1 —
  a choice, not a limitation); Auto v1 uses photo ratio, clip count/length stats, BPM and
  music energy.
- **P8** The no-network rule keeps exactly one exception: same-origin `public/sfx/**`.

## Traceability to the brief's Stage 11

| Brief | Phase 2 | Note |
|---|---|---|
| M13 Audit | **P2-M1** | unchanged |
| M14 Hit system | **P2-M2** | + Stage 08 data model & migration |
| M15 Sound layer | **P2-M3** | + manifest rule, synth sound set |
| M16 Arc planner | **P2-M4** | + hit *placement* lands here |
| M17 Hype & Party | **P2-M5** | + recipe catalog data, minimal Type chips, look/grade renderer |
| M18 Remaining recipes | **P2-M6** | unchanged |
| *(new)* | **P2-M7** | cut-based engine — owner-approved 2026-12-06 |
| M19 Velocity edits | **P2-M8** | was P2-M7 (renumbered 2026-12-06) |
| M20 Kinetic text | **P2-M9** | was P2-M8; + Details sheet UI |
| M21 UI | **P2-M10** | was P2-M9; Details sheet already done in P2-M9 |
| *(new)* | **P2-M11** | manual editing — owner-approved 2026-12-06 |
| M22 Auto, tuning, device | **P2-M12** | was P2-M10; device run with owner (Stage 15 pattern) |

**Renumbered 2026-12-06** (two new milestones inserted, nothing dropped or merged):
old P2-M7 → **P2-M8** (velocity), old P2-M8 → **P2-M9** (kinetic text),
old P2-M9 → **P2-M10** (UI), old P2-M10 → **P2-M12** (auto type/tuning/device);
P2-M1–P2-M6 unchanged. Agreed content lives in `agreed-adjustments.md`.

---

## P2-M1 — Audit (no product code)

Read the current code against the addendum and report the gaps: what exists (styles→flavors,
presets, slot pacing, beats/drop detection, sfx synthesis, text, shuffle, migration), what
is missing (recipes, arc/sections, hits, hit placement, sfx timeline, details/end card,
Energy, Type controls, markers), the file-by-file change proposal, the open ambiguities
(incl. the P6 wording), and the plan's own risks (`config.holds.video.min = 1 s` floor vs
3–8-frame burst cuts, tool-row `grid-cols-8`, speed ramps vs flat presets, preview effect cap).

**Done when:** the owner approves the audit and confirms any plan adjustments it suggests.
*(Done — audit delivered 2026-12-06; corrections folded into the plan below and into
P2-M4/P2-M5 with the owner's go.)*

## P2-M2 — Data model + Hit system

- Stage 08 schema: `recipeId`, `flavorId`, `energy`, `sections[]`, `hits[]`, `sfx[]`,
  `details` on Project; `sectionRole`, `beatRole` on Slot — Zod mirror, `version` bump,
  migration ladder (old drafts → Auto + defaults, one undo of history untouched).
- Hit registry as pure presets with attack/decay envelopes: flash, snap zoom, zoom punch,
  shake, glitch, whip, freeze (text-pop comes with P2-M9) — `presets/hits.ts`, params in
  `config.hits`.
- Renderer draws hits from the Project through the same preview/export function; freeze
  holds a source frame as a pure function of time.

**Done when:** every hit renders pixel-identically in preview and export with tests over
time; old drafts open; the Phase 1 suite stays green.
*(Done 2026-12-06: lint 0 · tsc 0 · unit 238/238 (229 + 9 hit tests) · build 0 · e2e 38/38;
a hit-visual e2e follows in P2-M4, when the planner actually places hits.)*

## P2-M3 — Sound layer

- `public/sfx/manifest.json` scaffold + guard tests (entries complete, files↔manifest both
  directions); the P8 fetch allowlist in `tests/no-network.test.ts`.
- New synthesized sounds: **shutter, click, pop, swell, sting** plus seeded **variants**
  of all nine ids for "never the same twice" (modern, bright, short — no retro character);
  deterministic, unit-tested (duration/peak/byte-identical).
- One `project.sfx[]` compiled at build from hits + transition sounds (P5), placed through
  the existing preview graph and offline export mix with the existing loudness/ducking rules.

**Done when:** a hand-placed test project plays and exports with every hit carrying its
sound, preview and export sounding the same; no file ships without a manifest entry.

*(Done 2026-12-06: lint 0 · tsc 0 · unit 248/248 (238 + 10 new) · build 0 · e2e 38/38;
`dist/sfx/manifest.json` ships. Unit-proven: compileSfx places sounds for all six hit
types (type default or per-hit id, intensity 0 = silent) and preview/export share one
compile + variant + gain path — the in-app listen/export test of a hit-carrying project
follows in P2-M4, when the planner actually places hits. Manifest guards hold vacuously
until the first owner-approved sample (no real files yet).)*

## P2-M4 — Arc planner and cut patterns

- `engine/arc.ts`: sections from recipe shares + length + Energy, minimum floors and
  re-normalization (P6), repeat rules for long videos.
- `engine/cutPatterns.ts`: steady, accelerating, burst (3–8 frames, flash+shutter ready),
  hold-then-hit, drop-cut — all snapped to the beat grid, fallback BPM without music.
  Burst is the one deliberate off-grid exception: a config-gated exception to the
  `config.holds.video.min` floor (builder clamp, trim UI and length fitting stay aware of it).
- **Whip ships as a transition preset** (cross-slot, keeps its slot-derived sfx); glitch
  stays both a slot effect and a hit (audit correction).
- Hook rule (best window, first hit ≤2s), drop alignment (Peak on the drop, build before,
  release after; energy-rise fallback), contrast caps, minimum no-hit share, no-repeat rule.
- Slot builder consumes the plan; hit planner places `hits[]` by density/role, attaches
  sound accents; section data feeds timeline markers.

**Done when:** same inputs + seed give an identical plan (determinism test); a plan test
shows build → drop → release on a track with a known drop; hook/peak/no-repeat/contrast
assertions pass.

*(`tests/plan.test.ts` 27 tests + suite: lint 0 · tsc 0 · unit 276/276 · build 0 ·
e2e 38/38, 2026-12-06. All done-when lines met. **DEFAULTS flagged for the owner:**
Option A wiring — `BuildInputs.recipe` is optional and the app still builds
Phase-1-style without one, so the recipe-driven hit visual e2e **defers to P2-M5**
(resolveRecipe lands there); `fitting.ts` untouched (burst awareness lives in the
builder `placeItem` + `slotEdit.holdsFor`, so lowering its footage warning would
mask it); `minNoHitShare` = 0.2; share midpoints feed the snap, drop-pinned Peak
boundary skips snapping; infeasible floors (Σfloors > length) shrink proportionally
instead of zeroing a section; a section-tail stub may fall below the comfort floor
(and, in bursts, below 3 frames — geometry, not a planned cut); `fitMode: "best"`
stops after one pass over items, which the burst hook can exhaust in ~2.4 s with 12
items (tests use `"reuse"` — recipes may want a reuse-flavoured default in P2-M5+);
`sfxId: ""` is the explicit-silence sentinel; whip is Energetic-only + whoosh.
No git run by the agent; all work uncommitted.)*

## P2-M5 — Recipe catalog, Hype and Party first

- All eight recipes as pure data in `engine/recipes.ts` (sections, hits, look, sound, text
  flags, flavors, fallback BPM, defaults); Energetic/Cinematic map in as flavors
  (`baseStyleId`); recipe resolution for `'auto'` (stored at build, P4).
- **Look/grade renderer** (audit gap: both styles' `look` lists are empty and unrendered):
  a color-grade layer — saturate/contrast/warmth/desaturation driven by `config.looks`,
  applied through the one shared preview/export render function.
- Minimal **Video Type chips on the length sheet** (Auto + two-word labels) so the two
  extremes are watchable before the full UI.
- Shuffle re-seeds strictly inside the recipe (locks unchanged); one undo per change.

**Done when:** the same footage and music produce clearly different Hype vs Party videos
the owner confirms by watching; recipe-range differentiation tests pass.

*(`tests/recipes.test.ts` 25 tests + suite: lint 0 · tsc 0 · unit 301/301 (26 files) ·
build 0 · e2e 39/39, 2026-12-06. All done-when lines met — Hype vs Party differ on the
same inputs in arc shape (peak at ~30% vs ~74% of the timeline), cut rate (burst/1-beat
vs 2-beat, mean slot length and slot count), hit density, order policy (random vs
capture), Energy (80 vs 60) and grade (punchy vs warm), asserted in the unit suite; the
owner still confirms by watching. **DEFAULTS flagged for the owner:**
Auto's fallback is Party (`reason: "default"`, the addendum's microcopy example) and of
ER-2's "Cinematic or Showcase" pair it picks Cinematic — Showcase is chip-only; picker
thresholds live in `config.recipes.picker` (photoShare 0.8, oneClipSec 30, fastBpm 120,
calmBpm 90, shortClipSec 3, shortShare 0.5); every recipe's numbers are DEFAULT
(shares' midpoints sum to 1.0; Event Highlight's body share 0.72–0.78 to keep the sum);
Hype randomizes order (`keepOrderDefault: false`), Party/Event/Showcase/Slideshow keep
capture order; the project's style comes from the first flavor's `baseStyleId` only when
no style is explicit — an explicit `styleId`/`style` (draft restore, Style drawer) wins,
so `flavorId` may then disagree with `project.style`; the **look** is the resolved
recipe's first look, falling back to the style's, and **a flavor does not alter the
grade yet**; recipe grades/`resolved.reason` strings store but no picker microcopy or
music-required warning UI ships in M5 (data only, LATER); per-recipe transition sfx
(Fashion's shutter-on-cuts) stay LATER — the transition→sound map is still style-level;
the chips are length-sheet-only for now (the editor tool row's Type UI arrives with the
full UI milestone); `videoType` is store state, resets to Auto per batch and survives
the build-cancel loop, so `confirmLength`'s signature never changed. e2e churn: photo-only
batches now resolve Auto → Slideshow (Warm flavor → Cinematic style, sectioned photos,
last slot 2.4 s), so editor/drafts slot-label expectations and shuffle Flow F (pick
Energetic, undo back to Cinematic) were updated; no git run by the agent; all work
uncommitted.)*

## P2-M6 — Remaining v1 recipes

Promo, Event Highlight, Party-flavors complete, Fashion, Showcase, Cinematic, Slideshow —
each recipe's section shares, cut patterns, hit densities, looks, sound mappings and labels.

**Done when:** each recipe passes its section/density checks and the owner approves each
one by watching.

*(`tests/recipes.test.ts` 11 new M18 checks + suite: lint 0 · tsc 0 · unit 312/312
(26 files) · build 0 · e2e 39/39, 2026-12-06. All done-when lines met — every recipe now
has a section/density check against its own Stage 05 line (exact share midpoints that
tile to 1.0, density inside the brief's range, forbidden hits, labels, looks, order
flags) plus a built-timeline sound test; the owner approves each one by watching through
the length sheet's Video Type chips. **DEFAULTS flagged for the owner:**
share midpoints were tightened to the brief's exact percentages where they had drifted
(Hype 5/25/50/10/10, Party 55/15, Fashion 70/20, Showcase 60/15 — ranges remain as
tuning slack since the planner takes midpoints); Promo's cut sound is `click` out of the
brief's "soft whoosh, click and pop"; Hype's **build** gets a riser on every transition
through the accelerating cuts (of "a riser through the build" — density tunable);
Fashion overrides only cuts, so its dissolves keep the style's riser; Slideshow has no
brief sound line, so a gentle override (whoosh/swell) was chosen over the style's
impact/riser; Event Highlight overrides nothing — its brief line is ducking, and
`crowdLevel` 0.5 stores that intent until the ambience/duck UI lands (LATER); Party's
Sweet flavor now maps to the cinematic base style so flavors read differently (Classic
stays energetic); Hype/Showcase/Cinematic flavor pairs still share one base style by
identity (M5 flag); the recipe sound maps live in `engine/recipes.ts` with everything
else recipe-shaped, pending Stage 16 config tuning; LATER: flavor-level Energy, crowd
ambience, music-required microcopy (P2-M10/P2-M12). No e2e churn this milestone; no git run by
the agent; all work uncommitted.)*

## P2-M7 — Cut-based engine (beat-cut model)

The engine derives cut points from the music and builds the slots from them
(`agreed-adjustments.md` §2–§5):

- Three-band onset detection in `analysis/beats.ts` (low ≤150 Hz, mid 150 Hz–2 kHz,
  high >2 kHz) with a steeper band filter, speech guard, per-onset strength, and
  Tier 1/2/3 ranking; tier data exposed on `BeatMap` for the future markers.
- Cut-list selection: hard sections (hook, build, peak, main body of fast recipes) cut on
  onsets at the per-recipe ratios (Hype 90/10, Promo 75/25, Party 60/40, Fashion 70/30 as
  share of chosen cuts, gated by planned cut count and energy-scaled min gap); breathe /
  outro / slow recipes use the grid with bass only for impacts; bass-poor tracks promote
  the strongest Tier 2; no usable onsets → beat grid fallback; a strong drop bass hit
  gets its own cut when the gap allows (three-hit drop → up to three cuts); accuracy
  within one frame; signed `cutLeadFrames` in config with a small default lead.
- Slots from cuts: slot start = a cut, slot end = the next cut; hold floors/ceilings and
  the final-slot-within-min/max rule enforced by cut choice (adjustment 2); length
  fitting adapted (planCount from available cuts, fill becomes media assignment, length
  dropdown and tail-to-target unchanged); long-gap ladder incl. Tier-2 cut inside a gap
  before stretching a photo (adjustment 1).
- Richer **synthetic percussion fixtures** (no copyrighted songs in the repo; the owner
  tests their own tracks locally); heavy hits only Tier 1, light hits only Tier 2.

**Done when:** one fixture track with a known three-hit drop produces a cut list whose
ratio, gap, bass-hit and fallback rules all pass unit tests (deterministic, same seed →
same cuts), and the owner hears the cuts land on the bass by watching it.

*(`tests/cutList.test.ts` new (the rule + headline tests), tier tests in
`tests/beats.test.ts`, cut-mode tests in `tests/build.test.ts`, hit-tier tests in
`tests/plan.test.ts` + suite: lint 0 · tsc 0 · unit 339/339 (27 files) · build 0 ·
e2e 39/39, 2026-12-06. All done-when lines met — the three-hit fixture (`[6, 7.6, 9]` s
under hats) reads all three hits as Tier-1 bass events, the cut list lands a cut within
one frame before each of them, and the ratio / min-gap / bass-hit / grid-fallback rules
hold unit-tested and reproducible (same inputs → identical cuts; another seed moves
clips, never a cut); the owner confirms the rest by watching the cuts land on the bass.
**DEFAULTS flagged for the owner:** `beats.bandWinRatio` 0.9 — a merged event keeps the
bass label when its flux is ≥ 90% of the strongest band's, otherwise the per-curve
normalisation races and kicks get labelled mid/Tier 2; `cutLeadFrames` 1 frame of lead
on onset-derived cuts only (never grid beats, burst slices or user cuts); ratio maths
`planned = ceil(len / (avgBeats × beatSec)) − 1`, `gapCap = floor(len / gap) − 1`,
`n = min(planned, gapCap)` with the Tier-1 quota `round(n × ratio)`; `cutRatio` exists
only on Hype/Promo/Party/Fashion (90/10, 75/25, 60/40, 70/30) — the other four recipes
are grid-driven by design; the cut-mode gate is recipe + arc + tiered events, so a
cached pre-P2-M7 BeatMap keeps the legacy walk until the track is re-attached; the
long-gap ladder runs Tier-2 onset with lead → grid beat nearest the gap midpoint →
exact window start; burst keeps its 3–8 frame slices through min-gap, hold-floor and
final-slot repair (the one gated exception); the ratio remainder fills from the
section's own cut pattern; `impactMinStrength` 0.3, impacts snap within half a beat or
add gap-gated, and both are marked source `onset` / Tier 1 in the tier map; a lock
inside cut mode freezes clip, trim and duration = its cut gap; a photo split across an
onset keeps the same photo in both parts; a short media pool absorbs the tail to the
target (no padding); hit-tier tests exempt the forced hook hit (its rule ignores tiers
by design). No git run by the agent; all work uncommitted.)*

## P2-M8 — Velocity edits

Time-varying speed presets (slow ≈0.4× before the drop, ramp, snap to ~2×/normal on the
drop) preserving slot duration; wired into the arc's build/peak and recipe allowances;
export keeps frame blending.

**Done when:** a Hype edit shows a clean ramp around the drop in preview and export, with a
parity test and the beat grid unbroken.

*(New `tests/velocity.test.ts` (11 tests), ramp refit/trim sync in `tests/slotEdit.test.ts`,
`config.velocity` + playback clamps in `tests/config.test.ts` + suite: lint 0 · tsc 0 ·
unit 353/353 (28 files) · build 0 · e2e 39/39, 2026-12-06. All done-when lines met: a Hype
build with a detected drop plays the build section at 0.4×, the slot whose end sits on the
drop ramps 0.4→1 across its own duration, and the slot starting on the drop snaps to 2× —
preview plays it cleanly because video elements now follow the slot's instantaneous rate
(`speedRateAt`, clamped) instead of re-seeking every 120 ms, and export renders it with
frame blending while slower than 1× (held sample crossfaded toward the next by where the
target sits between them); the parity test pins the ONE integral both paths read —
`sourceTimeAt → integrateRate` — against the ramp's closed form at preview's times and
export's frame walk, monotonic, with freeze composing on top; the beat grid is unbroken
because the pass runs after placement: with `velocity.enabled` flipped off the same inputs
give byte-identical starts, durations and trims (legacy AND cut mode) while only the
speeds differ, and durations still tile the 30 s target exactly.
**DEFAULTS flagged for the owner:** `config.velocity` = `slowRate 0.4`, `snapRate 2`,
`snap "fast"` (the brief says "fast (about 2x) **or** normal" — we snap fast so the drop
reads as a snap), `rampTo 1` (the ramp reaches normal by the drop, so the snap stays a
discontinuity), `enabled true` (the kill switch the grid test proves against); the
allowance is `Recipe.velocity` on **Hype only** — the only brief that names velocity
edits — and velocity needs a detected drop (no drop → flat speeds, any recipe); geometry:
"slow before the drop" = the build section running into it (hook and peak keep their
seeded style picks), the ramp = the single slot ending on the drop, the snap = the slot
starting on it; photos (no source timeline) and locked slots (FR-16) are never touched;
each overridden slot's window is re-sized to `duration × refRate` capped at the chosen
window — a window too short for 2× holds the last frame, the same clamp Phase 1's fast
picks already use; preview clamps element rate to `playback.minRate 1/16 … maxRate 16`,
and its active-clip audio follows the instantaneous rate while the export mix plays the
slot's AVERAGE rate (ends aligned; the mid-slot difference is bounded by the ramp's
spread); export blending gates on `speedRateAt < 1` with no freeze covering the time, so
1×/fast exports keep their exact Phase 1 pixels; any flat speed pick from the drawer or
panel still replaces a velocity curve as a user override (one undo step), and the slot
panel shows/`offers` "Ramp" with `sweepSec` re-timed by the refit and by `applyTrim`
(the invariant `sweepSec = duration` is what makes `refRate(ramp)` = mean exact);
`integrateRate` falls back to 3-point Simpson for any future non-linear curve, shared by
preview and export either way. LATER: Cinematic's "speed ramps on the strongest moments"
(07-system-behavior line 37) as a second recipe allowance; dedicated curve support in
window editing (agreed-adjustments §4 keeps window editing on constant-rate slots;
trims already re-sync the sweep, full curve-window work waits); a Speed-drawer ramp chip.
No git run by the agent; all work uncommitted.)*

## P2-M9 — Kinetic text, Details and end card

- Details sheet: title, subtitle/call-to-action, optional logo (imported as media), stored
  in `project.details`; empty Details places no text.
- Text planner: words popped on beats (seeded timing, existing text presets), energy scales
  intensity; end card holds title/CTA/logo.

**Done when:** words pop on beats from the user's Details, the end card renders in preview
and export, and nothing is invented when Details are empty.

*(New `tests/textPlan.test.ts` (17 tests), `tests/textLayer.test.ts` (7 tests) and
`tests/e2e/m9.spec.ts` (3 flows), `config.test.ts` kinetic/end-card numbers + suite:
lint 0 · tsc 0 · unit 377/377 (30 files) · build 0 · e2e 42/42, 2026-12-07. All done-when
lines met: the Details sheet's Title/Subtitle/CTA split into words that pop on real beats
of the build's grid (unit-pinned: every start is a grid beat, stride and animation come
from the energy tier, one seeded pick sets the offset, identical inputs give byte-identical
plans), the end card holds the trimmed title and CTA over the recipe's Outro with the logo
drawn contained/centred by the SAME `drawTextLayer` the preview and the export both call —
`logoActive` gates it on logo + recipe `endCard` + the shared `endCardWindow`, the export
awaits `loadLogo` before its frame walk so the card never misses the logo, and the m9 e2e
walks an export to a real MP4 with details + logo set — and empty Details ({} or
whitespace) plan to `[]` everywhere: no words, no card rows, the drawing context sees only
`clearRect`, while a logo-only card draws the logo and invents no words; a Details commit
re-plans through `planText` WITHOUT rebuilding (the e2e shows a single undo step restoring
both the empty Details and the empty Text drawer).
**DEFAULTS flagged for the owner:** the sheet exposes **three** text fields — Title,
Subtitle and Call to action (the addendum's "title, subtitle or call to action" read as
its own two type fields, both kept live); the **subtitle is kinetic-only** (the addendum
names the card as "title, call to action and logo", so the subtitle never appears on the
card); kinetic words come from title + subtitle + CTA in that order, capped at
`maxWords 6`, starting no earlier than `minStartSec 0.6`, all at the single row
`position {x .5, y .72}`; energy tiers `0/40/75` → `typewriter` (4-beat stride, 3-beat
show) / `slide` (2/2) / `pop` (1/1); card rows title `y .46` (pop) and CTA `y .6` (slide)
with the defaults' font/colour, logo centred at `y .3`, `heightRatio .14`,
`maxWidthRatio .6`; card window = Outro capped at `maxSec 4` seconds from the end, or the
last `fallbackSec 2.5` seconds with no sections; the planner **re-derives on every
rebuild** (shuffle/style/music re-snap), so edits made to a planned item in the Text drawer
are replaced on the next rebuild — the user's own (un-tagged) titles are preserved verbatim;
each committed field is one undo step (Text-drawer blur rule); the logo shows only on the
end card, is image-only (PNG/JPG/WebP), is never batch footage, and shows no thumbnail in
the sheet (a "Logo added" row); a logo that fails to decode is remembered for the session;
**Details is the 9th tool-row button** (`grid-cols-9`) — P2-M10 adapts the row again for
Type + Energy; no-recipe (Phase 1) projects never plan and never draw a card; preview may
miss the logo for its first frames until the lazy decode lands (the export awaits it, so the
export never does).
LATER: subtitle on the end card; word-level positions/timing beyond the single row and the
tier stride; a logo outside the card (watermark is explicitly out); word count adapted to
title length beyond the `maxWords 6` cap; re-planning only the changed field; logo
thumbnail preview and media cleanup when a logo is removed. No git run by the agent; all
work uncommitted.)*

## P2-M10 — UI

Stage 06 complete: Type drawer in the tool row (recipes + flavors + description, rebuilds
unlocked slots as one undo step), Energy slider (Calm→Hype) both surfaces, timeline
section markers, Sound drawer's effects switch + volume, Shuffle-inside-recipe note, the
Stage 06 microcopy — tool-row layout adapted for the two new buttons.

**Done when:** every Stage 06 control works in e2e at the three sizes, each action is one
undo step, and the Phase 1 suite stays green.

*(New `tests/e2e/m10.spec.ts` (three size sweeps), four `sfxMasterGain` cases in
`tests/mix.test.ts` and the sound-defaults extension in `tests/config.test.ts`, suite:
lint 0 · tsc 0 · unit 381/381 (30 files) · build 0 · e2e 45/45, 2026-12-07. All
done-when lines met: **every Stage 06 control works in e2e at the three sizes** — each
sweep runs the whole surface at phone 390 / tablet 834 / desktop 1280: the eleven-button
tool row (two rows under lg, one row above), the sheet's Energy slider with its
Calm/Hype ends and a dragged value that rides into the build, the Type drawer (Auto note
"Auto picked Slideshow for this video. Change it anytime", all eight recipes with
descriptions and flavor chips, type pick → Breathe joins the markers = 5 sections,
flavor pick → Peak = 4, music note on the music-required recipe), the Energy drawer
(drag changes the value, the sheet stays open, one undo restores it), the Sound drawer's
effects switch and volume, the section markers (Hook/Body/Outro at 3), the Shuffle note
and the music microcopy — and **each action is one undo step** (every change asserts
close → single `undo` → reopen shows the previous state; the disabled effects-volume
click adds no step, proven by one undo landing back on "on") — while **the Phase 1
suite stays green** (42-e2e baseline + 3 new, 377-unit baseline + 4, lint/tsc/build 0).
The new e2e also caught a real regression: the Energy row made the length sheet tall
enough to cover the analysis phase's centered Cancel button (the hit-test at its centre
returned the sheet header, so a real tap would have missed too) — with the sheet open
the progress block now centers above it (`PickerScreen` `pb-[50vh]`, probe-verified).
**DEFAULTS flagged for the owner:** the tool row puts **Type and Energy first** (icons
`ListVideo`/`Zap`) and lays out **two rows of 6/5 under lg (1024 px), one row of eleven
above it**; on the sheet an untouched Energy shows the selected recipe's default and
**Auto shows the neutral `config.recipes.defaultEnergy` 50** before Build (the picker's
own recipe still applies at Build); post-build Type/Flavor/Energy picks rebuild the
unlocked slots on the shuffle/Style seams with the **seed kept** and `keepOrder`/locks
riding, a **flavor pick wins the style** (it sets its `baseStyleId`) while a type-only
pick keeps the current style, and picking what is set spends no step; the **Type drawer
closes on a pick** (Flow F) while the **Energy drawer stays open** (A/B rule); markers
are a **1 px `bg-white/40` line + `text-[9px]` uppercase stage-name label at the
bottom-left** of a pointer-events-none z-20 layer, named from the **role**
(Hook/Build/Peak/Breathe/Body/Outro — recipe section labels are not shown) and only
when sections exist; sound effects default **on at 100 %** (`sfxEnabled true`,
`sfxVolume 1`; the volume slider is disabled while off and stores 0..1 while showing a
percent, like balance); microcopy wording — "Auto picked {label} for this video. Change
it anytime", "Add music for beat-synced cuts" (both the Type drawer's music-required
hint and the Music drawer's empty state), "Shuffle keeps the {label} style", "Re-plans
the unlocked clips — locked ones keep their edit.", "Whooshes, pops and hits on the
cuts."; the Type drawer's list scrolls at `max-h-[60vh]` and its flavor chips stay
tappable under Auto (one tap = type + flavor in one action); the Energy drawer shows the
raw 0..100 number with no unit.
LATER: section-marker labels on hover and click-to-seek; role-level testids repeat for
the ≥45 s Build/Peak section repeats (assertions stick to single-instance roles);
preset Energy chips (Calm/Normal/Hype); a value readout on the sheet's slider; opening
the length options list during analysis can still let the sheet reach the progress
block (pre-existing M5 edge — the fix here covers the default closed sheet). No git run
by the agent; all work uncommitted.)*

## P2-M11 — Manual editing (Fixed to beat / Free, clip-window picker)

The second step of the model — everything the engine did becomes editable
(`agreed-adjustments.md` §3–§5), without the engine ever depending on it:

- Global **Fixed to beat / Free** toggle (default Fixed; not called Lock). Fixed = edges
  on cut points, not draggable; hits and sfx stay attached to their cut; trim, reorder,
  effects, transitions and speed stay editable.
- Free: drag an edge — total length unchanged, neighbor absorbs (locked-neighbor rule,
  refuse when both locked), hit and sfx move with the edge, one-hop snap cap with
  tier-weighted snapping to the nearest detected sound (off = one-frame steps), no
  `cutLeadFrames`, bursts always fixed; one undo step per drag.
- **Clip-window picker:** tap the slot's clip → full clip with a window of exactly
  slot duration × speed (constant-rate slots only), slide it, engine best windows shown
  as hints; photos have no window; clip shorter than the slot offers another clip or a
  slight slow-down; one undo step per window change.
- Hits keyed to slot edges with old drafts migrating; a manual effect choice survives
  shuffle until reset.

**Done when:** the owner edits an engine-built video — drags an edge in Free mode with
absorption and snap, slides a clip window to change what plays, each as one undo step —
old drafts from before the milestone still open, and the Phase 1 suite stays green.

## P2-M12 — Auto type, tuning and device test

- Auto picker (P7 hints) with shown reason + "Auto picked X — change it anytime".
- Human review: five footage sets (party, promo, sports/church, fashion, travel) rendered
  under every recipe; owner rates energy, fit and sound; findings feed `config`.
- Real mid-range Android performance pass (effect cap, preview quality fallback, export).

**Done when:** the Stage 12 checklist passes (automated: determinism, differentiation,
hook≤2s, drop≤50 ms, sfx on every required hit, preview/export parity) and the owner
completes the five-set rating and the phone run.

---

*Not in this plan (LATER): speech-based hints/captions, subject cutouts, 3D tracking,
face-aware framing, AI highlights, long-video splitting, transcript-driven recipes.*

# Changelog

All notable changes to O Studio, newest first. Format follows Keep a Changelog loosely.

## [0.22.0] — 2026-12-07 — P2-M10 Stage 06 complete: Type, Energy, section markers, effects

### Added

- **Type drawer** (`ui/components/TypeDrawer.tsx`, tool-row button 1 of 11, icon
  `ListVideo`): Auto first, then all eight recipes with their one-line descriptions and
  their flavor chips — one tap picks a recipe (or recipe + flavor) and re-plans the
  unlocked slots through `setVideoType` on the seams shuffle and Style already use (locks
  and `keepOrder` ride along, `carryOver` keeps what survives, the seed is NOT re-rolled,
  and picking what is already set spends no step — the M8 rule). The sheet closes on a
  pick (Flow F) and reads `project.recipeId`/`flavorId`, so undo restores the chips with
  the project. Stage 06 microcopy rides along: "Auto picked {label} for this video.
  Change it anytime" under the hint picker, and "Add music for beat-synced cuts" when the
  picked recipe is music-required and no track is attached (the line P2-M6 deferred here).
- **Energy on both surfaces**: new store state `energy: number | null` (null = follow the
  selected recipe's default; a fresh batch resets it) feeds `buildProject` at Build, the
  length sheet's slider (Calm → Hype, under Video Type) and the new **Energy drawer**
  (`EnergyDrawer.tsx`, button 2, icon `Zap`). In the editor one commit rebuilds the
  unlocked slots through `setEnergy` — one undo step — and the sheet stays open
  afterwards (the Sound drawer's A/B rule); it reads `Project.energy`, so undo restores
  the slider with the project. A flavor pick carries the flavor's `baseStyleId`; a
  type-only pick keeps the current style.
- **Tool row of eleven** (`EditorScreen`): Type and Energy lead the existing nine;
  `grid-cols-6 lg:grid-cols-11` lays out two rows under lg and one row above it (flagged
  layout call).
- **Timeline section markers** (`Timeline.tsx`): a `pointer-events-none` z-20 layer draws
  a 1 px line plus a 9 px uppercase label per planned section — Hook, Build, Peak,
  Breathe, Body, Outro, mapped from the role (stored sections carry no labels). Phase 1
  builds resolve no recipe and show no markers; taps, locks and trims underneath are
  untouched and the playhead still crosses above at z-30.
- **Sound effects switch + volume** (Sound drawer, between Balance and Auto-ducking):
  `MixSettings.sfxEnabled` / `sfxVolume` (0..1, clamped like balance) with defaults
  `true` / `1` in `config.sound.defaults`; `sfxMasterGain(mix)` in `audio/mix.ts` is the
  ONE master both audio paths read — `previewGraph.startSfx` skips scheduling at 0 and
  scales every event by it, `offlineMix` does the same for export (Stage 13: preview =
  export). The volume slider dims while the switch is off, and the `mixSchema` defaults
  keep pre-M10 drafts loading unchanged.
- **Shuffle note**: "Shuffle keeps the {label} style" under the Shuffle button, shown
  whenever the project resolves a recipe.
- **Music microcopy**: "Add music for beat-synced cuts" in the Music drawer's empty state.
- **Tests**: `tests/e2e/m10.spec.ts` — one full Stage 06 sweep at each of the three sizes
  (phone 390 / tablet 834 / desktop 1280): eleven tool buttons with the two-row/one-row
  layout, the sheet's Calm/Hype and its dragged Energy riding into the build, the Auto
  note, all recipes + flavors, type pick → Breathe joins the markers (5), flavor pick →
  Peak (4), one undo back to the slideshow's 3, Energy drag + undo with the sheet staying
  open, sfx switch + volume each one undo step with a blocked click spending none, the
  Shuffle note and both music microcopies; `mix.test.ts` gains four `sfxMasterGain` cases
  (on / half volume / off / clamped) and the new fields in `makeMix`; `config.test.ts`
  pins the new sound defaults.

### Fixed

- **Analysis Cancel could hide under the length sheet** (`PickerScreen`): the sheet grew
  with the Energy row and its top edge (y ≈ 370 at 1280×720) landed exactly on the
  centered Cancel button — a real tap hit the sheet header instead, and Playwright's
  click hung the analysis spec until timeout. With the sheet open the progress block now
  centers in the space above it (`pb-[50vh]`), restoring M4's "Cancel stays clickable"
  (probe-verified: the hit-test at the button's centre returns the button again).

Verification: lint 0 · tsc 0 · unit 381/381 (30 files) · build 0 · e2e 45/45.

## [0.21.0] — 2026-12-07 — P2-M9 Kinetic text, Details and end card

### Added

- **Details sheet** (`ui/components/DetailsDrawer.tsx`, ninth tool-row entry `Details`,
  `grid-cols-8` → `grid-cols-9`): Title, Subtitle, Call to action and an optional logo
  image — fields commit on blur exactly like the Text drawer (one field = one undo step),
  microcopy states the rule ("Leave this empty and no text is added"). The logo imports
  through `importFile` as media that is deliberately **not** batch footage: it never joins
  `mediaIds`, the slots or the preview pool, and only `image/*` files are accepted.
- **Text planner** (`engine/textPlan.ts`, pure + seeded): `planText` splits title +
  subtitle + CTA into words (cap `kinetic.maxWords 6`), places each one on a real beat of
  the build's grid from `kinetic.minStartSec 0.6` and always finishing before the card
  takes the screen, with one seeded pick choosing the stride offset (ids `plan-word-i` —
  byte-identical plans for identical inputs). Energy picks the tier (`0/40/75` →
  `typewriter` every 4 beats / `slide` every 2 / `pop` every beat — energy scales the
  intensity). The end card holds the trimmed title and CTA over the recipe's Outro section
  (capped at `endCard.maxSec 4` seconds from the end) or the last `endCard.fallbackSec 2.5`
  seconds when the plan has no sections. **Empty Details → `[]`, no recipe → `[]`, a recipe
  that allows neither → `[]`** — nothing is ever invented. `endCardWindow(sections,
  duration)` is the ONE window planner and renderer share; the planner reads sections,
  grid and energy only, so slots, cuts and the beat grid are untouched.
- **`TextItem.origin?: "plan"`** tags the planner's items (optional field — pre-M9 drafts
  read as manual, no migration): rebuilds (`carryOver`, music re-snap) keep the user's
  Text-drawer titles verbatim and re-derive the planned words from Details;
  `BuildInputs.details` rides every rebuild (shuffle/style/resnap) and `restoreProject`
  reconstructs it from the saved draft.
- **Store actions** (`setDetails`, `setLogo`): a Details commit re-plans with `planText`
  on the grid the edit is already cut to (`makeGrid` + the stored sections + the resolved
  recipe) **without rebuilding** — a title edit never moves a slot, spends one undo step,
  and syncs `buildInputs.details` so later shuffles re-plan from the same sheet; a
  no-change pick spends nothing (the `setMix` rule). `setLogo(file|null)` imports an image
  or clears the key, returning `{ ok, reason }`.
- **End-card logo** (`render/logoCache.ts`): OPFS bytes decode once to an image
  (`loadLogo` awaited by the export before its frame walk, `ensureLogo` kicked per preview
  frame, failures memoized and never retried), drawn contained and centred by the shared
  `drawTextLayer` behind the `logoActive` gate (logo set + resolved recipe's `endCard` +
  the shared window) — preview and export draw the same bytes through the same layer, and
  a logo-only card keeps the stage's text layer visible.
- **Tests**: `tests/textPlan.test.ts` (nothing-invented for empty/whitespace/no-recipe,
  every word on a beat and clear of the card, energy tiers, seeded determinism, card rows
  and window rules, build integration including "Details never move a slot or the beat
  grid"), `tests/textLayer.test.ts` (recording 2D context: empty Details clear and draw
  nothing, an active item draws its string, the logo box is contain-fit inside the window
  only and only when decoded, recipe/logo/window gates), `config.test.ts` kinetic +
  end-card numbers, `tests/e2e/m9.spec.ts` (words + card from Details with a single-undo
  revert, cleared Details → 0 items, export downloads a real MP4 with details and logo set).

Verification: lint 0 · tsc 0 · unit 377/377 (30 files) · build 0 · e2e 42/42.

## [0.20.0] — 2026-12-06 — P2-M8 Velocity edits: slow → ramp → snap around the drop

### Added

- **Velocity ramp preset** (`presets/speed.ts`, registry id `ramp`): the rate sweeps
  linearly from `from` to `to` over `sweepSec` seconds of slot time and holds `to`
  after it — a pure function of time like every preset. `integrateRate` is the ONE
  integral of a speed curve every consumer reads (∫ rate dt from 0: exact for flat
  rates, exact for ramps, 3-point Simpson for anything curvier, 1× for unknown ids).
- **Recipe allowance + tunables** (`Recipe.velocity`, `config.velocity`): the recipe
  opts in — only Hype's brief names velocity edits (addendum line 116) — while
  `config.velocity` carries `slowRate 0.4`, `snapRate 2`, `snap "fast"`, `rampTo 1`,
  `enabled` (all DEFAULT from "slow (about 0.4x) … then fast (about 2x) or normal
  on the drop"; the kill switch is how the grid-unbroken test proves the pass is
  an overlay).
- **The velocity pass** (`engine/build.ts applyVelocity`): runs after placement when
  the recipe allows it and the arc pinned a drop — every video slot in the build
  section running into the drop plays at `slowRate`, the slot whose END sits on the
  drop ramps across its own duration (`sweepSec = duration`), the slot STARTING on
  the drop snaps to the configured rate. Only speed refs move (starts, durations and
  the cut list are final by then, so the beat grid cannot move — the done-when);
  each overridden slot's source window is then re-sized to `duration × refRate` capped
  at the window the builder chose (photos — no source timeline — and locked slots
  are left alone).
- **Preview follows the curve** (`render/previewPlayer.ts`): video elements play at
  the slot's instantaneous rate (`speedRateAt`, clamped by the new
  `config.playback.minRate…maxRate`) instead of drifting into a re-seek every
  `syncThresholdMs` — a 0.4× stretch or the ramp itself now plays smoothly; drift
  correction stays as the safety net.
- **Export frame blending** (`render/exportTextures.ts`, gated in `exportRenderer`):
  while a slot plays slower than real time the held sample crossfades toward the
  next decoded one by where the target sits between them, so slow motion fills the
  gaps a held frame would repeat. Gate = `speedRateAt < 1` and no freeze covering the
  time; 1× and faster keep the exact Phase 1 pixels, a freeze holds one sample like
  preview does.
- **Shared rules exported** (`render/timeline.ts`): `sourceTimeAt` now integrates the
  speed curve (flat rates collapse to the Phase 1 line, byte-exact), plus
  `speedRateAt` (instantaneous — preview's playbackRate and export's blend gate read
  the same number) and `freezeCovering` (the one freeze rule both paths read).
- **Ramp keeps its invariant through edits** (`engine/slotEdit.ts`): `speedRefit`
  re-times `sweepSec` to the refitted duration and writes the config defaults into a
  bare ramp ref; `applyTrim` re-syncs `sweepSec` after a manual re-trim — the sweep
  always completes exactly at the slot's end.
- **Offline mix speaks the average rate** (`audio/offlineMix.ts`): clip audio now
  uses the integral over the slot ÷ duration — flat presets byte-identical to before
  (rate at t=0 IS their average), a ramp plays its mean, so sound consumes the same
  source span the picture shows.
- **Slot panel**: the Speed row registers `ramp` ("Ramp") so a velocity slot reads
  back as what it is instead of falling through to "None"; the Speed drawer's three
  flat options are unchanged (picking any flat speed is an explicit user override).
- **Tests**: `tests/velocity.test.ts` — the slow/ramp/snap wiring on a real Hype
  build, grid-unbroken with the kill switch off (identical starts, durations and
  trims, in legacy AND cut mode), window = the curve's integral, the parity test
  (preview's continuous times and export's frame walk read the one ramp integral
  against its closed form, monotonic, freeze composing), the shared rate behind
  playbackRate + blend gate, and the Hype-only allowance; ramp refit/trim sync in
  `tests/slotEdit.test.ts`; `config.velocity` + the playback clamps in
  `tests/config.test.ts`.

Verification: lint 0 · tsc 0 · unit 353/353 (28 files) · build 0 · e2e 39/39.

## [0.19.0] — 2026-12-06 — P2-M7 Cut-based engine: three-band onsets, cut list, slots from cuts

### Added

- **Three-band onset model** (`analysis/beats.ts`): the detector now splits
  the signal into low (≤150 Hz), mid (150 Hz–2 kHz) and high (>2 kHz) bands, peak-
  normalises each curve, and merges band onsets within `onsetMergeSec` into one Tiered
  event (`OnsetEvent`: time, band, strength, tier). A merged event prefers the bass band
  when its flux reaches `bandWinRatio` of the strongest band — so a kick's mid-band
  leakage cannot steal the label — and the speech guard demotes mid-dominant voice
  transients to Tier 3 markers (never cuts). Tiers: 1 = bass hit, 2 = groove, 3 = marker.
- **Cut list** (`engine/cutList.ts`, pure): every interior section boundary is a cut;
  hard sections (recipe `cutRatio` × hook/build/peak/body) choose Tier-1/Tier-2 onsets by
  the recipe ratio, gated by the section's planned cut count and the energy-scaled minimum
  gap, then promote Tier 2 when bass is scarce; grid-driven sections follow their cut
  pattern with bass only for impacts (`impactMinStrength`, snap within half a beat or a
  gap-gated add); burst sections keep their 3–8 frame slices (the gated hold exception);
  repair passes enforce the minimum gap (drop/burst exempt), split over-long gaps at a
  Tier-2 onset with lead or the grid beat nearest the midpoint, and normalise the final
  slot to the holds window. `cutLeadFrames` puts the cut one frame ahead of the sound.
- **Slots from cuts** (`engine/build.ts`): with a recipe + arc + tiered `events` the
  builder derives the cut list first and slots become `[cut, next cut)` — planCount from
  the cuts, fill replaced by seeded media assignment (capture order per recipe default,
  locks, window shuffle), photo gaps longer than the hold split at the Tier-2 onset
  inside them, tail absorbed to the target; no usable onsets anywhere falls back to the
  grid exactly as before. **Event-less (pre-P2-M7) BeatMaps keep the legacy walk** —
  re-attach the track to gain cut mode.
- **Hit tiers** (`engine/hits.ts`): a slot starting on an onset cut only takes rules that
  fit its tier — Tier 1 → heavy rules, Tier 2 → light rules, empty filtered pool → no
  hit there; forced hits (hook window, drop composition) are exempt.
- **Synthetic percussion fixtures** (`tests/helpers/kickTrack.ts`): periodic kicks with
  hats, a three-hit drop `[6, 7.6, 9]` s, and continuous speech-band tones — no
  copyrighted music in the repo; the owner tests their own tracks locally.

### Changed

- `BeatMap` carries `events?: OnsetEvent[]` (empty on cached pre-P2-M7 maps);
  `Recipe.cutRatio` added to the four fast recipes (Hype 90/10, Promo 75/25, Party 60/40,
  Fashion 70/30 — others stay grid-driven).
- Fixed the stale cross-reference `engine/types.ts` (`P2-M9` → `P2-M10`, the UI
  milestone renumbered on 2026-12-06).

Verification: lint 0 · tsc 0 · unit 339/339 (27 files) · build 0 · e2e 39/39.

## [0.18.0] — 2026-12-06 — P2-M6 Remaining v1 recipes: sound mappings, exact shares, M18 checks

### Added

- **Per-recipe transition sound mapping** (`engine/types.ts`, `engine/build.ts`): a
  recipe now carries `sound.sfx` (recipe-wide transition → sound override, per key, with
  the style's map as fallback) and `sound.sectionSfx` (one sound pinned to every
  transition inside a section role — the alternation rule makes a per-transition map
  unable to say "each"). Resolution order in the builder: section sound → recipe map →
  style map (the Phase 1 rule, unchanged when a recipe is silent).
- **Brief sound lines wired** (Stage 05): Hype's burst hook carries the same shutter on
  every burst cut (ER-10 CONFIRMED) and its build carries a riser; Promo cuts click and
  dissolves whoosh; Party cuts pop and fade/whip whoosh (light pops and whooshes);
  Fashion cuts take the camera shutter; Showcase takes light whooshes instead of the
  style's impact; Slideshow stays gentle (whoosh on cuts, swell on dissolves). Cinematic
  keeps the style map verbatim ("risers and soft impacts"), Event Highlight keeps the
  style map (its brief line is ducking/crowd, stored as `crowdLevel` — ambience LATER).
- **Party flavors completed** (`engine/recipes.ts`): Classic stays on the energetic
  dance grid, Sweet moves to the cinematic base style, so the flavor choice reads in
  the build (ER-3 "two or three flavors").
- **M18 section and density checks** (`tests/recipes.test.ts`, 11 tests): every recipe
  asserted against its own Stage 05 line — exact share midpoints, the brief's hit
  density range per recipe, cut patterns and beat ranges (Showcase's 3–6 s holds at
  90 BPM, Hype's 4-2-1 build and beat-cut peak), forbidden hits (no glitch/shake in
  Promo and Party, no flash in Showcase), labels, look ids, keepOrder/music/crowd/Energy
  flags, the nine-sound vocabulary over every sound map, and the built timeline actually
  sounding like the recipe (Fashion cut slots = shutter, Hype hook slots = shutter and
  build slots = riser, Party cut slots = pop).

### Changed

- **Share midpoints now equal the brief's exact percentages** (`engine/recipes.ts`):
  Hype 5/25/50/10/10, Party Celebration 55% + Finale 15%, Fashion 10/70/20, Showcase
  15/60/15/10 (Promo, Event Highlight and Cinematic already matched). Midpoints still
  tile to 1.0; ranges stay as documented tuning slack — the planner takes midpoints.

Verification: lint 0 · tsc 0 · unit 312/312 (26 files) · build 0 · e2e 39/39 (no e2e
changes needed this milestone).

## [0.17.0] — 2026-12-06 — P2-M5 Recipe catalog, look/grade renderer, Video Type chips

### Added

- **Recipe catalog** (`engine/recipes.ts`): all eight Stage 05 recipes as pure data,
  in brief order — Hype, Promo, Event Highlight, Party, Fashion, Showcase, Cinematic,
  Slideshow. Each carries sections (share ranges whose midpoints sum to 1.0, cut
  pattern, beats per section, hit density), weighted hit rules with `sfxId`s drawn
  only from the nine synth sounds, a `look`, text/sound flags, two flavors (the first's
  `baseStyleId` picks the style when none is explicit), a fallback BPM and ordering
  defaults. `listRecipes` / `getRecipe` are the read APIs.
- **Auto picker (ER-2)** (`engine/recipes.ts`): `recipeHints` + `autoPick`, first-match —
  photos ≥0.8 → Slideshow ("mostly photos"), one clip ≥30 s → Event Highlight ("one long
  clip"), BPM ≥120 with shortShare ≥0.5 → Hype ("fast music"), BPM ≤90 → Cinematic
  ("calm music"), else Party ("default"); empty media resolves nothing (Flow J).
  Thresholds sit in `config.recipes.picker`. `recipeSetup(inputs)` in `engine/build.ts`
  is the single resolver shared by `buildProject` and the store's grid step, so the
  builder and `parts.grid` always agree on `fallbackBpm` and flavor style; `inputs.recipe`
  (an explicit recipe) wins with reason `"explicit"`, unknown ids resolve to none.
- **Look / grade renderer** (`config.looks`, `presets/looks.ts`): Punchy, Warm, Clean,
  Natural and Filmic grades (saturate, contrast, warmth, desaturate) as pure functions;
  `projectLook` resolves the project's look (recipe first, style's registered list as
  fallback), `resolveLook` lands in the preset registry, and a `gradeFragment` GLSL pass
  (`render/effectShaders.ts`) is wired into the shared stage (`render/stage.ts`) as one
  more stage filter — preview and export stay the identical path. Both styles now ship
  look lists (Energetic → Punchy, Cinematic → Filmic), closing the style-look audit gap.
- **Video Type chips** (ER-1, `ui/components/LengthSheet.tsx`): a length-sheet row with
  Auto first (selected by default) and one chip per recipe (≤2-word labels,
  `data-testid="video-type-*"`, `aria-checked`), plus a one-line description of what the
  choice will do. Store state `videoType` + `setVideoType` (`store/appStore.ts`) feed
  `inputs.recipeId` in both build paths; `videoType` resets to Auto per batch and
  survives the build-cancel loop, so `confirmLength(choice)`'s signature never changed.
- Recipe shaping of builds (`engine/build.ts`, `store/appStore.ts`): flavor
  `baseStyleId` picks the style when none is explicit, `keepOrderDefault` feeds FR-18,
  `fallbackBpm` feeds the beat grid; drafts restore through the resolved recipe
  (P4: Auto re-resolves only on a full rebuild, explicit picks replay as chosen).
- Tests: `tests/recipes.test.ts` (25 — catalog sanity, a full build per recipe,
  Hype-vs-Party differentiation on identical inputs, every `autoPick` rule,
  `recipeSetup` wiring, look purity/bounds/fallbacks) and a Video Type chips e2e
  (chips render, Auto first, picking one and Building lands its recipe) in
  `tests/e2e/length.spec.ts`. Suite now 301 unit / 39 e2e.

### Changed

- `tests/e2e/editor.spec.ts`, `tests/e2e/drafts.spec.ts`: photo-only batches now resolve
  Auto → Slideshow, so the sectioned/grid-aligned walk lands the last slot at 2.4 s
  instead of a flat 3 s; expectations and comments updated.
- `tests/e2e/shuffle.spec.ts` Flow F: photo builds start on Slideshow's Warm flavor
  (Cinematic style), so the flow now picks Energetic and undoes back to Cinematic.
- `tests/shuffle.test.ts`: the Cinematic style's `look` assertion now expects the
  registered `filmic` grade.

## [0.16.0] — 2026-12-06 — P2-M4 Arc planner, cut patterns, hit placement

### Added

- **Arc planner** (`engine/arc.ts`): `planArc` turns recipe section shares +
  target length + Energy into a tiled plan of `PlannedSection`s — P6 minimum
  floors (`config.planner.arc.floorSec` = 2 s DEFAULT) with proportional
  re-normalization (proportional-shrink fallback when the floors do not fit the
  length, so sections never go zero-width), `repeatOnLong` Build+Peak pass
  (video ≥ `repeatMinSec` = 45 s → each runs twice total), drop alignment
  (Peak starts exactly on the drop; pinned boundaries skip grid snapping),
  beat-grid snapping of interior boundaries, and a no-RNG rule: same inputs →
  identical plan. `expandRules`, `floorsAndRenorm(Pinched)`, `sectionAt`,
  `storedSections` (role/start/end only) are exported for tests and the
  timeline markers.
- **Cut patterns** (`engine/cutPatterns.ts`): `cutPace` maps a section +
  progress to `steady`, `accelerating` (4→2→1 beat walk, seeded cycle),
  `burst`, `hold-then-hit` (alternating long/short), or `drop-cut` (steady +
  `forceAt` when the drop falls inside the section) — all Energy-scaled via
  `beatsPerCut × beatScale` (`config.planner.cuts.acceleratingBeats`, P6
  floors). Burst is the one deliberate off-grid exception: `videoFloorSec()`
  returns `framesMin/fps` (3 frames = 0.1 s DEFAULT) instead of
  `config.holds.video.min`, gated by `config.planner.cuts.burst.enabled`
  (the trim UI, fitting and length sheet stay on the normal floor).
- **Hit planner** (`engine/hits.ts`): `planHits` picks cut-time candidates per
  section from `hitDensity × (1 − minNoHitShare)` (contrast ceil 0.2 DEFAULT,
  seeded sample, forced hits excluded from the budget), forces the hook rule
  (first cut ≤ `hookFirstHitSec` = 2 s), forces the drop composite
  (`config.planner.hits.drop` = flash + zoom-punch on the drop, second visual
  explicitly silent `sfxId: ""`, one `impact.wav` for the pair), applies the
  no-repeat pass (a type may never touch its neighbour), picks seeded
  `sfxIds`, and emits `hit-N` ids with `intensity`/`duration` from config.
- **Whip transition** (`presets/transitions.ts` `transitionWhip`, registered
  `"whip"`): short cross-slot snap (`config.presets.whipSec` = 0.18 s) —
  outgoing shot holds, incoming smoothsteps in over the middle 60%; added to
  the Energetic style's `allowed.transitions` with `sfx.whip = "whoosh.wav"`
  (Cinematic untouched; whoosh already ships).
- Builder wiring (`engine/build.ts`): `BuildInputs` gains optional
  `recipe?/energy?/flavorId?/recipeReason?` (Option A — **without a recipe the
  builder behaves exactly as Phase 1**; app-side recipe flow lands in P2-M5);
  sections are hard containers (`avail = min(remaining, gap)`), boundary stubs
  finish a section whose remaining gap is below the comfort floor, burst slots
  are frame-locked seeded 3–8 frame draws, fill/tail absorb are section-capped
  (zero growth in bursts), per-slot `sectionRole`/`beatRole` (drop > hit >
  downbeat > fill accents), plan fields `sections/hits/resolved/flavorId/energy`
  on the project, and `makeGrid` takes a `fallbackBpm` for recipe builds with
  no music.
- Tests: `tests/plan.test.ts` (27 tests: arc determinism/floors/repeat/drop/
  snapping/energy, 5 cut patterns + gated burst floor, builder integration
  incl. build → drop → release on a known-drop track, hook/peak/no-repeat/
  contrast/density×energy/sound, no-recipe Phase-1 behavior), whip assertions
  in `tests/presets.test.ts`, `whipSec` in `tests/config.test.ts`.

### Changed

- `src/engine/slotEdit.ts`: `holdsFor(media, slotDuration?)` — burst-aware
  floor for already-short slots only; `trimFor` keeps the plain comfort floor.
- `src/engine/styles.ts`: Energetic `allowed.transitions` gains `whip`.

## [0.15.0] — 2026-12-06 — P2-M3 Sound layer

### Added

- Unified sfx timeline (P5): `engine/sfx.ts` `compileSfx` — the ONE compiler
  that merges transition sounds (the existing FR-23 slot rule) and hit
  accents into a single sorted `project.sfx[]`, written at build
  (`engine/build.ts`) and re-derived through the same function at preview
  attach and export start, so post-build slot edits can never desync a sound
  from its cut and both paths always render identical events.
- Hit-to-sound mapping (M15 defaults): `config.hits.sfx` maps every hit type
  to a synthesised sound (flash→shutter, snap-zoom→pop, zoom-punch→hit,
  shake→click, glitch→click, freeze→swell — DEFAULT), with per-hit
  `Hit.sfxId` override (P2-M4's planner); an intensity-0 hit stays silent.
- Five new synthesised sounds in `src/audio/synth.ts` (M15): `shutter`,
  `click`, `pop`, `swell`, `sting` — modern, bright, short, pure DSP like
  the Phase 1 set (no files, no network).
- Seeded variants (Stage 03 "sound variants"): `synthSfx(file, rate, variant)`
  shifts the noise seed and a small per-variant pitch wobble;
  `sfxVariant(event)` hashes each event's id+time (config `sound.sfxVariants`
  = 4) so repeats differ, a shuffle rolls new variants, and preview/export
  always pick the same bytes for the same project.
- `public/sfx/manifest.json` scaffold (`{version: 1, sounds: []}`) plus guard
  tests (`tests/sfxManifest.test.ts`): complete entries (id, file, type,
  duration, license, sourceUrl, author, date) and files↔manifest both
  directions — no file ships without an entry.
- P8 fetch exception encoded in `tests/no-network.test.ts`: the only allowed
  `fetch` is same-origin root-relative `/sfx/…`; every other fetch (and any
  external URL on the same line) still fails.

### Changed

- Preview and export both consume the compiled timeline: `previewGraph.startSfx`
  takes engine `SfxEvent`s with per-event gain (`sfxGain × event.gain`) and
  variant-keyed buffer caches; `offlineMix` schedules through `compileSfx` +
  `sfxVariant`. `audio/mix.ts` `sfxEvents`/its local `SfxEvent` were removed
  (moved into `engine/sfx.ts`); balance and ducking are untouched.

## [0.14.0] — 2026-12-06 — P2-M2 Data model & hit system (Phase 2 start)

### Added

- Phase 2 data model (addendum Stage 08): `Project` gains `recipeId` ('auto'
  until the picker lands), `resolved` (what Auto picked at the last build, P4),
  `flavorId`, `energy` (50 — P3 default, `config.recipes.defaultEnergy`),
  `sections[]`, `hits[]`, `sfx[]` (the unified track, P5) and `details`;
  `Slot` gains `sectionRole`/`beatRole` (nullable — the arc/hit planners fill
  them in P2-M4). Mirrored exactly by the Zod schema in `storage/drafts.ts`.
- Hit system (addendum M14): `src/presets/hits.ts` — flash, snap-zoom,
  zoom-punch, shake, glitch and freeze as pure functions of time with shared
  attack/decay envelopes (`hitEnvelope`, bounded 0..1, exactly 0 outside the
  window); parameters in `config.hits` (DEFAULT). `whip` resolved to a
  transition preset instead (audit call) — arrives with P2-M4.
- Render integration: `stage.renderFrame` composes every active hit each frame
  (scales multiply, offsets add, flash sprite covers the frame, hit glitch
  rides the existing shader filter) — one function for preview and export, no
  export-only path. Freeze overrides source time inside `sourceTimeAt`
  (preview seeks and export's texture walk pass `project.hits`), so both
  paths hold identical pixels.
- Migration ladder step v1 → v2: old drafts get the new fields at their
  defaults and open unchanged (unit-proven both directions).

### Changed

- `PROJECT_VERSION`/`DRAFT_VERSION` 1 → 2 (`engine/build.ts`,
  `engine/sampleProject.ts`, `storage/drafts.ts`).

## [0.13.0] — 2026-12-05 — M12 Text, effects, canvas & polish

### Added

- Canvas (FR-24, Stage 06 "Canvas" tool): the Canvas drawer picks 9:16 /
  1:1 / 16:9 (`config.canvas.ratios` — the brief names only 9:16, the short
  set is ours, flagged) and every slot's fill (none vs blurred cover-fit
  copy) recomputes across the timeline (`appStore.setCanvas`).
  `src/render/canvasFit.ts` is the one place fill-vs-ratio lives; the blur
  fill is two BlurFilters plus an overscan of `1 + 2 * radiusRatio`
  (`config.canvas.backgroundBlur`, DEFAULT — Stage 16 tunes on a phone).
  Preview and export both follow `Project.canvas`
  (`previewPlayer.ts`, `exportStore` frame dims).
- Text (FR-27, Stage 06 "Text" tool): the Text drawer adds/edits/removes up
  to `config.text.maxItems` titles — content, four system font stacks (no
  downloads — Stage 10 offline rule), five colours, size, position, start
  time and duration — committed as one undo step each (`addText`/
  `updateText`/`removeText`); a new item starts at (0.5, 0.72), 0 s,
  2.5 s (flagged). Four animation presets (fade-up, pop, slide, typewriter —
  `src/presets/text.ts`, all pure functions of time) run through in/out
  phases clamped to duration/2 so an item never pops away; the typewriter
  reveals from an opaque first character. Rendering rasterises to a Canvas 2D
  buffer once per change and uploads it as a Pixi sprite
  (`src/render/textLayer.ts`, Canvas 2D for text — Stage 11 tech stack);
  size is a fraction of the canvas height so preview and export match
  (FR-30).
- Effects (FR-13/14, Stage 07 style examples): the Effects drawer applies one
  effect across the timeline (`setEffectAll` — flagged: every slot, including
  locked ones) and the slot panel's Effect row sets one slot. Four presets in
  `src/presets/effects.ts`, parameters all in `config.effects` (DEFAULT):
  shake is a position offset (pure time → no filter), glitch and vignette are
  custom GLSL fragments (`src/render/effectShaders.ts`, Stage 11 "custom
  GLSL fragment programs"), grain is Pixi's NoiseFilter with a seeded step so
  preview and export flicker identically. The style builder fills its effect
  lists (shake/glitch → Energetic, grain/vignette → Cinematic) under the
  existing heavy cap: at most one heavy (glitch) slot in four (flagged).
- Speed (FR-13): the Speed drawer applies normal/slow/fast across the
  timeline (`setSpeedAll` — flagged: skips locked slots).
- Tests: `tests/textEffects.test.ts` (15 unit: preset curves, fill math,
  text raster/animation phases) and `tests/e2e/m12.spec.ts` (4: canvas ratio
  + fill, text add/edit/undo, effects & speed drawers), plus baseline updates
  in `config.test.ts`, `shuffle.test.ts`, `editor.spec.ts`.

### Changed

- The export sheet's resolution rows mean the **short side** of the frame
  ("720p" → 720×1280 in 9:16, 720×720 in 1:1 — FR-29 parity with the
  canvas ratios; flagged).
- The renderer is pinned to `preference: "webgl"`: custom GLSL fragment
  programs are WebGL, checked against the Pixi `Filter` docs.
- Text commits on blur, preset chips immediately and sliders on release;
  the Text drawer stays open after a pick while Canvas/Effects/Speed close
  (flagged).

### Fixed

- Export no longer crashes mid-walk (`Cannot read properties of null
  (reading 'alphaMode')`): the crossfade branch re-set each blur sprite's
  visibility after `drawSlot` had hidden it for a non-blur slot,
  resurrecting a stale texture the export pool had already released — a
  batched sprite with a destroyed source. Visibility is now `drawSlot`'s
  call alone; only alpha follows the transition
  (`src/render/stage.ts`).
- `tests/e2e/drafts.spec.ts` Flow H waits for the first ⋮ menu to unmount
  before opening the next, so its Delete item is unambiguous (Radix close
  animation; test-only).

## [0.12.0] — 2026-12-04 — M11 Drafts & responsive layout

### Added

- Drafts (Flow H, FR-28, Stage 06 screen 1): the active project autosaves to the
  device and Home lists it — thumbnail (first slot's cached media thumbnail),
  date, length (total slot time as m:ss) and a ⋮ menu with Duplicate and Delete,
  plus the reference's "N drafts" footer. The same list renders under the NEW
  pill in the stage overlay (reference 223252). Clicking a card restores that
  draft; the card's menu stops its click at the portal so choosing an item never
  opens the draft (React portal bubbling — flagged fix).
  (`src/ui/components/DraftsList.tsx`, `src/ui/screens/HomeScreen.tsx`,
  `src/ui/screens/StageOverlay.tsx`.)
- Storage (Stage 08 / Stage 15): `src/storage/drafts.ts` carries the Zod schema
  that mirrors `Project` exactly, `migrateDraft`'s version ladder (a record with
  no version reads as v0 → v1 fills `config.sound.defaults` mix and slot `sfx`
  null; newer-than-DRAFT_VERSION is refused, never guessed — `DRAFT_VERSION` 1
  tracks `PROJECT_VERSION`) and the CRUD over `db.ts` (`saveDraft` stamps
  `updatedAt`, `listDrafts` parses and sorts newest-first skipping corrupt rows
  without deleting them, `getDraft`/`deleteDraft`/`duplicateDraft`, the
  `activeDraftId` settings key). Pure migrate/validate stays browser-free so
  `tests/storage.test.ts` proves save/load/migrate against fake-indexeddb (new
  dev dependency) running the real `db.ts`.
- Autosave (FR-28 / Stage 08): every `activeProject` change schedules one
  debounced write (`config.storage.autosaveMs` 800 ms) in `appStore.ts`, flushed
  on `visibilitychange`/`pagehide` and when switching or deleting drafts, so at
  most the debounce window is at risk; the build still writes once, at the end
  (Stage 07: closing mid-build never corrupts a draft). Boot `init()` (guard
  flag, StrictMode-safe) reopens the last active draft — flagged: straight into
  the editor, Home via the back arrow. Restore rebuilds the preview pool, music
  track, cached beats and the full `BuildInputs` (media/analyses/length/seed/
  style/locks from IndexedDB records) so shuffle, style and music re-snap work
  after a reload; a missing or corrupt draft simply stays on Home (proven in
  `tests/e2e/drafts.spec.ts`). Undo history stays session-scoped (flagged: not
  persisted across reloads).
- Responsive behavior (Stage 06:42, FR-31, Stage 13 done-when "the layout
  adapts at the three sizes"): the editor's body becomes a two-column row at
  Tailwind `md` (768 px — CSS breakpoint, flagged: not a `config.ts` number):
  preview + controls + time dock left (46 %, border-r), timeline + slot panel +
  tool row fill the right column and park along its bottom ("timeline along the
  bottom with more room"); phone keeps the exact previous stack (same DOM order,
  wrappers only). The four tool drawers (Music/Style/Shuffle/Sound) dock as
  full-height 26 rem side panels on `md:` instead of bottom sheets; Home centers
  its column and its draft grid goes 1/2/3 columns at `sm`/`lg`.
  (`src/ui/screens/EditorScreen.tsx`, the four drawers.)
- Tests: `tests/storage.test.ts` (7: round-trip exactness, newest-first list
  with corrupt-row filter, active id, delete/duplicate, v0→v1 ladder, newer
  refusal, garbage), `tests/e2e/drafts.spec.ts` (Flow H exact restore incl. a
  locked clip + ⋮ duplicate/delete + corrupt-boot), and
  `tests/e2e/responsive.spec.ts` (390/834/1280: bottom sheet vs docked side
  panel, left/right split geometry).

### Changed

- Home's main column puts CREATE NEW first with the drafts list below it (brief
  order) and scrolls on overflow; the stage overlay gains the same list.

## [0.11.0] — 2026-12-04 — M10 Sound: one mix for preview and export

### Added

- Sound drawer (Stage 06 tool row / Stage 07 "Sound behavior"): the Balance slider
  (FR-21, 0–100 shown, stored 0–1 in `MixSettings.balance`; the thumb tracks the
  pointer live and one history entry is spent on release — a commit that changes
  nothing spends none), the auto-ducking switch (FR-20) and the double-tick
  "No original sound" toggle (FR-22, `aria-pressed`, `CheckCheck` icon). Layout
  follows the reference's dark bottom sheet with our own tokens and wording; every
  change is one `setMix` store action. Unlike the M8 action drawers the sheet STAYS
  OPEN after a change (flagged call) and closes only via its X.
  (`src/ui/components/SoundDrawer.tsx`, `src/store/appStore.ts`.)
- Shared sound core behind the done-when "preview and export sound the same":
  `src/audio/mix.ts` holds every decision — `balanceGains` (equal-power cos/sin with
  exact endpoints), `speechSpans` (source→project through trim and rate, sorted and
  merged across slot boundaries), `duckSpansFor` (the switch gates in one place),
  `scheduleDuck` (the single `AudioParam` scheduler both paths call) and `sfxEvents`
  (each slot's effect at its transition time). `src/audio/previewGraph.ts` and
  `src/audio/offlineMix.ts` both consume it, fed by one `loadSoundExtras()` cache, so
  preview and export decide sound from identical inputs; the active-clip-only rule
  (Stage 07) stays in both.
  (`src/render/previewPlayer.ts` `startBed`, `src/store/exportStore.ts`.)
- Transition sound effects (FR-23): synthesized at runtime by `src/audio/synth.ts` —
  seeded mulberry32 DSP producing whoosh 0.5 s / hit 0.25 s / riser 0.9 s /
  impact 0.7 s, normalised to a 0.9 peak — instead of `public/` WAVs, so the
  no-network rule and the offline export's byte-need both hold (flagged call).
  Energetic pairs cut→hit.wav / fade→whoosh.wav, cinematic cut→impact.wav /
  fade→riser.wav (taste pairing flagged); the style map re-derives `slot.sfx` on
  every transition change via `withPreset`, and effects schedule on the preview
  context timeline and in the offline mix at the same event times
  (`config.sound.sfxGain`).
- Music waveform row (Stage 06 screen 5: "a music waveform row when music exists"):
  the attached track's peaks drawn against timeline x under the ruler as one
  memoised SVG path the ticking playhead never rebuilds, rendering only when the
  beat map belongs to the attached track. Peaks are max-pooled at
  `config.sound.peaksPerSec` (25/s, the beat curve's grid) by
  `src/analysis/peaks.ts` inside the beat worker and ride `BeatMap.peaks`, so
  `MediaAnalysis.peaks` stays unused (flagged Stage 08 deviation; Flow J has no
  beat map, hence no row).
  (`src/ui/components/Timeline.tsx`, `src/analysis/peaks.ts`.)
- Sound defaults (`config.sound`): attaching a track starts Balance at 0.5 and
  detaching resets it to 0 (flagged), auto-ducking and the double tick start off,
  24 px row height. Preview schedules the bed and effects at every play/seek and
  stops them on pause/end; export loads the same extras before mixing
  (`src/store/exportStore.ts`).

### Tests

- New `tests/mix.test.ts` (15) — balance endpoints exactly 0/1 with equal-power
  midpoint and mute gating, speech mapping through trim and rate with clamping,
  sorting and cross-slot merging, the duck gate, `scheduleDuck` against a recording
  AudioParam (anchoring, seek-into-speech, overlapping spans skipping the
  out-of-order release, past-the-end clamping), SFX placement, and every style's
  sfx map pointing at `SFX_FILES`. New `tests/synth.test.ts` (5) — documented
  lengths, bit-identical rerenders, finite in-range non-silent PCM at the 0.9 peak,
  rate scaling, unknown-file refusal. New `tests/peaks.test.ts` (4) — bucket
  pooling across channels, silence for gaps, chunk-boundary equivalence, invalid
  input refusal. Extended: `config.test.ts` (sound block), `slotEdit.test.ts`
  (`withPreset` sfx derivation), `shuffle.test.ts` (cinematic's risers/impacts).
  **207 unit, all passing.**
- New e2e `tests/e2e/sound.spec.ts` (2): the drawer's switch, slider and double
  tick each undo/redo as one step through the real close→undo→reopen cycle (the
  modal backdrop covers the undo pair), and the waveform row appearing after a
  120-BPM track uploads with a drawn SVG path. **28 e2e, all passing** — the M10
  done-when line: preview and export share `mix.ts`'s functions, scheduler and
  gains.

### Changed

- Mobile tap-through fix (owner-reported: tapping a clip on a phone deleted it
  with a "Clip deleted." toast): the slot panel used to render during
  `pointerup`, so the touch's trailing compatibility `click` landed on panel
  controls — Delete. Selection now happens on the tap's `click`, the last event
  of the sequence, so nothing can appear under the finger in time; a drag's
  trailing click is swallowed by a flag cleared on every pointerdown. Covered by
  a touch regression test (390×844, `hasTouch`) in `tests/e2e/editor.spec.ts`.

### Notes

- Verification: lint clean, `tsc -b` clean, **207/207 unit** (20 files), build OK
  (precache 32 entries, 2373 KiB), **e2e 28/28** (~3.3 min). Screenshots:
  `Temp/opencode/shots/m10-sound-drawer.png` (controls at defaults),
  `m10-waveform-row.png` (row under the ruler), `m10-sound-drawer-with-music.png`
  (Balance reading Music 50% after attach).
- Flagged M10 calls for owner sign-off: SFX are synthesized in `src/audio/synth.ts`
  rather than `public/` WAVs (offline + no-network rules); equal-power balance curve
  with exact endpoints; Balance jumps to 0.5 on attach / 0 on detach; the
  cut/fade→hit/whoosh vs impact/riser taste pairing; peaks live on `BeatMap.peaks`
  (one IndexedDB record per mediaId), so Flow J shows no waveform row; the Sound
  drawer stays open and its backdrop covers the undo/redo pair (undo happens after
  closing, as the e2e mirrors); the active-clip-only rule kept in both paths;
  ducking defaults off; music offset reads as trim-in; the music bed does not loop;
  SFX now reach photo-only exports too. Carried from M6–M9: settings gear,
  deploy target, M11 draft cards.

## [0.10.0] — 2026-12-04 — M9 Timeline, trim, slot panel

### Added

- Timeline (Stage 05 Flow E / Stage 06 screen 5, reference 023140): the red + add button,
  the filmstrip of slots with thumbnails, per-slot lock icons, a centre playhead and a
  ruler marked in m:ss; every slot carries its name and seconds in its aria label
  (`Clip N, name, X.X seconds[, locked]`). A tapped slot gets the mint selection ring and
  trim handles on both edges (reference 023633/023646).
  (`src/ui/components/Timeline.tsx`, `config.timeline`.)
- Playhead indicator that actually moves (Stage 06's "a playhead in the
  middle", updated for motion): the line sits at the current moment inside the
  strip — `time × pxPerSecond` — so it travels along the ruler while the
  preview plays (player snapshots tick at 10 Hz; the line glides on a 100 ms
  linear follow) and the strip scrolls only to keep it on screen. Grabbing it
  (16 px hit zone, grab cursor, `touch-none`) slides it back and forth to
  scrub by hand: `PreviewPlayer.seek()` + `playerStore.seek()` render the
  frame at the moment, a paused preview stays where you parked it, playback
  continues from the dragged spot, and seeking never spends an undo step —
  it is a view position, not an edit. Time is taken as a delta from the grab
  point, so the view following along can never feed back into the seek.
  (`src/render/previewPlayer.ts`, `src/store/playerStore.ts`.)
- Trim handles: dragging either edge moves `sourceIn`/`sourceOut` — video duration =
  span/rate, photo duration = span — clamped to `config.holds` (photo 2–5 s, video 1–8 s);
  a draft value renders live during the drag and one history entry is spent per pointerup
  (a move that changes nothing spends none).
- Slot panel (Stage 06 screen 5): a non-modal sheet between the timeline and the tool row —
  header `Clip N · name · duration`, then the four dropdown rows Effect / Transition / Speed
  / Camera and the Replace / Delete / Lock actions; the timeline stays visible with the
  trim handles on the selected clip.
  (`src/ui/components/SlotPanel.tsx`.)
- Speed change keeps the trimmed footage: duration is refit as span/newRate and the span
  re-clamped so duration = span/rate holds; the Speed row stays disabled until the source's
  length is known (photo speed is data-only until a video's rate matters).
- Reorder: a drag past `config.timeline.dragThresholdPx` (6 px, mouse) lifts the whole slot
  — lock included — to the new position; touch needs the `longPressMs` (350 ms) long-press
  lift. Manual Flow E edits always win; locks govern automated rebuilds only.
- Store actions, all through `withHistory` (one action = one history entry):
  `setSlotPreset` (skips when the id is unchanged, so no wasted undo step), `trimSlot`,
  `moveSlot`, `deleteSlot` (the LAST clip is blocked — the renderer keeps one clip, toast
  "This is the last clip."), `toggleSlotLock`, `addMedia` (red + → hidden input → import →
  FR-9 analysis for videos with the editor's `analysis-banner` + Cancel → head-slice
  fallback → append at end; one entry per batch) and `replaceSlotMedia` (keeps slot
  position, presets and old duration clamped, swaps the mediaId, runs FR-9 first).
- Shared `analyzeVideos()` helper used by startImport and by add/replace (startImport
  refactored onto it); `src/ui/hooks/useMediaInfo.ts` caches `getAllMedia` +
  `getThumbnail` session URLs per wanted id.
- Pure manual-edit helpers in `src/engine/slotEdit.ts`: reflow, trimAfterDrag, speedRefit,
  withPreset, applyTrim, moveSlot, removeSlot, appendSlots, toggleLock, trimFor,
  makeAddedSlot; `build.ts` exports `r6`/`refRate`/`fillFor`.
- Config: `timeline: { pxPerSecond: 40, rulerStepSec: 2, dragThresholdPx: 6,
  longPressMs: 350 }`.

### Tests

- New `tests/slotEdit.test.ts` (24) — trim clamps to `config.holds` for video and photo,
  speed refit keeps trimmed footage and re-clamps the span, moveSlot whole-slot travel,
  delete/append semantics, lock toggles, preset-with-preservation, no-op moves spend no
  history entry. **175 unit, all passing.**
- New e2e `tests/e2e/editor.spec.ts` (10): the timeline structure (4 slots, playhead,
  ruler `0:00`/`0:12`, red +, aria labels); each preset dropdown change (Transition,
  Speed, Camera) is exactly one undo/redo step with the Effect row reading None;
  a trim-handle drag (+40 px = +1 s) and its undo/redo; a reorder drag
  (01,02,03,04 → 02,03,01,04) with undo/redo; delete with undo/redo plus the last-clip
  toast blocking the final delete while spending nothing; the red + adding two clips as
  one entry; Replace swapping the media in place as one entry; strip and panel lock
  toggles each undo/redo; the playhead travelling along the ruler while the preview
  plays (and holding still when paused); and a hand-drag of the indicator right then
  left scrubbing `preview-time` 0:00 → ~0:03 → 0:00 with undo still disabled (scrubbing
  spends no history). **26 e2e, all passing** — the M9 done-when ("every action in
  Flow E works and is undoable") line.

### Notes

- Verification: lint clean, **175/175 unit**, build OK, **e2e 26/26**; editor captured at
  414×896 (`Temp/opencode/shots/16-timeline.png` — the indicator at 0:00,
  `16-timeline-scrub.png` — dragged to 0:03 with the preview on the matching frame,
  `16-slot-panel.png`, `16-slot-dropdown.png`).
- Flagged M9 calls: the Effect dropdown offers None only until M12 ships effects
  (`allowed.effects = []`); the music waveform row arrives with M10; the Canvas / Speed /
  Sound / Text / Effects drawers keep toasting until their milestones; deleting the last
  clip is blocked (the renderer needs a clip); deleted and replaced files stay in the
  batch library, so a later shuffle/style may re-pick them; the preview re-attaches and
  restarts at 0 after every slot-edit commit; photo speed is data-only; trim is clamped to
  `config.holds`; a speed refit may shrink the trim span; touch reorder needs the
  long-press lift (device-test in Stage 16).

## [0.9.0] — 2026-12-04 — M8 Shuffle, locks, order toggle, second style

### Added

- Shuffle drawer (Stage 05 Flow D / Stage 06 screen 6; no reference screenshot exists —
  brief spec in the established dark-sheet look): big Shuffle, the Keep order / Random
  order toggle (FR-18, defaults to capture order), Lock all / Unlock all (FR-19) with an
  "N of M clips locked" count line, and — everything locked — the note plus the FR-19
  toast "Everything is locked. Unlock a clip to shuffle" while shuffle does nothing.
  (`src/ui/components/ShuffleDrawer.tsx`.)
- Style drawer (Flow F): Energetic and Cinematic cards with Stage 07 one-liners, the
  selection reading `Project.style`; a pick rebuilds the unlocked slots. Both drawers
  close after an action so the rebuilt edit is watched.
  (`src/ui/components/StyleDrawer.tsx`.)
- Second style `cinematic` in `src/engine/styles.ts` + `listStyles()`: 70 BPM grid
  (`defaultBpm.cinematic`), cuts every 4 beats, `[normal, slow]` speed (slow motion),
  `[none, push-in, pull-out]` camera, `[cut, fade]` — renderable ids only; effects, sfx
  and look stay empty until their milestones.
- Engine shuffle inside the same pure builder (Stage 07 "Shuffle", FR-15..19):
  `BuildInputs.keepOrder` / `locks` (new `LockedSlot`: clip + trim + duration + speed, by
  slot index) / `shuffleWindows`. Without locks and with capture order kept, the M7 walk
  runs unchanged; otherwise a seeded remap pass pins locked slots verbatim (fill never
  extends them; pins are absolute, surviving a walk that stopped earlier) and permutes
  the unlocked clips among themselves — locked positions hold (FR-18). With
  `shuffleWindows`, each unlocked slot re-picks its window from the stored analysis
  alternatives with the seed (Stage 07: alternatives exist for shuffle).
  `Project.keepOrder` carries the toggle; one shuffle = one `buildProject` call with a
  new seed.
- Style-aware drop gate: a drop pulls the cut to itself only when the style's on-drop
  pacing is shorter than its slowest pacing (energetic 1 < 2 → yes; cinematic's steady
  4-beat cut is never pulled short — Stage 07 "cuts every 4 beats").
- Undo/redo (Stage 06 "Undo and redo near the controls", Stage 09 step 7: one store
  action → one history entry): `history`/`future` stacks of `{project, buildInputs}`
  pushed by shuffle, style change and lock toggles (`withHistory` clears redo, capped at
  `config.history.limit = 50`), restored on undo/redo so seed, style and order come back
  coherently. The Keep/Random toggle is a setting the next shuffle reads — not a history
  entry. Undo/Redo buttons sit left of Play in the editor's control row.
- Store actions `shuffle()` (returns false, spends no history entry, when every slot is
  locked), `setStyle`, `setKeepOrder`, `setLockedAll`, `undo`, `redo`; music re-snaps now
  pass the project's locks and order through the rebuild; a fresh import starts a fresh
  history.
- Config: `styles.cinematic` (4/4/4, heavy cap 0.2) and `history.limit: 50` (DEFAULT).

### Tests

- New `tests/shuffle.test.ts` (14) — done-when: a fully locked edit's clip, trim and
  duration survive **100 shuffles** (Stage 15); partial locks hold their positions under
  random order across 5 seeds while the clip multiset stays stable and no seed reproduces
  capture order; Flow F style change re-pins locks; same inputs/locks/seed → identical
  project; keep order: clip sequence stable across 9 seeds while looks and windows
  re-roll; random order permutes the same set; cinematic: registry data, 70 BPM grid,
  slower pacing than energetic, the drop-gate pair (energetic cuts at the drop, cinematic
  keeps 4 beats), determinism.
- `tests/config.test.ts` gained cinematic + history; new e2e `tests/e2e/shuffle.spec.ts`
  (3): Flow D drawer + toggle + Lock all + FR-19 (the sentence on screen twice: the
  drawer's note plus the toast the tap produced); **one shuffle spends exactly one undo
  step** (undo/redo disabled-state machine) plus redo; Flow F picks Cinematic, reopening
  reads it back from the project, one undo restores Energetic. **151 unit, all passing.**

### Notes

- Verification: lint clean, **151/151 unit**, build OK, **e2e 16/16**; drawers captured
  at 414×896 (`Temp/opencode/shots/15-style-drawer.png`, `15-shuffle-drawer.png`,
  `15-shuffle-locked.png`).
- Flagged M8 calls: a locked slot also keeps its speed preset — the brief allows only a
  duration-preserving speed change, and pinned trim + pinned duration already fix the
  rate, so keeping it is stricter, never wrong; locks are positional and absolute (an
  out-of-range pin survives a shorter walk; if a music re-snap changes the slot count,
  out-of-range pins are dropped, and the base walk's slot count can wobble ±1 between
  seeds); lock toggles push history (the brief lists "lock" as an edit) but the
  Keep/Random toggle does not; `shuffle()`/`setStyle()` no-op silently when
  `buildInputs` is null (unreachable in M8 flows); locking changes project identity, so
  the preview re-attaches behind the open drawer (harmless; M9's timeline may revisit);
  the drop-gate and locked-fill changes touch M7 code — energetic behavior unchanged
  (M7's 20 tests still green).

## [0.8.0] — 2026-12-04 — M7 Engine v1: deterministic builder

### Added

- Engine v1 builder in pure `src/engine/build.ts` (Stage 12): `resolveTargetLength`
  (Auto runs the same `autoSeconds` rule the length sheet shows), `findBestParts`
  (Stage 04 analysis windows, photos as whole items), a beat grid (`makeGrid`: the
  track's BPM and phase when music is attached — origin continues past the track end —
  else the style's default BPM at phase 0), planCount = target ÷ (avg beats × beatSec),
  then a seeded selection: score each item (`bestParts` first, photos 0 → stable
  capture-order ties) → pick for the plan, or every item under "all"/reuse, or the whole
  batch under FR-7 stretch — videos get a seeded k-beat window with drop overrides,
  photos a hold clamped to their comfort range (2–5 s), `speedRefFor` picks the speed
  preset for the span. Placement walks capture order: `snapEnd` lands each cut on the
  beat grid, off-grid fallback when the comfort window is narrower than a beat, unused
  footage is re-cycled through alternating windows until the target fills, extras extend
  beat-by-beat round-robin then sub-beat into the last slot. Per-slot: photo camera
  from the style allow-list minus the applied preset, video camera "none", transition
  from the allow-list minus the previous slot (last slot null), effect weighted by
  beat/drop weight and demoted over the floor share, `sfx` from the transition's rule,
  `fill` "cover" vs "blur" against the aspect tolerance (Stage 07). Ids `slot-N`,
  unique mediaIds, `skippedMediaIds` in capture order, `music` only with a beatMap,
  name "Edit". **`build(inputs)` and `build(inputs, parts)` are identical** (done-when:
  same inputs + seed → same Project).
- Seeded RNG `src/engine/random.ts` (mulberry32) + `styles.energetic` allow-lists in
  `src/engine/styles.ts`; presets `pullOut`, `slow`, `fast` added to the Stage 08
  preset registries (camera `[none,push-in,pull-out]`, transitions `[cut,fade]`, speed
  `[normal,slow,fast]` — effects/sfx/look stay empty until their milestones).
- Building screen (Stage 05 Flow A step 5 / Stage 06 screen 4; no reference screenshot
  exists, brief spec in the established dark-sheet look): full-screen progress view
  naming the four steps — Reading clips, Finding best parts, Finding beats, Building
  edit — ticking done→current→pending with a progress bar, plus Cancel.
  (`src/ui/screens/BuildingScreen.tsx`.)
- `src/store/appStore.ts` rewiring: `startImport` runs the real work per step inside
  the loop (file reads, `bestParts`, beat detection for audio, the builder) with paint
  yields and a per-step display floor (`config.build.minStepMs = 150`, DEFAULT ours: the
  screen "shows the building steps", and a 16 ms flash would show nothing), and a
  cancel → back to the picker → sheet re-opened loop for the same batch. `previewMedia`
  now carries every usable batch item (a music re-snap can re-select slots; M8 shuffle
  and skipped-clip add-back need the whole pool); `buildInputs` is stored only with the
  final successful set so cancel/exit can't misalign it with `activeProject`.
- Flow G resnap: attaching/replacing/removing music re-runs the builder against the
  current state (`resnapProject`) — with beats on success, back to the default grid on
  cancel/remove, untouched on a beat failure (Flow J, the attach step already aligned
  it). Mix, text and name edits survive the re-snap (they are carried over).
- Config: `build.minStepMs: 150`.

### Tests

- New: `tests/build.test.ts` (20) — done-when determinism ×4 (same inputs+seed →
  identical project, byte-equal JSON; different seed differs; parts equivalence),
  grid/phase, selection/fit/reuse/stretch/all, transition rule, photo push-pull,
  synthetic heavy-cap + sfx rule (via `BuildInputs.style?`), fill vs tolerance, music
  field; `tests/random.test.ts` (mulberry32 determinism, range, seed spread);
  `tests/config.test.ts` gained `build.minStepMs`. New e2e `tests/e2e/build.spec.ts`
  (2): four named steps then the editor; cancel → length sheet with the selection
  intact → rebuild completes. Export spec's batch trimmed to 2 photos + 4 videos
  (auto ≈ 18 s timeline, keeps ≥1 video for the `mp4a` assertion); preview spec wording
  now says "built project". **137 unit, all passing.**
- `tsc -b` caught a latent `readonly BuildMediaInput[]` → `FittingItem[]` error in
  `resolveTargetLength` that vitest (esbuild, no typecheck) had passed.

### Notes

- Verification: lint clean, **137/137 unit**, build OK, **e2e 13/13**; Building screen
  captured at 414×896 (`Temp/opencode/shots/14-building.png`, later frame with three
  steps ticked in `14-building-late.png`).
- Flagged M7 calls: style allow-lists carry only renderable presets (heavy-cap/sfx
  rules tested through a synthetic style); `fill: "blur"` recorded per Stage 07, blur
  renders later; Cancel returns to the length sheet (startImport re-opens it); photo
  score 0 → stable capture-order ties; "all" may exceed target; comfort floors win over
  target (fit at 15 s / 2 photos → 10 s); FR-7 microcopy read as "no new parts / slower"
  but holds still extend toward the target; off-grid fallback cut when the comfort
  window is narrower than the beat; `minStepMs = 150` is a display floor, not work.

## [0.7.0] — 2026-12-03 — M6 Fitting and length UI

### Added

- Length sheet (Stage 06 screen 3 / Flow A step 4; no reference screenshot exists for this
  screen, so it follows the brief's spec in our established dark-sheet look): bottom sheet
  over the dimmed picker with the length dropdown (Auto first, FR-4), greyed options that
  keep their note (FR-5), the three suggestions with the first pre-selected (FR-7/FR-8,
  Flow B/C), and a single Build button. The dim is `pointer-events-none`, so the analysis
  phase's Cancel stays reachable behind the sheet (M4 contract, FR-10: analysis runs
  while the user picks). (`src/ui/components/LengthSheet.tsx`.)
- Pure fitting rules in `src/engine/fitting.ts` (Stage 12): `fittingRange` (Stage 07
  sums — photo 2/3/5 s, video 1/3/8 s), `autoSeconds` (sum of default holds capped at
  2:00 — always valid, even when every fixed option is greyed), `lengthOptions` (FR-4
  list with FR-6 shorts at the top for very little footage, FR-5 notes including the
  brief's example copy "That's a lot of clips for N seconds. Try X or remove some."),
  FR-7 rows (fit / reuse / stretch) and FR-8 rows (best / all / a longer length, the
  next enabled one), and `applyChoice` (fitMode rows keep the tapped length; "Try a
  longer length" switches to the next enabled length instead). Labels follow FR-4
  exactly: 30s, **60s**, 1:30, 2:00.
- Flow A wiring in `src/store/appStore.ts`: once a batch's file loop finishes,
  `openLengthSheet` opens the sheet while the analysis phase runs concurrently
  (FR-10); `confirmLength` resolves the waiting build, and `startImport` continues
  only when both the choice and analysis are done (`Promise.all`), then stamps the
  choice onto the Project. A batch with no playable footage skips the sheet (Flow J
  path unchanged).
- `buildSampleProject` accepts the M6 `length` choice and stamps it as
  `Project.targetLength` / `fitMode` (the sample builder carries it from now; M7's
  real builder applies it).
- Config: `length.shortDefaultMaxSeconds: 15` (FR-6 "very little footage" threshold —
  the brief gives no number, so the threshold is ours, DEFAULT),
  `length.defaultFitMode: "best"` (a plain pick keeps the sample project's behaviour;
  FR-7/FR-8 only fix the suggestion defaults), `holds.video.default: 3` (the brief
  gives no video default for Auto's sum of defaults — DEFAULT ours, Stage 16 tunes).

### Tests

- New: `tests/fitting.test.ts` (14) built on the Stage 13 done-when — 2 photos (shorts
  at top, greyed notes, FR-7 rows + applyChoice), 10 mixed (plain FR-4 list, 30s/60s
  enabled, 1:30/2:00 greyed), 80 videos (30s/60s greyed as too much footage, FR-8 rows
  with the longer length, Auto = 2:00) — plus formatLength and edges (1 photo; every
  option greyed keeps Auto and drops FR-8's "longer" row). e2e
  `tests/e2e/length.spec.ts` (2) drives the real sheet: 2 photos → order, enabled
  states, notes, suggestions, Build → editor; 10 mixed → no shorts, 30s/60s enabled,
  1:30/2:00 greyed, plain pick → Build → editor. `tests/config.test.ts` gained the new
  `length`/`holds` keys; every import-flow spec (import, analysis, preview, export,
  music) gained a shared `confirmLength` step in `tests/e2e/fixtures.ts`. **111 unit +
  11 e2e, all passing.**
- The e2e run caught two deviations from the brief on the way: `formatLength` rendered
  60 as "1:00" (FR-4 lists **60s**), and greyed rows used `aria-disabled`, which would
  make Flow B's tap inert (they carry `data-enabled` instead — a greyed row is still
  actionable, it opens the suggestions).

### Notes

- Verification: lint clean, **111/111 unit**, build OK, **e2e 11/11**; sheet captured
  at 414×896 (`Temp/opencode/shots/13-length-{sheet,dropdown,suggestions}.png`).
- Flagged M6 calls: video default hold 3 s, FR-6 threshold 15 s (sum of defaults),
  `defaultFitMode` "best", sample project stamps the choice until M7's builder applies
  it, and the 80-videos done-when is proven at unit level only (e2e covers 2 photos and
  10 mixed).

## [0.6.0] — 2026-12-03 — M5 Music and beats

### Added

- Music drawer (Stage 06 screen 5 / Flow E, reference screenshot 021501): bottom sheet over
  the dimmed editor with the track row (icon, filename, duration), a large BPM readout,
  "N beats · M drops", the beat strip (energy curve + cyan beat markers + red drop
  markers + audition playhead), transport (Play/time), Replace/Remove actions, and the
  upload states — file row, progress with Cancel (Flow J: cancel detaches the track, a
  beat failure keeps the track and shows a drawer toast). (`src/ui/components/MusicDrawer.tsx`.)
- Beat detector (Stage 07) in pure `src/analysis/beats.ts`: streaming `EnergyExtractor`
  (mono downmix → one-pole 150 Hz low-pass → hop mean power, peak-normalised) → onset
  flux with adaptive threshold (median window ×2.5, floor, local maxima, 60 ms refractory)
  → autocorrelation over the 60–200 BPM lag range with **raw sums** (the pair-count bias
  prefers the fundamental octave over its harmonics) → parabolic lag refine → median
  folded-IOI refine → least-squares grid fit ×2 (guards reject >10% jumps) → beats from
  the phase grid; drops = bars rising ≥0.3× the loudest of the previous 4 bars, ≥2 bars
  apart; `energyCurve` = mean-pooled full-band at 25 Hz.
- `BeatMap` contract in `src/engine/types.ts` (Stage 08) + typed
  `getBeatMap`/`putBeatMap` in `src/storage/db.ts`; the map caches beside
  `MediaAnalysis` in the `analysis` store, so detection runs once per track.
- `src/workers/analysis.worker.ts` gains the `analyzeBeats` job (decodes with
  mediabunny `AudioSampleSink`, pure detector on plain data) and `src/analysis/client.ts`
  gains `createBeatRunner` on the shared worker-runner factory.
- Music state in `src/store/appStore.ts`: `musicTrack`/`beatMap`/`musicPhase`/
  `musicFraction` with `uploadMusic`/`cancelMusic`/`removeMusic`; a new import batch
  resets music, a failed replace keeps the old track.
- Tool row in the editor (Stage 06 full row, arriving one milestone early): Music is
  live, the other seven tools toast "arrives in a later milestone" (Help precedent;
  completed through M9).
- Config `beats` block (all DEFAULT, Stage 16 tuning): hop 10 ms, low-pass 150 Hz,
  onset window 1 s ×2.5 with floor 0.01 and 60 ms refractory, 60–200 BPM, ≥4 onsets,
  4 beats/bar, 4 bars back, drop rise 0.3 with ≥2-bar gap, 25 Hz curve, 96 display bars.
- Audio as an import kind: `kindFromFile` classifies mp3/wav/m4a/ogg/aac/flac, the probe
  gains `probeAudio`, the thumbnail step is skipped for audio, and `MediaItem` gets
  `kind: "audio"` — the picker accept list still never shows audio files.

### Tests

- New: `tests/beats.test.ts` (7: 120/90/70 BPM grids land on every kick, drop position,
  energy curve, silence, chunk-boundary determinism) sharing the known-BPM synth +
  WAV encoder in `tests/helpers/kickTrack.ts`; e2e `tests/e2e/music.spec.ts` (2: a
  known-BPM WAV uploads → BPM shown + ≥14 beat markers + BeatMap cached in IndexedDB;
  replace with the 90 BPM drop track → drop marker + audition time advances + Remove
  clears). Fixtures `music-120.wav` (8 s) and `music-90.wav` (12 s, bed steps up at bar
  4) generated locally by `global-setup.ts` (Stage 15). Updated: `tests/config.test.ts`
  (beats `toEqual`), `tests/metadata.test.ts` (audio kinds). **97 unit + 9 e2e, all
  passing.**
- Two detector bugs found and fixed by the known-BPM tests: a kick at t=0 missed (flux
  seed + onset loop now start at 0) and `/(n−lag)` normalisation folding the octave
  (60 BPM beat 120) — reverted to raw sums.

### Notes

- Verification: lint clean, **97/97 unit**, build OK (worker chunk 18.11 kB), **e2e 9/9**;
  drawer captured at 414×896 (`Temp/opencode/shots/12-music-drawer.png`) against reference
  021501 — dark sheet, track row with duration subtitle, marker strip.
- Scope calls for owner sign-off: the full Stage 06 tool row landed with M5 (Music live);
  beat markers live inside the drawer strip (the timeline music row is M9); music is
  audible via the drawer audition — preview/export mixing arrives with M10.
- M5 done-when is the owner's phone test: beats line up audibly on 5 varied tracks; the
  local proof is the known-BPM fixture suite above.

## [0.5.0] — 2026-12-03 — M4 Analysis and auto-trim

### Added

- Post-import analysis phase (FR-9, Stage 05 Flow A step 3): right after a batch
  imports, each video's usable part is found with the Stage 07 rules and written to
  the `analysis` IndexedDB store, so results are never computed twice. The picker's
  progress view gains the phase ("Finding best parts 3 of 6 — file") with a Cancel
  button (Stage 07 progress + cancel) — M6's length sheet becomes the surface this
  waits behind once it exists. (`src/store/appStore.ts`, `src/ui/screens/PickerScreen.tsx`.)
- `src/analysis/` (M4): `visualScore.ts` (Rec.709 gray, Laplacian-variance sharpness,
  mean luma, neighbouring-sample motion), `audioScore.ts` (radix-2 FFT + rolling Hann
  windows → per-bucket dBFS loudness and voice-band 300–3400 Hz energy ratio),
  `scoring.ts` (config-driven 0..1 normalisers + combined window score), `windows.ts`
  (sliding window = slice length, edge-trim, best-first sort with earliest-start tie
  break, non-max suppression at half a window, 1 + 5 alternatives for shuffle),
  `speech.ts` (hangover-merged speech ranges for M10 ducking), `pipeline.ts`
  (cache-first `analyzeBatch` with injected store/runner, `CancelToken`, per-file
  failures that continue — Flow J), `client.ts` (one Comlink worker per batch,
  proxied progress, cancel flag, dispose).
- `src/workers/analysis.worker.ts` (Stage 12 `workers/` entry): reads the OPFS copy
  itself (messages carry ids and plain data only), decodes with mediabunny
  (`VideoSampleSink` → tiny ~144 px OffscreenCanvas frames on the 0.33 s grid;
  `AudioSampleSink` → interleaved f32 PCM), joins both passes on the grid and
  returns a full `MediaAnalysis`. `worker.format: "es"` in `vite.config.ts` so the
  worker's dynamic mediabunny import can code-split.
- `MediaAnalysis` contract in `src/engine/types.ts` (Stage 08): samples hold RAW
  metrics (sharp/luma/motion/loud/speech) so Stage 16 can retune scoring from cache
  without re-decoding; windows sorted best-first; `peaks?` reserved for M10. Typed
  `getAnalysis`/`putAnalysis` in `src/storage/db.ts`.
- The sample project now starts every video at its analysed best window
  (`sourceIn`/`sourceOut`, capped to the 3 s sample slice; head-slice fallback when
  analysis is missing or failed) — `src/engine/sampleProject.ts`. Analysis failures
  are non-blocking: the import completes and the toast adds "Could not analyse: …".
- Config `analysis` block (all DEFAULT, Stage 16 tuning): scoring weights (sum 1),
  `sharpRef`, luma band, motion curve (still/ideal/max), sound dB band + speech
  boost, voice-band/ratio/loud gate/hangover/min-length, `windowAlternatives`,
  `windowOverlapMax`, `fftSize` (power of two), `loudMinDb`.

### Tests

- New: `tests/analysisScoring.test.ts`, `tests/analysisWindows.test.ts`,
  `tests/analysisPipeline.test.ts` (cache hit/miss, window-length change reuses the
  sample array, Flow J, cancel up-front/mid-batch, progress sequence), e2e
  `tests/e2e/analysis.spec.ts` (6 cached records with shape, sorted in-clip windows
  and in-range sample values; analysis-phase Cancel never blocks the import).
  Updated: `tests/config.test.ts` (exact analysis `toEqual` + weight-sum/power-of-two
  checks), `tests/sampleProject.test.ts` (window → trim cases, deterministic with
  analyses). 88 unit + 7 e2e, all passing.

## [0.4.0] — 2026-12-03 — M3 Export

### Added

- Export sheet (Stage 06 screen 8 / Flow I, reference screenshot 223755): white EXPORT
  card over the dimmed editor, then Resolution (720p/1080p), Frame Rate (30/60fps), static
  Format (MP4) and Estimated size rows — owner decisions 2026-12-03: no 4K, MP4 only, the
  white card starts the export. (`src/ui/components/ExportSheet.tsx`.)
- Progress and done panels (no reference exists — owner-approved design): dark panel with
  progress bar + percent + Cancel; then filename `O Studio YYYYMMDD-HHMM.mp4`, size, Save
  (download) and Share — Share renders only when `navigator.canShare` accepts files.
- `src/render/exportSchedule.ts`: pure frame-walk maths — `exportFrameCount` =
  ceil(duration × fps), frame times, bitrate lookup, `estimateExportBytes` and
  `formatBytes` in the reference's "20.2M" style.
- `src/media/codecSupport.ts`: feature detection through mediabunny's `canEncodeVideo`
  (`avc`) and `canEncodeAudio` — AAC preferred, Opus fallback; Flow J message when the
  browser cannot export; the bitrate arrives as an argument (media never imports render).
- `src/audio/offlineMix.ts`: offline mix for export (Stage 10 layer 5) — the original
  sound of every video slot at the export sample rate, following preview's rule that only
  the slot on screen sounds; balance drives the gain, null when muted or silent. Ducking
  and music arrive with M10.
- `src/storage/opfs.ts`: `openOpfsWritable` and `exportRelativePath` (`exports/latest.mp4`,
  overwritten each run) — the encoder streams into OPFS so export memory stays flat.
- `src/render/exportTextures.ts`: export texture provider — photos decode once at
  `config.export.maxPhotoSidePx`, video frames come from mediabunny's sequential
  `VideoSampleSink` (held + lookahead, the consumer closes every sample, `VideoSample.draw`
  applies rotation/flip); `releaseExcept` keeps one clip in steady state and two across a
  crossfade (Stage 10 budget).
- `src/render/exportRenderer.ts`: frame walk → the same `renderFrame` preview uses → 2D
  capture canvas (`preserveDrawingBuffer`) → mediabunny `Output` + `Mp4OutputFormat` +
  `StreamTarget` over the OPFS writer; the mixed AudioBuffer is added before video
  (Mediabunny's packet-buffering rule); `ExportCancelled` releases encoder, stream and
  partial file; per-frame `onProgress`.
- `src/store/exportStore.ts`: phases idle/checking/running/done/error, support check,
  settings with live estimate, progress throttled to one render per percent, cancel flag,
  best-effort wake lock, Save (blob download) and Share (file share sheet).
- `src/store/playerStore.ts`: `pause()` — the preview pauses when the sheet opens.
- Tests: **4 unit** (`tests/exportSchedule.test.ts` — frame counts, every offered
  bitrate, estimate/format edge cases) and **2 Playwright** (`tests/e2e/export.spec.ts`):
  the reference rows, switch to 720p, export → Save downloads a real MP4 whose bytes carry
  `ftyp` + `avc1` + `mp4a` (audio track proven) under the `O Studio YYYYMMDD-HHMM.mp4`
  name; cancel during a 60fps export returns to the sheet.
- E2E fixtures now record an audible 440 Hz sine (AudioContext → MediaStreamDestination,
  Chromium launch arg `--autoplay-policy=no-user-gesture-required`) so the export test can
  assert a real audio track.

### Changed

- `src/render/stage.ts` refactored to `createStage(pool, { width, height, container?,
  preserveDrawingBuffer? })` — one render function shared by preview and export (Stage 10:
  one timeline, one render function); `StageTextureSource` makes `touch` optional (export
  has no LRU).
- `src/config.ts` export section: resolutions [720p, 1080p] (default 1080p), frame rates
  [30, 60] (default 30), video bitrates 8/10/12/16 Mbps, audio 128 kbps at 48 kHz,
  `maxPhotoSidePx` 4096, `revokeUrlDelayMs` 10000 — owner decisions plus FR-29; bitrates
  are DEFAULT for the Stage 16 tune loop. `tests/config.test.ts` updated in step.
- Editor Export button now pauses the preview and opens the sheet (was a "later
  milestone" toast).

### Notes

- Verification: lint clean, **54/54 unit tests**, build OK, **e2e 5/5** (export 36.5 s
  proves a real MP4 with audio; cancel 5.0 s); sheet, progress and done panels captured at
  390×844 and compared against reference 223755 — card position, row pitch, divider
  rhythm and the right-aligned value column match.
- Chunk hygiene holds: the entry chunk carries no mediabunny (it loads lazily for probe,
  codec check and export textures); the export walks frames sequentially with at most two
  open decoders and releases every VideoSample/VideoFrame right after drawing (Stage 10
  memory safety).
- M3 done-when is the owner's phone test: the produced MP4 plays in the gallery with its
  audio, and memory stays flat across a 60-second export.

## [0.3.0] — 2026-12-01 — M2 Render and preview

### Added

- Stage 08 contract `src/engine/types.ts` plus a hand-written sample Project
  (`src/engine/sampleProject.ts`): round-robin video-first slots, video slices capped at
  `config.sample.videoSliceSec` (3 s), photo holds at `config.holds.photo.default` (3 s),
  fade on every slot but the last, deterministic `id: "sample"` — no placeholder Project.
- Presets (`src/presets/`): camera (push-in, photos only), transitions (fade), speed (1×)
  and a registry — pure functions of time, tunables in `src/config.ts` (`presets` section).
- `src/audio/previewGraph.ts`: Web Audio graph; the audio clock is the master clock
  (Stage 09) with a gain ramp on play/pause.
- `src/render/timeline.ts` (pure slot layout from Project), `mediaPool.ts` (≤3 videos,
  pinned LRU, downscaled photo cache, failed-set, serialized loads), `stage.ts`
  (Pixi v8.23.0 canvas: contain-fit × camera zoom, manual render, crossfade).
- `src/render/previewPlayer.ts`: epoch-guarded play/pause/seek, tenths-of-a-second time
  emission, drift re-seek once drift exceeds `config.playback.syncThresholdMs`.
- `src/store/playerStore.ts` and `src/ui/screens/EditorScreen.tsx`: top bar
  (back / help / Export), centred 9:16 canvas, play-pause, current/total time, fullscreen —
  owner-scoped for M2 (timeline, tool row, undo-redo arrive at M9).
- Entry path: import finishes → sample Project built from the imported clips → editor
  opens (M6/M7 replace the sample builder later).

### Changed

- Import toast hoisted from HomeScreen to `App.tsx`, because after an import the landing
  screen is now the editor.
- Editor screen locked to the viewport (`h-dvh` + `min-h-0` preview row): header pinned
  top, controls and time row pinned bottom, preview shrinks between them — owner-reported
  fix; previously `min-h-dvh` let the column grow and the page scrolled.

### Notes

- Verification: lint clean, **50/50 unit tests**, build OK, **e2e 3/3** (import → editor →
  Play advances time → Pause holds); editor captured at 390×844 against reference 223645
  (header top, controls bottom, contained canvas, no scroll).
- Help and Export buttons toast "later milestone" messages until M3.
- Local e2e fixtures are silent, so audible sync proof is the owner's phone test.

## [0.2.1] — 2026-12-01 — pre-M2 correction round (reference-faithful UI)

### Added

- Splash screen (owner-approved addition, not in the brief): gradient + O Studio logo,
  shown on every launch — `config.splash = { durationMs: 1500, fadeMs: 300 }`, mounted as a
  pointer-events-none overlay in `App.tsx` (`src/ui/screens/SplashScreen.tsx`).
- Stage page (reference screenshot 223252, flow position 02): the Video/Photo circle now
  opens a stage overlay over Home (washed white veil) showing the mint NEW pill with its
  dashed + square; NEW opens the file dialog → Recent picker; picker ✕ returns to the stage.
  Drafts list is M11 — the pill only renders for now (honest empty, no fake list).
  (`src/ui/screens/StageOverlay.tsx`.)
- Store screen type extended: `"home" | "stage" | "picker"`; `clearPending()` now returns
  to the stage instead of Home.

### Changed

- Home reworked to the reference layout (contact sheet 01): full-screen peach→corol
  gradient, brand top-left + settings gear, open middle for the future drafts list,
  "CREATE NEW" label, white rounded card with two circle buttons (Video/Photo — owner's
  choice, no Collage since the brief doesn't list it).
- Picker reworked to the reference (contact sheet 03): top "Select media" header removed
  (✕ moved to the bottom bar), filters All/Video/Photo right-aligned (uppercase, active
  red), full-bleed square grid (4 cols → md:5 → lg:6), bottom bar = ✕ | "N selected" |
  mint "+ Add" pill.
- `src/ui/tokens.css`: `--gradient-warm` retuned to 180° peach→coral; `--create-video`
  (pink) / `--create-photo` (red) circle gradients added.

### Notes

- Verification: lint clean, 31/31 unit tests, build OK, e2e 2/2; splash, Home, stage and
  picker captured at 390×844 and compared against the reference screenshots.
- The clip-preview screen (reference 05) is deliberately dropped — owner decision.

## [0.2.0] — 2026-12-01 — M1 Import

### Added

- Import pipeline (Stage 09 step 1): probe → OPFS copy → thumbnail → IndexedDB record,
  one file at a time with per-file progress; a failing file is skipped and reported, the
  batch continues (Flow J).
- `src/media/`: `metadata.ts` (pure helpers), `probe.ts` (mediabunny + exifr, FR-2 capture
  time EXIF → container → lastModified), `thumbnail.ts` (best-effort JPEGs), `importFile.ts`.
- `src/storage/`: `db.ts` (idb stores per Stage 08: projects/media/analysis/thumbnails/settings,
  MediaItem typed), `opfs.ts` (copy/remove under `media/`).
- `src/store/appStore.ts` (zustand): screens, pending selection, import progress/result.
- Home screen (Stage 06): warm gradient header + prominent red circular add button;
  import-result toast. Drafts list remains M11.
- Picker screen (Stage 06): All/Video/Photo tabs, thumbnail grid with tick circles,
  selected count, Add button, progress view with live count.
- `src/config.ts`: thumbnail tunables (widthPx 256, quality 0.85, videoSeekSec 1,
  timeoutMs 5000 — DEFAULT).
- Tests: **30 unit** (config, no-network guard, metadata helpers, EXIF via a real eXIf
  PNG parsed by exifr) and **2 Playwright flow tests** — 20 mixed files (14 PNG + 6 WebM)
  import with progress, IndexedDB + OPFS both hold 20 records, and both survive a reload;
  grid counts, tab filtering and deselect verified.
- Fixtures generated locally by `tests/e2e/global-setup.ts` (nothing downloaded): 14 PNGs
  (one carrying EXIF) + 6 WebMs recorded by Chromium via MediaRecorder.
- Scripts: `bun run e2e` (build + Playwright), Playwright Chromium installed.

### Changed

- mediabunny is lazy-loaded (dynamic import) to keep the app shell light (Stage 10
  budgets): main chunk 351 kB / 96 kB gzip, mediabunny chunk 388 kB / 128 kB gzip.
- `scripts/lib/png.ts`: shared PNG encoder used by the icon generator, fixtures and tests.

### Notes

- Album switcher omitted on web — browsers expose no photo albums (Stage 06 Q8).
- Owner deploys; the agent only builds and verifies locally (M0 decision).

## [0.1.0] — 2026-12-01 — M0 Foundation

### Added

- AGENTS.md (rules for agents, Stage 14).
- docs/brief/00–16: the full frontend brief split by stage (Stage 12 structure).
- src/config.ts: all tunable numbers from the brief, with source comments (Stage 12 convention).
- Design tokens (DEFAULT values from Stage 06): dark editor, light preview, mint/teal primary,
  red circular add button, warm peach/orange header gradient, rounded cards — defined once.
- PWA shell: vite-plugin-pwa manifest + service worker, original generated icons (our own artwork).
- Vitest: `bun run test` — config test (brief numbers) and no-network test (Stage 14 rule 7).
- Shell screen with warm header (honest empty state; features arrive with M1+).

### Changed

- Tailwind CSS 3 → 4 (Stage 11: latest stable at install time, pinned). Tokens now live in
  src/ui/tokens.css (`@theme`); tailwind.config.ts removed (v4 CSS-first config).
- Component tree aligned to Stage 12: shadcn components moved from src/components/ui to
  src/ui/components; screens live in src/ui/screens.
- package.json name: lovable-stack → o-studio.

### Removed

- Google Fonts `@import` in CSS (network call — Stage 14 rule 7). System font stack instead
  (Stage 04 browsers, v1).
- Lovable template leftovers: pages (Index/NotFound), NavLink, App.css, react.svg,
  sitemap.xml, "robots copy.txt", scaffold animations.
- Unused packages not in the Stage 11 stack: @tanstack/react-query, react-router-dom,
  framer-motion, recharts, embla-carousel-react, react-day-picker, date-fns, input-otp, cmdk,
  react-hook-form, @hookform/resolvers, react-resizable-panelss, sonner, next-themes,
  tailwindcss-animate, autoprefixer — plus the shadcn components that depended on them
  (calendar, carousel, command, form, input-otp, sonner, resizable).

### Notes

- Deployment is the owner's step (decided at M0): the agent builds; the owner deploys to the
  chosen host. vercel.json kept for SPA rewrites.
- `bun run test` runs Vitest (Stage 15). Bun's built-in `bun test` runner is intentionally not
  used. `bun run e2e` (Playwright) arrives with M1.

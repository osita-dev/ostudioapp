# Changelog

All notable changes to O Studio, newest first. Format follows Keep a Changelog loosely.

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

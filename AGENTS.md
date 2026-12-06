# O Studio

Rule-based auto video editor in the browser. UI inspired by InShot (reference in docs/reference/inshot, layout only, no branding).

Source of truth: docs/brief/. Read it before changing anything.

Core idea: one Project JSON + one render function used by preview and export.

engine/ is pure TypeScript. Presets are pure functions of time. Randomness is seeded.

All tunable numbers live in src/config.ts.

No AI models, no server, no ads, no watermark, no sign-in.

Build one milestone at a time. Check library docs before use.

---

## Phase 2 — Edit Recipes (current)

Phase 1 (M0–M12) is finished. Its archived rules: `docs/archive/AGENTS.phase1.md`.

- **Second source of truth:** `Addendum/O Studio Edit Recipes Brief (Addendum for OpenCode).md`.
  Its stages (01–13) drive Phase 2 — read the relevant stage before changing anything
  it covers, and follow the stage order: understand first, then build via the plan.
- **One stage at a time** when the owner pastes stages: restate it in your own words and
  list ambiguities before acting. No product code outside a milestone.
- **Milestones:** `docs/brief/phase2-milestones.md` (P2-M1…). One milestone at a time,
  reported at its **done-when** line, then wait for the owner's go-ahead.
- **The first milestone (P2-M1) is an audit, not a build** — report the gaps between the
  addendum and the existing code before changing anything. It starts only when the owner says so.
- **Tags:** CONFIRMED (owner said so), DEFAULT (our proposed starting value), LATER (not now).
- **Everything stays rule-based, seeded and deterministic.** No AI, no cloud, no server.
- **Do not rebuild Phase 1.** Reuse the engine, presets, slots, locks, shuffle and render
  code; extend them. Every milestone keeps the Phase 1 suite green (229 unit / 38 e2e
  baseline), including migration of existing drafts.
- All the original rules above remain in force for Phase 2 (engine/ purity, presets as pure
  functions of time, seeded randomness, tunables in src/config.ts, no network dependencies,
  documentation check before any library use).

## Sound effects (Phase 2 rule)

- Sound files live in `public/sfx/` with a `manifest.json`. Every manifest entry carries:
  **id, file, type, duration, license, source URL, author, date**.
- **Never add a sound file without a manifest entry** (and never an entry without its file).
  A test enforces both directions.
- Default sounds are synthesized deterministically in `src/audio/synth.ts` (pure DSP, no
  files, no network). Real licensed samples **override the synth by id** through the manifest.
- Only royalty-free / openly licensed, modern-sounding assets — source approved by the owner.
  The single allowed `fetch()` in src is same-origin `public/sfx/**` (manifest + its files);
  every other fetch remains forbidden (`tests/no-network.test.ts`).

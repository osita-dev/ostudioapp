# O Studio

Rule-based auto video editor in the browser. UI inspired by InShot (reference in docs/reference/inshot, layout only, no branding).

Source of truth: docs/brief/. Read it before changing anything.

Core idea: one Project JSON + one render function used by preview and export.

engine/ is pure TypeScript. Presets are pure functions of time. Randomness is seeded.

All tunable numbers live in src/config.ts.

No AI models, no server, no ads, no watermark, no sign-in.

Build one milestone at a time (docs/brief/13-implementation-plan.md). Check library docs before use.

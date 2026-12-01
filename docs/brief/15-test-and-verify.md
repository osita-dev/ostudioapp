# Stage 15: Test and verify

## Unit tests (Vitest)

- Determinism: same inputs and seed produce an identical Project.
- Fitting: correct enabled options for 2 photos, 10 mixed files, 80 videos.
- Locks: a locked slot's clip, trim and duration never change across 100 shuffles.
- Order: keep order preserves capture order, random order respects locked positions.
- Presets: output stays within expected ranges over time and starts and ends cleanly.
- Storage: save, load, migrate an old project version.
- Beat detector on known test tracks.

## Flow tests (Playwright)

- Flow A end to end with sample files, Flow B and C, Flow D shuffle and lock, Flow E manual edit and undo, Flow H draft restore.

## Device tests (real mid-range Android phone, then iPhone when ready)

- Import 20 files. Build 30s, 60s and 2:00 edits. Preview stays smooth. Export 1080x1920 at 30 fps finishes, plays in the gallery, and memory stays flat. Screen stays awake. Cancel works.

## Acceptance checklist (launch gate)

- A user can go from plus to a watchable edit without any manual step.
- Shuffle gives visibly different results and locks hold.
- Preview and exported video match in timing, effects and sound.
- No ads, watermark, sign-in prompt, or network request for editing.
- All unsupported cases show a clear message instead of failing silently.

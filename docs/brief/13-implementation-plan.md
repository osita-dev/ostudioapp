# Stage 13: Implementation plan

Build in this order. Each milestone has a "done when" line. Do not start the next milestone until the current one is done.

- **M0 Foundation.** Bun, Vite, React, TypeScript strict, Tailwind, shadcn, design tokens, PWA shell, config file, AGENTS.md, deployed to Cloudflare Pages. Done when: the empty app opens on a real phone from the deployed link and installs.
- **M1 Import.** Plus button, multi-select, probe metadata, capture time, thumbnails, copy to OPFS, records in IndexedDB, picker grid UI. Done when: 20 mixed files import with progress and survive a page reload.
- **M2 Render and preview.** Preset registry, Pixi stage, video pool, audio clock, a hand-written Project JSON plays with sound. Done when: the sample project plays smoothly with correct sync on a phone.
- **M3 Export (early on purpose).** The same hand-written Project exports a real MP4 with audio. Done when: the file plays in a phone gallery and memory stays flat on a 60-second export on a mid-range phone. This is the biggest risk, so it is proven first.
- **M4 Analysis and auto-trim.** Visual and audio scoring, windows, caching. Done when: on real footage the chosen part is usable in most clips and results are cached.
- **M5 Music and beats.** Upload a track, show beat markers, BPM, drops. Done when: beats line up audibly on 5 varied tracks.
- **M6 Fitting and length UI.** Dropdown rules, greyed options, notes, suggestions, short options. Done when: 2 photos, 10 mixed files and 80 videos each give correct enabled options and suggestions.
- **M7 Engine v1.** One complete style (energetic) from files to a built Project, seeded and deterministic. Done when: same inputs and seed always give the same Project, verified by tests.
- **M8 Shuffle, locks, order toggle, second style (cinematic).** Done when: locked slots never change their clip or trim, and shuffle is one undo step.
- **M9 Editor UI.** Editor screen, timeline, trim handles, slot panels with preset dropdowns, tool row, drawers, undo and redo. Done when: every action in Flow E works and is undoable.
- **M10 Sound.** Ducking, balance slider, double-tick mute, transition sound effects, waveform. Done when: preview and export sound the same.
- **M11 Drafts and responsive layout.** Autosave, Home drafts list, mobile, tablet and desktop layout. Done when: closing and reopening restores any project exactly, and the layout adapts at the three sizes.
- **M12 Text motion, extra effects, polish, device testing, launch.** Done when: the acceptance checklist in Stage 15 passes on a real mid-range Android phone.

## Owner note (recorded at M0)

Deployment was removed from M0 at the owner's instruction: "don't deploy, just build — I will do it." The agent builds and verifies locally; the owner deploys and does the real-phone install check.

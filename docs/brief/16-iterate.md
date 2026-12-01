# Stage 16: Iterate

## Tuning loop

Collect real footage sets (party, travel, product, mixed photos). Review auto-trim choices and adjust the weights in config. Review beat snapping and ducking. Add presets in small batches, each with a test.

## Backlog, in rough order

1. More styles and presets (version 2 effects: frame escape, frame break, studio reveal, liquid glass, B-roll overlay).
2. Captions using on-device speech-to-text.
3. Motion graphics and template effects (checklist pop, headline storm, growth curve, phone mockup and so on).
4. Subject-aware effects (greenscreen, paper cutout, orbit, depth blur) using small on-device models.
5. Optional accounts, cross-device drafts and cloud backup.
6. App store wrapper (Capacitor).

## Handoff to the backend plan

This frontend is deliberately client-side only, so the backend is expected to be small. When the owner asks for it, the backend stages will be derived from this document, using these rules:

- Only build what a frontend feature in this brief actually needs.
- Candidate backend jobs, none required for version 1: hosting and headers, optional accounts, optional draft sync (the Project and MediaItem types above are the contract), optional hosted sound-effect and font packs, optional anonymous crash reporting.
- The Project JSON, its version field and its Zod schemas are the stable interface. Any backend must accept and return them unchanged.
- Anything that would break these principles is rejected: no cloud rendering, no AI services, no ads, no tracking.

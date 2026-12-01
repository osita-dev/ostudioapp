# Stage 10: Architecture

## Layers (each only depends on the ones above it in this list)

1. `engine/`: pure TypeScript. No DOM, no browser APIs. Fitting, style resolution, slot building, shuffle, seeded random. Fully unit-tested.
2. `analysis/`: workers for visual scoring, audio scoring, beat detection.
3. `media/`: wrappers around Mediabunny, WebCodecs, EXIF, thumbnails, codec support checks.
4. `render/`: Pixi stage, shaders, preset functions, preview player, export renderer.
5. `audio/`: Web Audio graph for preview, offline mix for export, ducking curves.
6. `store/` and `storage/`: Zustand with Immer history, IndexedDB and OPFS.
7. `ui/`: React screens and shadcn components. The UI never talks to the engine or render code directly except through store actions and a small player interface.

## Key design decisions

- **One timeline, one render function.** The render function takes a Project and a time and draws that frame. Preview calls it during playback, export calls it frame by frame. This is what keeps preview and export identical.
- **Presets are pure functions of time.** A preset takes (timeInSlot, params) and returns numbers (zoom, offset, blur, opacity, colour shift) that feed shaders. Presets are registered by id in a registry, and styles reference them by id.
- **Audio clock is master.** Playback position comes from the Web Audio clock, and video follows it.
- **Video elements for preview, decoded frames for export.** Preview uses a small pool of HTML video elements as Pixi textures. Export uses Mediabunny and WebCodecs to read exact frames.
- **Feature detection first.** On startup, check WebCodecs, OPFS, OffscreenCanvas, Wake Lock and codec support, and show clear messages for anything missing.
- **ffmpeg.wasm is a lazy-loaded rescue** for files that cannot be decoded natively. It never loads unless needed.

## Performance budgets (DEFAULT)

- Preview at about 405x720. UI stays responsive during analysis and export.
- Keep no more than 3 video elements alive at once. Decode one source clip at a time during export. Close every VideoFrame immediately.
- Drop preview resolution automatically if frames are missed repeatedly.

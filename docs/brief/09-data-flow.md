# Stage 09: Data flow

1. **Select files (main thread)** → create MediaItem records, copy files to OPFS, write records and thumbnails to IndexedDB.
2. **Analysis (worker pool)** → for each video, sample frames and audio, write MediaAnalysis. For the uploaded music, write BeatMap. Progress events flow back to the UI.
3. **User picks length** → the fitting module (pure TypeScript) reads MediaItems and analysis, and returns which options are enabled plus the notes and suggestions.
4. **Build** → the engine (pure TypeScript, may run in a worker) takes { media, analysis, beatMap, style, length, fitMode, keepOrder, seed, locks } and returns a Project.
5. **Store** → the Project goes into the Zustand store. Every change goes through Immer so patches are recorded for undo and redo.
6. **Preview** → the render engine reads the Project and the current time and draws frames. Audio graph is built from the same Project.
7. **Edit actions** (change preset, trim, lock, delete, add media, shuffle, change style) → each is one store action producing one history entry. Preset changes re-run only the engine step for that slot.
8. **Autosave** → debounced write of the Project to IndexedDB after each change.
9. **Export** → the export renderer reads the Project, walks every output frame, decodes needed source frames one clip at a time, draws through the same render function, encodes, mixes audio offline, writes the MP4 to OPFS, then offers save or share.

**Worker rules:** talk to workers through Comlink. Messages carry ids and plain data only. Large buffers are transferred, not copied. Every long job reports progress and can be cancelled.

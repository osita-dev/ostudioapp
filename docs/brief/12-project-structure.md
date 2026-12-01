# Stage 12: Project structure

```
o-studio/
  AGENTS.md                     # short rules + pointers to docs (see Stage 14)
  docs/
    brief/                      # this document, split by stage
    reference/inshot/           # the 92 InShot screenshots (layout reference only)
  public/                       # manifest, icons, bundled fonts, sound effects
  src/
    engine/                     # pure TS: fitting, styles, slots, shuffle, seed, config
    analysis/                   # workers: visual, audio, beats
    media/                      # mediabunny wrappers, probe, thumbnails, exif, codec checks
    render/                     # pixi stage, shaders, preset registry, preview, export
    audio/                      # preview graph, offline mix, ducking
    store/                      # zustand, immer history
    storage/                    # idb, opfs, draft migration
    presets/                    # styles, effects, transitions, camera, speed (data + functions)
    ui/                         # screens, components (shadcn), layout, tokens
    workers/                    # worker entry points
    config.ts                   # ALL tunable numbers
    main.tsx
  tests/                        # vitest unit tests, playwright flows
  package.json, vite.config.ts, tsconfig.json, tailwind config
```

## Conventions

- Files in `engine/` must not import from the DOM or from React.
- Every preset has a unit test that checks its output over time.
- Config values are imported from `config.ts`, never hard-coded.
- Scripts: `bun dev`, `bun run build`, `bun test`, `bun run e2e`.

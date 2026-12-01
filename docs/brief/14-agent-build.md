# Stage 14: Agent build

## Rules for OpenCode while building

1. Work on one milestone at a time, exactly as listed in Stage 13. Stop at its done-when line and report.
2. Before using any library, check its current documentation. Do not guess function names.
3. No placeholder or fake implementations. If something can't be done yet, say so.
4. Keep engine/ pure. No DOM, no React, no network.
5. All tunable numbers go in src/config.ts.
6. Never add features that are not in this brief. If you think one is needed, propose it and wait.
7. No network calls, analytics, ads, sign-in, or watermark.
8. Write tests for engine, fitting, presets and storage as you go.
9. Small, readable commits with clear messages. Keep a short docs/CHANGELOG.md.
10. When two parts of the brief seem to conflict, stop and ask.

## AGENTS.md (short version to place at the project root)

```
# O Studio

Rule-based auto video editor in the browser. UI inspired by InShot (reference in docs/reference/inshot, layout only, no branding).

Source of truth: docs/brief/. Read it before changing anything.

Core idea: one Project JSON + one render function used by preview and export.

engine/ is pure TypeScript. Presets are pure functions of time. Randomness is seeded.

All tunable numbers live in src/config.ts.

No AI models, no server, no ads, no watermark, no sign-in.

Build one milestone at a time (docs/brief/13-implementation-plan.md). Check library docs before use.
```

## Prompt template for each milestone

> Read AGENTS.md and the brief. Build M\<number\>: \<name\> only. Follow Stage 13's done-when line. List the files you will create or change first, then implement, then run the tests and report what passed, what you could not verify, and any questions.

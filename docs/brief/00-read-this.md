# 0. Read this first (instructions for OpenCode)

**O Studio: Build Brief for OpenCode (Frontend)**
Stages 01 to 16, frontend first. The backend plan is derived from this document afterwards. December 2026.

This document is the single source of truth for the product. It records a long discussion between the product owner and Claude, from the first idea to the final decisions. Your job is to understand the intention behind it, not only the words.

## How to work with this document

- The owner will paste it one stage at a time. After each stage, reply with (a) a short restatement in your own words, (b) anything ambiguous or contradictory you noticed. Do not write code until Stage 14, and then only for the milestone you are asked to build.
- If something is missing, ask. Do not invent product behavior. If a technical detail is missing (a library's exact API), check that library's current documentation before using it.
- Decisions are tagged CONFIRMED (the owner said so) or DEFAULT (a sensible starting value we proposed; change only if the owner says so).
- Reference material: the folder docs/reference/inshot/ holds 92 screenshots of the InShot mobile app. They are a visual reference for layout only. Do not copy InShot's logo, icons, artwork, wording or brand. Do not copy its ads, watermark, or sign-in prompts.

## Vocabulary (use these words exactly)

- **Intention**: what the user wants, inferred from what they upload and the few choices they make. The system acts on it.
- **Project / Timeline**: one JSON document that fully describes an edit.
- **Slot**: one position on the timeline holding one clip or photo plus its look.
- **Style**: a named bundle of presets (for example cinematic, energetic).
- **Preset**: a saved, named behavior for one slot property (a transition, an effect, a camera move, a speed curve).
- **Seed**: a number that makes the engine's random choices repeatable.
- **Shuffle**: run the engine again with a new seed.
- **Lock**: a per-slot flag that protects that slot's clip and trimmed part from shuffle.
- **Length budget**: the total duration the user picked. Every slot gets a share of it.

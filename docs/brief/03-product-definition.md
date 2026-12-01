# Stage 03: Product definition

**What it is:** an automatic, intention-driven video and photo editor that runs in the browser, phone-first, with a familiar InShot-style interface.

## Principles

1. **Engine first.** Automatic result first, manual control second.
2. **Everything visible, everything changeable.** The system shows what it chose (for example 'Transition: Glitch') and the user can swap any choice from a dropdown.
3. **Safety nets.** Shuffle, locks, per-slot changes, fine-trim, and undo make a wrong automatic choice cheap to fix.
4. **Suggestions with a default.** Wherever the system hits a problem, it offers a few suggestions, and the first one is the default.
5. **Client-side.** All analysis, preview and export run on the user's device. No account is required.
6. **Deterministic.** Seeded randomness only. Same inputs plus same seed equals the same edit.
7. **Phone first, responsive.** Designed for a phone browser, with a layout that adapts to tablet and desktop.

## Out of scope for version 1

- Ads, watermark, sign-in prompts (CONFIRMED out)
- Captions from speech (later, using speech-to-text)
- Motion graphics beyond basic animated text (later)
- Effects that need to know where a person or subject is (greenscreen, paper cutout, orbit, depth blur, Magic Mask style tracking)
- Multimodal AI, cloud rendering, cloud storage, accounts
- A built-in music library (music is uploaded by the user, CONFIRMED)
- Collage mode and other InShot features not mentioned in this brief

## Success looks like

A user selects 10 mixed files, picks a length, and within a short wait watches a coherent, well-paced vertical video that they would actually post, with no manual work, and can fix any part of it in a few taps.

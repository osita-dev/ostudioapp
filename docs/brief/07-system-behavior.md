# Stage 07: System behavior

All numbers below are DEFAULT starting values in one config file, to be tuned on real footage.

## Automatic trimming (rules, no AI)

- Sample a tiny frame (about 144 px wide) every ~0.33 s.
- Score each sample: sharpness (variance of a Laplacian; low is blurry), brightness (average luma; penalize too dark or too bright), motion (difference between neighbouring samples; some is good, none is boring, wild jumps suggest shake), sound (loudness per window and a rough speech check using energy in the voice band).
- Ignore the first and last 1 second of each clip.
- Slide a window the length of the slice needed; keep the window with the highest combined score. Keep the next best windows as alternatives for shuffle.
- Cache results per file so they are never computed twice.

## Beat detection

- Decode the music to mono, compute energy in short windows, find onsets where energy jumps (a low-pass version isolates kicks), estimate BPM by autocorrelation, snap beats to a steady grid, and mark likely drops where energy rises most compared with the preceding bars.
- Output: bpm, beats[], onsets[], drops[], energyCurve[].
- No music: use a style's default tempo grid (energetic 120 BPM, cinematic 70 BPM).

## Length fitting

- Every item has a comfortable minimum and maximum on-screen time. Photo: min 2 s, default 3 s, max 5 s. Video slice: min 1 s, max 8 s.
- Add up minimums and maximums across all items to get the range the footage can fill well. A length option is enabled when it falls inside that range.
- Auto picks the best enabled length near the sum of default holds.

## Building slots

- A style defines pacing: how many beats per slot. Example: energetic cuts every 1 to 2 beats (every beat on drops); cinematic cuts every 4 beats (longer in quiet sections). Cut points snap to the beat grid.
- The number of slots comes from length divided by pacing. Items are placed in capture order.
- More items than slots: keep the highest-scoring items. Fewer: apply the user's chosen option (fit, reuse, stretch).
- The set of items used stays stable across shuffles unless the user changes the length or the fit option.
- Choose each slot's camera move, effect, transition, speed curve and sound effect from the style's allowed lists using the seeded random generator, with extra weight on beats and drops, never repeating the same transition twice in a row, and capping heavy effects to a fraction of slots.
- Photos get a slow push or pull. Shapes that don't fit 9:16 get a blurred fill.

## Style examples

- **Energetic:** fast cuts on every 1 to 2 beats, snap zoom and zoom punch, flash and whip-pan transitions, glitch and camera shake on drops, bright punchy look, whoosh and hit sound effects.
- **Cinematic:** cuts every 4 beats, slow push-ins, slow motion and speed ramps on the strongest moments, fade and dip transitions, film grain, vignette, halation and glow, warm grade, soft risers and impacts.
- A party video shows the difference: the same clips look and move completely differently under each style.

## Shuffle

- A new seed re-runs steps for unlocked slots only. It changes the chosen window inside each clip (using the stored alternatives), speed curve, camera move, effect, transition and sound effect.
- Keep order: clip order unchanged. Random order: clip order is permuted using the seed, with locked slots holding their positions.
- A locked slot keeps its clip, trimmed part and duration. Its effect, transition and camera can change. Its speed preset may only change to one that preserves its duration. DEFAULT
- One shuffle is one undo step.

## Sound behavior

- Ducking: music drops to about 25 percent of its set level when a clip has speech, with a ~150 ms attack and ~500 ms release.
- The balance slider scales music against original audio. The no-original-sound flag mutes every clip's own audio.
- Transition presets place their sound effects at the transition time.

## Time behavior

- Preview runs from an audio clock so picture and sound stay in sync. Effects and transitions are pure functions of time, used identically by preview and export.
- Progress and cancel exist for analysis, building and export. Closing the app mid-build never corrupts a draft.

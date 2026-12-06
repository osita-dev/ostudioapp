# O Studio: Edit Recipes Brief (Addendum for OpenCode)

*Adds the craft layer: video types, edit structure, and energy. Builds on the finished app (M0 to M12). December 2026*

## 0. Read this first (instructions for OpenCode)

The app from the Frontend Brief already exists and works. It builds a correct edit, but the result feels **flat**. It does not carry the energy of a professionally edited video. This addendum adds the missing craft. It **does not replace** the Frontend Brief, and it must reuse the existing engine, presets, slots, locks, shuffle and render code instead of rewriting them.

**Rules (same as before)**

- Paste one stage at a time. After each, restate it and list ambiguities. **No code until Stage 11 (Implementation plan),** and then one milestone at a time.
- **The first milestone (M13) is an audit, not a build.** Compare the existing code with this brief and report the gaps before changing anything.
- Tags: **CONFIRMED** (owner said so), **DEFAULT** (our proposed starting value), **LATER** (not now).
- Everything stays **rule-based, seeded and deterministic.** No AI models, no cloud, no server.
- Every tunable number goes in config. Check library documentation before using any library.

**Vocabulary (new)**

- **Recipe:** the editing grammar of one kind of video (a promo, a party video, a mad edit). Selected by the user as **Video Type.**
- **Flavor:** a variation inside a recipe (for example Clean or Bold).
- **Section:** a part of the video's arc: Hook, Build, Peak, Breathe, Body, Outro.
- **Cut pattern:** the rhythm of cuts inside a section (steady, accelerating, burst, hold-then-hit, drop-cut).
- **Hit:** one effect event placed at a moment: flash, snap zoom, zoom punch, shake, glitch, whip, speed ramp, freeze, text pop.
- **Sound accent:** a short sound effect tied to a hit or a cut (camera shutter, whoosh, impact, riser).
- **Energy:** one 0 to 100 setting, Calm to Hype, that scales how intense the recipe is.

## Stage 01: Idea

A video that tells a story from start to finish is only the skeleton. What makes an edit feel professional is the **detail work** between the start and the end: zooms, fast cuts, flashes of light, animated text, sound effects, and a rhythm where every cut, transition and effect lands with the music.

The owner's examples, which must be kept in spirit:

- **An intro that is a burst of many clips.** Each mini cut lasts a fraction of a second, and **every cut carries the same camera-shutter sound,** cut after cut after cut. Inside one intro there can be zooms, fast cuts, animated text, light flashes and shutter sounds, all together.
- **Music gives the flow.** The cuts, transitions and effects all follow the rhythm of the music.
- **Different videos need different editing.** A promotional video or an advertisement edits very differently from a normal party, a movie-style piece, a news-style piece, or an event highlight. A coverage of a Lagos party must look like a good party video, not like an advertising highlight reel.
- **A Video Type dropdown.** The user picks what kind of video this is. The engine then edits according to that type's rules. Shuffle can still change things randomly, but **it stays inside that type's template.**
- **Mad edits are included:** beat-synced cuts, velocity edits (speed up and slow down on the drop), zoom punches, shakes, flashes, glitch and whip transitions, kinetic typography, slideshows and recaps, colour grading.

In one line: **the app should edit the way an editor who knows the genre would edit.**

## Stage 02: Problem

The current app gets the mechanics right (trim, beats, slots, presets) but treats every video similarly. Likely reasons it feels flat (**OpenCode must verify these in the M13 audit,** because the code is the real evidence):

1. **No arc.** Slots follow a mostly uniform pace instead of a structure with a hook, a build, a peak and an ending.
2. **No contrast.** Energy comes from how much happens, not from the difference between quiet and loud. If everything has an effect, nothing feels big.
3. **Hits have no sound.** Zooms and flashes happen silently. A hit that looks right but has no matching sound feels weak.
4. **Pacing does not change over time.** Real edits accelerate into a peak and release after it.
5. **No genre grammar.** One style list is used for every kind of footage.
6. **Text does not move with the music.**
7. **No control over intensity.** The user cannot say faster, calmer, or less shake without editing slot by slot.

**What we are not changing:** the product principles. It stays browser-only, rule-based, deterministic, with no AI and no server.

## Stage 03: Product definition

**What it adds:** a **Video Type** choice (with **Auto** as the default) and an **Energy** slider. Behind them sits a set of **recipes** that control structure, pacing, hits, sound, text and look.

**Principles**

1. **Energy comes from craft, not randomness:** a clear arc, contrast between quiet and loud, tight sync to the music, and a sound layer. More effects is not more energy.
2. **A recipe is a grammar, not a look.** It defines the sections, the cut rhythm, how often hits happen and which ones, which sounds go with them, and how text behaves.
3. **Shuffle stays inside the recipe.** It changes clip windows, which allowed hits go where, sound variants and text timing. It keeps the section structure, the pacing curve and the recipe's character.
4. **Visible and changeable.** The user sees the Video Type and Energy and can change both at any time. Locks work as before.
5. **Auto still feels like it just knows.** With no choice made, the app picks a recipe from hints in the footage and music.
6. **Honest limits.** Rules cannot understand what is in a video (see Stage 12).

**Out of scope now (LATER):** captions from speech, clean subject cutouts, 3D tracking, face-aware framing, AI highlight detection, long-video-to-shorts splitting, templates that need a script or transcript.

**Success looks like:** the same footage and music produce **clearly different** videos under different Video Types, and a Hype edit gives a viewer the sense of a hook, a build, a drop and a release, with every hit backed by a sound.

## Stage 04: Requirements

**Video Type and Auto**

- **ER-1:** A Video Type dropdown with **Auto** first, then the recipes in Stage 05. It appears on the length sheet and in the editor tool row. **CONFIRMED**
- **ER-2:** Auto chooses a recipe from hints: photos only suggests Slideshow or Recap, fast music with many short clips suggests Hype, one long clip suggests Highlight, calm music suggests Cinematic or Showcase. The choice is shown and changeable. **DEFAULT**
- **ER-3:** Each recipe has two or three **Flavors.** The existing Energetic and Cinematic styles map into flavors where they fit. **DEFAULT**

**Structure and rhythm**

- **ER-4:** Every recipe defines **sections** with share of total length, cut pattern and hit density.
- **ER-5:** Cuts land on beats. The first slot (the hook) is the strongest available clip window or photo.
- **ER-6:** If music has a detected drop, the Peak section starts on it, with a build before it and a release after it.
- **ER-7:** Cut patterns: steady, accelerating, burst, hold-then-hit, drop-cut.

**Hits and sound**

- **ER-8:** Hits: flash, snap zoom, zoom punch, shake, glitch, whip, speed ramp (velocity edit), freeze frame, text pop.
- **ER-9:** A separate **sound effects track.** Every hit and every burst cut may carry a sound accent. Sound effects follow the same ducking and loudness rules so they never drown speech or clip.
- **ER-10:** A **burst** intro: N very short cuts (about 3 to 8 frames each) from different clips, each with the **same shutter sound,** optionally with a white flash per cut. **CONFIRMED**
- **ER-11:** **Velocity edits:** slow motion before a drop, a snap to fast speed on the drop, preserving slot duration.

**Text and end card**

- **ER-12:** Optional **Details** the user can type: title, subtitle or call to action, and an optional logo image. If empty, no text is invented.
- **ER-13:** Kinetic text: words appear on beats. An **end card** can hold the title, call to action and logo.

**Control**

- **ER-14:** An **Energy slider** (Calm to Hype) that scales cut density, hit density, shake and flash strength, speed-ramp depth and text intensity. Default comes from the recipe. **CONFIRMED**
- **ER-15:** Timeline shows **section markers** (Hook, Build, Peak, Breathe, Outro) so the user can see the arc.
- **ER-16:** Everything stays seeded. Same footage, music, recipe, flavor, energy and seed give the same edit.

**Non-functional:** preview and export must match for every hit and sound. Phones must keep smooth preview, so cap simultaneous effects and lower preview quality automatically when needed.

## Stage 05: The recipe catalog

All numbers are **DEFAULT** starting values for config, to be tuned on real footage. Shares are portions of total length.

### Version 1 recipes

**1. Hype / Mad edit (beat-synced).** For hype videos, highlights with attitude, edits meant to hit hard.

- *Sections:* Hook 5% (burst of 4 to 8 flash cuts with shutter sounds), Build 25% (accelerating cuts, 4 then 2 then 1 beats, riser sound, slow motion on the last beat), Peak 50% (cuts every beat, half-beat on strong hits, drop on the first major drop), Breathe 10% (a slower hold, then rebuild), Outro 10% (final hit, title or logo). For lengths of 45 s or more, repeat Build and Peak twice.
- *Hits:* high density, 60 to 80 percent of cuts. Snap zoom, zoom punch, flash on the drop, shake on drops, glitch and whip transitions, velocity edits.
- *Sound:* shutter on burst cuts, whoosh on whips, impact on the drop, riser through the build.
- *Text:* kinetic words on beats, bold and short. *Look:* punchy, high contrast, saturated.
- *Music:* required. With none, use a 128 BPM tempo grid and tell the user it will cut better with a track.
- *Avoid:* long holds, soft fades.

**2. Promo / Ad (product, service, app, event promo).** For selling something clearly.

- *Sections:* Hook 10% (strong visual plus headline), Body 55% (showcase pacing, cut every 2 to 4 beats, a punch on key moments), Proof 20% (a fast mini-montage), Call to action 15% (hold on logo and text, end sting).
- *Hits:* moderate, 25 to 40 percent. Clean zoom, slide and light-flash transitions.
- *Sound:* soft whoosh, click and pop, an end sting. *Text:* headline pop, feature callouts from the user's Details, call to action. *Look:* clean, bright, consistent.
- *Avoid:* glitch overload, heavy shake.

**3. Event Highlight (church programme, sports, graduation, conference).** For capturing what happened.

- *Sections:* Hook 10% (a teaser of the best moments in fast cuts, with title), Body 75% (**capture order,** medium-fast cuts, big moments get slow motion or a punch), Closing 15% (date and title).
- *Hits:* light to moderate, 15 to 30 percent. *Sound:* original audio matters, so music **ducks** under cheers and speech. *Text:* title and date lower-third. *Look:* warm and natural.

**4. Party / Celebration.** For a normal party, a wedding, a birthday, a Lagos party. It should feel like remembering a good time, not like an advertisement.

- *Sections:* Arrival and vibe 20% (smooth, flowing), Celebration 55% (cuts every 2 beats, happy punches on beats, speed ramps on dance moments), Finale 15% (faster, one proper peak), Warm outro 10%.
- *Hits:* light to moderate, 20 to 35 percent. Soft flashes, gentle zoom punches. **No harsh glitch, no heavy shake.**
- *Sound:* light pops and whooshes, crowd sound kept audible. *Text:* optional names or occasion. *Look:* warm, bright, flattering to skin tones.
- *Order:* capture order by default.

**5. Fashion / Lookbook.** For style, outfits and models.

- *Sections:* Hook 10% (a hard cut to the boldest look), Looks 70% (cuts every 2 to 4 beats on strong beats, slow motion on movement, freeze frames, speed ramps), Outro 20%.
- *Hits:* selective. Freeze frames, light flashes, slow drifts. **The camera shutter on each cut suits this recipe.**
- *Text:* minimal and elegant. *Look:* high contrast, slightly desaturated, film grain.

**6. Showcase (product, real estate, place).** For smooth, clear presentation.

- *Sections:* Intro 15% (establishing), Tour 60% (in order, long holds of 3 to 6 s, slow push and pull), Details 15%, End card 10% (price, location or contact from Details).
- *Hits:* very low, 10 percent or less. Dissolves and gentle moves, no flashes. *Sound:* soft ambience and light whooshes. *Look:* clean and bright.

**7. Cinematic / Travel story.** For a movie-like feel.

- *Sections:* Opening 15% (slow), Build 35%, Peak 30% (cuts every 4 to 8 beats), Resolve 20%.
- *Hits:* low to moderate. Slow motion on the strongest moments, sparse speed ramps. Fades and dips.
- *Sound:* risers and soft impacts. *Look:* grain, vignette, halation, warm grade. A title card at the start or end.

**8. Slideshow / Recap / Memories (mostly photos).**

- Photos hold 3 to 4 s with varied gentle motion, cross-dissolves lightly snapped to beats, a date or title, warm look. Hits low. A more energetic flavor uses punch moves.

### LATER recipes

Testimonial or talking head, podcast clip, and captions-led edits (these need speech-to-text), countdown with live text, YouTube intro and outro templates, and long video cut into short clips (needs transcripts or AI).

## Stage 06: Flows and UI changes

Follow the existing look from the prototype (dark editor, mint actions, red add button).

- **Length sheet:** below the length options, add a **Video Type** row (a horizontal list of chips with a one-line description, **Auto** first and selected) and an **Energy** slider (Calm to Hype) that starts at the recipe's default. Both are optional. The user can ignore them and tap Build.
- **Editor tool row:** add **Type** and **Energy**. Type opens a drawer listing recipes with short descriptions and their flavors. Changing it rebuilds all unlocked slots.
- **Sound drawer:** add a **Sound effects** switch and volume.
- **Details sheet:** title, subtitle or call to action, and logo. Optional.
- **Timeline:** thin **section markers** over the slots: Hook, Build, Peak, Breathe, Body, Outro.
- **Shuffle:** re-seeds inside the recipe. A small note near the button: 'Shuffle keeps the Party style'.
- **Microcopy:** 'Auto picked Party for this video. Change it anytime', 'Add music for beat-synced cuts', 'Calm' and 'Hype' at the ends of the slider.

## Stage 07: System behavior

### Arc planner (new, central)

Given the length, recipe, flavor, energy, beat map and analysis, produce a list of **sections** with start, end, cut pattern and hit density.

- Section lengths come from the recipe's share ranges, scaled to total length.
- Energy scales the numbers: higher Energy means shorter cuts, higher hit density and stronger hits. Lower Energy does the opposite.
- For long videos, repeat Build and Peak where the recipe allows.

### Cut patterns

- **Steady:** the same number of beats per cut.
- **Accelerating:** 4, then 2, then 1 beats per cut, ending in a peak.
- **Burst:** many cuts of about 3 to 8 frames each, clips varied, optional flash and shutter on each.
- **Hold-then-hit:** a long hold, then a quick hit on the beat.
- **Drop-cut:** a cut and a hit exactly on the drop.

All cuts snap to the beat grid. With no music, use the recipe's fallback tempo.

### Hook, drop and contrast rules

- **Hook:** the first slot uses the highest-scoring clip window (movement and sharpness) or the best photo, and the first hit lands within about 2 seconds.
- **Drop:** if a drop exists, the Peak starts on it. Before it, run Build with accelerating cuts, a riser, and a slow-motion beat. On the drop, place a flash, an impact sound and a zoom punch. After it, use a release (a breath or a speed snap).
- **No drops detected:** use the strongest energy rises, or fall back to the recipe's section timing.
- **Contrast:** each section has a hit cap, and a minimum share of cuts must have **no** hit so the hits feel big.
- **No repetition:** never the same hit twice in a row, rotate sound variants.

### Hits and sound

- Every hit is a **pure function of time** with an attack and decay (for example, a flash is 2 to 4 frames of white with a fast fade, a shake decays over about 8 frames). Preview and export use the same functions.
- Hits carry a **sound accent** from the recipe's mapping. The sound is placed at the hit time, with small gain and timing variation from the seed.
- Sound effects pass through loudness control so they never clip, and music ducks under original speech as before.
- **Sound assets must be licensed or royalty free.** The owner supplies them or approves a source. Start with a small set: shutter, whoosh, impact, riser, swell, click, pop, sting.

### Velocity edits

Speed-curve presets: slow (about 0.4x) before the drop, a ramp, then fast (about 2x) or normal on the drop, **preserving the slot's duration.** Export uses frame blending, as before.

### Kinetic text and end card

Words come from the user's Details only. Words pop on beats, with animation presets (pop, slide, typewriter). The end card holds title, call to action and logo. If Details are empty, no text is placed.

### Auto type and shuffle

- **Auto** looks at: photo-to-video ratio, clip lengths, clip count, music BPM and energy, and whether clips have speech. It picks the best-fit recipe and shows the reason.
- **Shuffle** re-seeds inside the recipe. Locks behave as before: a locked slot keeps its clip, trim and duration.

## Stage 08: Data model additions

Bump the Project `version` and add a migration. Existing drafts open with recipe set to Auto and defaults.

```ts
type CutPattern = 'steady' | 'accelerating' | 'burst' | 'hold-then-hit' | 'drop-cut';
type HitType = 'flash' | 'snap-zoom' | 'zoom-punch' | 'shake' | 'glitch' | 'whip'
  | 'speed-ramp' | 'freeze' | 'text-pop';
type SectionRole = 'hook' | 'build' | 'peak' | 'breathe' | 'body' | 'outro';

interface SectionRule {
  role: SectionRole;
  share: [number, number];          // fraction of total length
  cutPattern: CutPattern;
  beatsPerCut: [number, number];
  hitDensity: number;               // 0 to 1, fraction of cuts carrying a hit
  repeatOnLong?: boolean;
}

interface HitRule { type: HitType; weight: number; sfxIds: string[]; heavy: boolean }

interface Recipe {
  id: string; label: string; description: string;
  flavors: { id: string; label: string; baseStyleId?: string }[];
  defaultEnergy: number;            // 0 to 100
  musicRequired: boolean;
  fallbackBpm: number;
  keepOrderDefault: boolean;
  sections: SectionRule[];
  hits: HitRule[];
  look: PresetRef[];
  text: { kinetic: boolean; endCard: boolean };
  sound: { sfxEnabled: boolean; crowdLevel: number };
}

interface Section { role: SectionRole; start: number; end: number }
interface Hit { id: string; type: HitType; time: number; duration: number;
  slotId?: string; intensity: number; sfxId?: string }
interface SfxEvent { id: string; sfxId: string; time: number; gain: number }
interface Details { title?: string; subtitle?: string; cta?: string; logoMediaId?: string }

// Additions to Project
//   recipeId: string | 'auto'; flavorId: string; energy: number;
//   sections: Section[]; hits: Hit[]; sfx: SfxEvent[]; details: Details;
// Additions to Slot
//   sectionRole: SectionRole; beatRole: 'accent' | 'hit' | 'drop' | 'fill';
```

Sound effect files are bundled as small audio assets, decoded once and cached.

## Stage 09: Data flow

1. Files, length, Video Type, Energy and optional Details enter the build.
2. If the type is Auto, the **type picker** reads media and music hints and selects a recipe.
3. The **arc planner** produces sections.
4. The **slot builder** fills sections with clips on the beat grid using the section's cut pattern.
5. The **hit planner** places hits on beats by role and density, then attaches sound accents.
6. The **text planner** places kinetic text and the end card from Details.
7. The result is a Project with sections, hits and sfx. Preview and export render it through the same functions, and the audio mixer places sfx and ducks music.
8. Shuffle repeats from step 3 with a new seed for unlocked slots.

## Stage 10: Architecture

- **engine/**: `recipes` (data), `typePicker.ts`, `arc.ts`, `cutPatterns.ts`, `hits.ts`, `textPlan.ts`. Still pure TypeScript with no DOM.
- **presets/**: recipes as data files, new hit presets (flash, punch, shake, glitch, whip, freeze) as pure functions with attack and decay envelopes.
- **render/**: draws hits and kinetic text from the Project. No special code paths for export.
- **audio/**: a **sfx track** placed from `sfx[]`, with gain control, shared by the preview graph and the offline export mix.
- **ui/**: Video Type and Energy controls, Details sheet, section markers.
- **Performance:** cap simultaneous effects, decode sfx once, drop preview quality automatically when frames are missed.

## Stage 11: Implementation plan

One milestone at a time. Each ends with a **done-when** line.

- **M13 Audit.** Read the current code. Report: what exists (styles, presets, slot pacing, sound), what is missing against this brief, and the files you propose to change. No product code. *Done when:* the owner approves the audit.
- **M14 Hit system.** Hit registry as pure functions (flash, snap zoom, zoom punch, shake, glitch, whip, freeze) with envelopes, plus `hits[]` in the Project. *Done when:* each hit renders identically in preview and export, with tests over time.
- **M15 Sound layer.** Sound asset loader, `sfx[]` track, hit-to-sound mapping, loudness control, ducking interaction. *Done when:* a test project plays and exports with every hit sounding, and preview and export sound the same.
- **M16 Arc planner and cut patterns.** Sections, steady, accelerating, burst, hold-then-hit, drop-cut, hook rule, drop alignment, no-repeat and contrast rules. *Done when:* the same inputs and seed give the same plan, and a plan test shows a build, a drop and a release on a track with a known drop.
- **M17 Recipes: Hype and Party first.** The two extremes. *Done when:* the same footage and music produce clearly different videos under these two recipes, which the owner confirms by watching.
- **M18 Remaining v1 recipes.** Promo, Highlight, Fashion, Showcase, Cinematic, Slideshow. *Done when:* each recipe passes its section and density checks and the owner approves each one by watching.
- **M19 Velocity edits.** Speed-ramp presets, slow before the drop, snap on the drop, duration preserved. *Done when:* a Hype edit shows a clean ramp around the drop in preview and export.
- **M20 Kinetic text, Details and end card.** *Done when:* words pop on beats from the user's Details, the end card shows title, call to action and logo, and nothing is invented when Details are empty.
- **M21 UI.** Video Type with Auto, Energy slider, section markers, Sound effects switch, Shuffle-inside-recipe note. *Done when:* every control in Stage 06 works and each action is one undo step.
- **M22 Auto type, tuning and device test.** Auto picker, review on five footage sets across all recipes, tuning, real-phone performance check. *Done when:* the Stage 12 checklist passes on a real mid-range Android phone.

## Stage 12: Test, verify and honest limits

**Automated**

- Determinism: same inputs and seed give an identical Project.
- **Recipe differentiation:** across recipes on the same footage, average cut length, hit density and section shares fall inside each recipe's ranges and differ between recipes.
- Hook within about 2 seconds, Peak aligned to the drop within about 50 ms, a minimum share of cuts with no hit, no repeated hit, every hit that needs a sound has one.
- Preview and export parity for hits, sound and text.
- Locks and undo behave as before.

**Human review (required, rules cannot judge taste)**

- Five footage sets (party, promo, sports or church, fashion, travel) rendered with every recipe. The owner rates each on energy, fit to type and sound. Findings feed config tuning.

**Honest limits**

- Rules can place hits and structure well. They **cannot understand what is in the video,** so they cannot pick the funniest or most meaningful moment. Shuffle, locks and manual trim are the safety net.
- Needing detection of people or objects (clean cutouts, greenscreen, 3D tracking, face-aware framing) stays LATER.
- The mad-edit tools described elsewhere (OpenCode with FFmpeg, Remotion and librosa) use the same ideas: find the beats, cut on them, add effects and text. We do **not** add those tools. Our in-browser equivalents are Web Audio beat detection, the Pixi render pipeline and WebCodecs export, which already exist in the app.
- Sound effects need licensed assets. More simultaneous effects cost phone performance, so test early.

## Stage 13: Iterate and decisions

**Tuning loop.** After each milestone, review real footage, adjust config numbers, and add flavors or hits in small batches, each with a test.

**Decisions for the owner (DEFAULT shown)**

1. **Version 1 recipes:** the eight listed in Stage 05 (**DEFAULT**).
2. **Auto as the default Video Type** (**DEFAULT**).
3. **Existing styles become flavors inside recipes** (**DEFAULT**).
4. **One Energy slider,** not many separate sliders (**DEFAULT**).
5. **Sound effects source:** owner supplies or approves a royalty-free pack before M15.
6. **Build order:** Hype and Party first (M17), because they are the two ends of the range and prove the idea.

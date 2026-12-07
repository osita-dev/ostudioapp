/**
 * All tunable numbers for O Studio live here (Stage 12: config.ts = ALL tunable numbers).
 * Every value is sourced from the brief; the comment gives the stage/requirement it comes from.
 * Values tagged DEFAULT (Stage 04, Stage 07, Stage 10) are starting values to be tuned
 * on real footage during the Stage 16 iterate loop.
 *
 * No other source file may hard-code these numbers.
 */
export const config = {
  /** Canvas: 9:16 portrait, 1080x1920 at 30 fps (FR-24, FR-29 default). */
  canvas: {
    width: 1080,
    height: 1920,
    fps: 30,
    /**
     * Ratios the Canvas drawer offers (FR-24 names 9:16 the default; the
     * brief gives no others, so the short set is ours — flagged, Stage 16
     * tunes nothing here). The dims are the base the export sheet scales:
     * "1080p" means the short side is 1080 (9:16 → 1080×1920, 16:9 →
     * 1920×1080), "720p" scales the same way.
     */
    ratios: [
      { id: "9:16", label: "9:16", width: 1080, height: 1920 },
      { id: "1:1", label: "1:1", width: 1080, height: 1080 },
      { id: "16:9", label: "16:9", width: 1920, height: 1080 },
    ],
    /**
     * FR-24: media that is not the canvas shape sits on a blurred, cover-fit
     * copy of itself. radiusRatio is of the canvas height (preview and export
     * scale together, so both look the same); quality is the BlurFilter
     * pass count (DEFAULT — Stage 16 tunes on a real phone).
     */
    backgroundBlur: { radiusRatio: 0.022, quality: 4 },
  },

  /** Preview renders at about 405x720 for speed (Stage 10 performance budget, DEFAULT). */
  preview: {
    width: 405,
    height: 720,
  },

  /**
   * Export (M3, FR-29): defaults 1080x1920 at 30 fps. The sheet offers the
   * resolutions and frame rates the reference shows (720p/1080p, 30/60 fps;
   * 4K is left out for mid-range phones — owner decision, 2026-12-03). Video
   * bitrates feed both the encoder and the estimated-size row; audio is AAC
   * (Opus fallback) at 128 kbps, 48 kHz. maxPhotoSidePx caps decoded export
   * photos so huge stills cannot blow up export memory (Stage 10), and
   * revokeUrlDelayMs releases the download object URL after Save (a download
   * starts synchronously, so a short delay is safe). Bitrates are DEFAULT —
   * tune in the Stage 16 loop.
   */
  export: {
    defaultWidth: 1080,
    defaultHeight: 1920,
    defaultFps: 30,
    resolutions: [
      { label: "720p", width: 720, height: 1280 },
      { label: "1080p", width: 1080, height: 1920 },
    ],
    fpsOptions: [30, 60],
    videoBitratesBps: {
      "720p30": 8_000_000,
      "720p60": 10_000_000,
      "1080p30": 12_000_000,
      "1080p60": 16_000_000,
    },
    audioBitrateBps: 128_000,
    audioSampleRate: 48000,
    maxPhotoSidePx: 4096,
    revokeUrlDelayMs: 10_000,
  },

  /**
   * Length options in seconds (FR-4: Auto, 30s, 60s, 1:30, 2:00 with 2:00 as maximum).
   * Short options are added at the top of the list when there is very little footage (FR-6).
   * "Auto" is not a number; the engine represents it as 'auto' (see Project.targetLength).
   */
  length: {
    optionsSeconds: [30, 60, 90, 120],
    shortOptionsSeconds: [10, 15],
    maxSeconds: 120,
    /**
     * FR-6: 10s/15s appear at the top when the footage is very little — the
     * brief says "for example two photos" without a number, so this threshold
     * (sum of default holds, DEFAULT) is ours; Stage 16 tunes it.
     */
    shortDefaultMaxSeconds: 15,
    /**
     * The fit mode a plain pick builds with (FR-7/FR-8 only fix the
     * suggestion defaults). "best" keeps the sample project's behaviour.
     */
    defaultFitMode: "best" as const,
  },

  /**
   * Comfortable on-screen time per item type (Stage 07 length fitting, DEFAULT).
   * Photo: min 2s, default 3s, max 5s. Video slice: min 1s, max 8s.
   * The brief gives no video default; DEFAULT 3s (same as a photo hold) so
   * Auto's "sum of default holds" has a value — Stage 16 tunes it.
   */
  holds: {
    photo: { min: 2, default: 3, max: 5 },
    video: { min: 1, default: 3, max: 8 },
  },

  /**
   * Automatic trimming (Stage 07, DEFAULT — every number here is tuned in
   * the Stage 16 loop on real footage): sample a tiny frame (~144 px wide)
   * every ~0.33 s, ignore the first and last 1 s, score each sample, slide a
   * window the length of the slice needed and keep the highest-scoring one
   * plus non-overlapping alternatives for shuffle.
   * - weights: window score = weighted mean(sharp, luma, motion) over the
   *   samples in the window + sound for the window; they sum to 1.
   * - sharpRef: the Laplacian variance that scores 1.0 (log scale).
   * - luma band: full score inside [fullMin, fullMax], falling to 0 at 0/255.
   * - motion: a mean-abs-diff of `ideal` scores 1.0; a still frame scores
   *   `still` ("none is boring"); anything at or past `max` scores 0 (shake).
   * - sound: loudness band in dBFS from floor (silence) to full, plus a
   *   bonus for voice-band energy inside the window (speech is content).
   * - speech: voice band for the rough check, the energy ratio above which a
   *   window counts as speech, the dBFS gate that keeps hiss out, and how
   *   detected windows merge (hangover) and how short a range may be.
   * - windowAlternatives / windowOverlapMax: extra windows shuffle may pick
   *   and how far two kept windows may overlap (half a window by default).
   * - fftSize: analysis FFT length for the voice-band energy check.
   * - loudMinDb: floor the cached loudness is clamped to (-100 = silent).
   */
  analysis: {
    sampleWidthPx: 144,
    sampleIntervalSec: 0.33,
    edgeTrimSec: 1,
    windowAlternatives: 5,
    windowOverlapMax: 0.5,
    weights: { sharp: 0.4, luma: 0.2, motion: 0.2, sound: 0.2 },
    sharpRef: 800,
    luma: { fullMin: 64, fullMax: 192 },
    motion: { ideal: 6, max: 30, still: 0.25 },
    sound: { floorDb: -40, fullDb: -14, speechBoost: 0.35 },
    speech: {
      bandLoHz: 300,
      bandHiHz: 3400,
      ratioMin: 0.25,
      loudFloorDb: -50,
      minSec: 0.4,
      hangoverSec: 0.5,
    },
    fftSize: 2048,
    loudMinDb: -100,
  },

  /**
   * Default tempo grid when there is no music (Stage 07 beat detection):
   * energetic 120 BPM, cinematic 70 BPM.
   */
  defaultBpm: {
    energetic: 120,
    cinematic: 70,
  },

  /**
   * Beat detection (Stage 07, DEFAULT — tuned in the Stage 16 loop on real
   * tracks): decode to mono, energy in short windows, onsets where the
   * low-passed energy jumps (kicks), BPM by autocorrelation, beats snapped
   * to a steady grid, drops where the bar energy rises most.
   * - hopSec: length of the short energy windows.
   * - lowPassHz: one-pole cutoff whose band isolates kicks for onsets; the
   *   low band is the cutoff run through `bandPoles` poles (P2-M7's
   *   steeper band filter — one pole's 6 dB/oct let too much through).
   * - highPassHz: band split for the P2-M7 three-band model (low ≤150 Hz,
   *   mid 150 Hz–highPassHz, high above it).
   * - onsetWindowSec / onsetFactor / onsetFloor: adaptive threshold =
   *   median(flux over the window) × factor, never below the floor
   *   (curves are normalised 0..1 first).
   * - minGapSec: refractory between two onsets (one kick, one onset).
   * - bpm: autocorrelation search range; minOnsets below which the track
   *   counts as having no beats.
   * - beatsPerBar / barsBack / dropMinRise / dropMinGapBars: a drop is a
   *   bar whose mean energy rises over the previous `barsBack` bars by at
   *   least `dropMinRise` of the track's loudest bar, at least
   *   `dropMinGapBars` apart.
   * - curvePointsPerSec: resolution of the stored energyCurve (display).
   * - displayBars: bars drawn in the drawer's beat strip.
   * - onsetMergeSec: two band onsets this close are one transient — the
   *   merged event takes the strongest band's time (P2-M7).
   * - bandWinRatio: when the bands disagree inside one merge window, the
   *   bass band labels the transient if it carries at least this share of
   *   the strongest band's flux. A kick leaks into every band (the mid band
   *   is a bandpass difference, so it rings on the kick's edges), and after
   *   peak-normalising each curve the leakage can tie or beat the bass band
   *   in bass-only material — without this rule kicks there would be
   *   labelled mid and lose Tier 1 (P2-M7, DEFAULT).
   * - tiers: a low-band onset whose flux reaches `t1LowStrength` is Tier 1
   *   (bass hit); any band reaching `t2Strength` is Tier 2; below that it is
   *   Tier 3 (markers only, never a cut). Flux is in normalised-curve units,
   *   so the thresholds hold across tracks (DEFAULT, Stage 16 tunes).
   * - speechGuard: a mid-dominant onset inside sustained voice-band energy
   *   (the `voice` ratio ≥ `voiceRatio` for `sustainSec`, `hangoverSec`
   *   tail) is demoted to Tier 3 — speech must not drive cuts.
   */
  beats: {
    hopSec: 0.01,
    lowPassHz: 150,
    highPassHz: 2000,
    bandPoles: 2,
    onsetWindowSec: 1,
    onsetFactor: 2.5,
    onsetFloor: 0.01,
    minGapSec: 0.06,
    bpm: { min: 60, max: 200 },
    minOnsets: 4,
    beatsPerBar: 4,
    barsBack: 4,
    dropMinRise: 0.3,
    dropMinGapBars: 2,
    curvePointsPerSec: 25,
    displayBars: 96,
    onsetMergeSec: 0.05,
    bandWinRatio: 0.9,
    tiers: { t1LowStrength: 0.12, t2Strength: 0.04 },
    speechGuard: { voiceRatio: 0.5, sustainSec: 0.4, hangoverSec: 0.3 },
  },

  /**
   * The cut-based engine (P2-M7, owner-CONFIRMED model + DEFAULT numbers,
   * Stage 16 tunes): the engine derives cut points from the music and the
   * slots become [cut, next cut). See docs/brief/agreed-adjustments.md.
   * - cutLeadFrames: signed lead of an engine cut onto the onset it follows
   *   (positive = the cut lands this many frames before the hit, so the
   *   change registers as the sound lands; negative = after). Applied to
   *   onset-derived cuts only — never to grid beats, burst cuts or user
   *   drags (P2-M11).
   * - minGapSecAt0 / minGapSecAt100: energy-scaled minimum gap between two
   *   cuts — higher Energy allows closer cuts. Never below
   *   holds.video.min (burst stays the one config-gated exception).
   * - impactMinStrength: in grid-driven sections a bass hit at or above
   *   this flux is an "impact" — it snaps the nearest grid cut (or adds
   *   one when the gap allows).
   * - minRate: the long-gap ladder slows a clip this far to cover its slot;
   *   below that the engine reaches for another clip, then an extreme
   *   slow-down as the last resort (never runs dry).
   */
  cuts: {
    cutLeadFrames: 1,
    minGapSecAt0: 1.4,
    minGapSecAt100: 1,
    impactMinStrength: 0.3,
    minRate: 0.5,
  },

  /**
   * Auto-ducking (Stage 07 sound behavior, DEFAULT):
   * music drops to ~25% of its set level when a clip has speech,
   * with ~150 ms attack and ~500 ms release.
   */
  ducking: {
    level: 0.25,
    attackMs: 150,
    releaseMs: 500,
  },

  /**
   * Memory budgets (Stage 10 performance budgets, DEFAULT):
   * no more than 3 video elements alive at once during preview,
   * decode one source clip at a time during export.
   */
  video: {
    previewPoolSize: 3,
    exportConcurrentClips: 1,
  },

  /**
   * Preview playback (M2). Stage 07: "preview runs from an audio clock";
   * Stage 10: video elements follow that clock. syncThresholdMs = how far a
   * video element may drift before it is re-seeked; loadTimeoutMs = a file
   * that cannot be opened within this long reports an error instead of
   * hanging (Stage 15: clear message, never silent); imageCacheSize = photos
   * kept decoded for preview, downscaled to preview size. DEFAULT, tune in
   * the Stage 16 loop.
   */
  playback: {
    syncThresholdMs: 120,
    loadTimeoutMs: 10000,
    imageCacheSize: 12,
    // P2-M8: preview video elements follow the slot's instantaneous speed
    // (velocity ramps), clamped to the browser-safe range a <video> handles.
    minRate: 1 / 16,
    maxRate: 16,
  },

  /**
   * Hand-written sample project (M2, Stage 13: "a hand-written Project JSON
   * plays with sound"). It keeps playing in the M2 tests; the import path
   * switched to the real builder in M7.
   * maxSlots caps the edit; videoSliceSec is the head slice taken from each
   * clip (inside Stage 07's 1..8 s video range); seed keeps it deterministic.
   */
  sample: {
    maxSlots: 6,
    videoSliceSec: 3,
    seed: 1,
  },

  /**
   * Engine v1 building (M7, Stage 07 "Building slots", DEFAULT — every
   * number is tuned in the Stage 16 loop):
   * - defaultSeed: the seed a batch builds with; same inputs + seed give the
   *   same Project (Stage 13 M7 done-when). Shuffle re-rolls it (M8).
   * - fillTolerance: how far an item's aspect ratio may sit from 9:16 before
   *   the slot takes the blurred fill (Stage 07: "shapes that don't fit 9:16").
   * - beatWeight / dropWeight: multipliers that place heavy effects on beats
   *   and drops — "extra weight on beats and drops".
   * - minStepMs: the Building screen holds each of Flow A's four named steps
   *   at least this long (Stage 05: the screen "shows the building steps" —
   *   real work alone would flash past in milliseconds; the hold also keeps
   *   Cancel reachable). DEFAULT, tuned in Stage 16.
   */
  build: {
    defaultSeed: 1,
    fillTolerance: 0.01,
    beatWeight: 1.5,
    dropWeight: 2,
    minStepMs: 150,
  },

  /**
   * Style registry (M7/M8, Stage 07 "Style examples" + Stage 08 StylePreset).
   * Only numbers live here; the preset ids they govern stay in
   * `engine/styles.ts`. Energetic: fast cuts every 1–2 beats, every beat on
   * drops, heavy effects capped to a fraction of slots (DEFAULT). Cinematic:
   * cuts every 4 beats at 70 BPM (defaultBpm.cinematic), on-drop pacing
   * equal to the normal one, so a drop never pulls the steady 4-beat cut
   * short (DEFAULT, tuned in Stage 16).
   */
  styles: {
    energetic: {
      beatsPerSlotMin: 1,
      beatsPerSlotMax: 2,
      beatsPerSlotOnDrop: 1,
      maxHeavyEffectRatio: 0.3,
    },
    cinematic: {
      beatsPerSlotMin: 4,
      beatsPerSlotMax: 4,
      beatsPerSlotOnDrop: 4,
      maxHeavyEffectRatio: 0.2,
    },
  },

  /**
   * Undo history (M8, Stage 07 "One shuffle is one undo step" + Stage 05
   * Flow E: "Undo and redo are always available"). Each project-changing
   * action pushes one entry; the stack is capped at `limit` entries, oldest
   * dropped first (DEFAULT 50 — enough for a session, bounded memory on a
   * mid-range phone; Stage 16 tunes).
   */
  history: {
    limit: 50,
  },

  /**
   * Timeline (M9, Stage 06 screen 5: "slot thumbnails, a playhead in the
   * middle, trim handles" — Flow E / FR-9 fine-trim, FR-26 manual adjusting).
   * DEFAULT numbers, tuned in the Stage 16 loop:
   * - pxPerSecond: how many pixels one wall-clock second occupies in the
   *   strip; the same scale turns a trim-drag's pixels into seconds and
   *   spaces the ruler.
   * - rulerStepSec: spacing of the ruler's time labels.
   * - dragThresholdPx: movement that turns a slot tap into a reorder drag
   *   (below it the gesture is a tap that opens the slot panel).
   * - longPressMs: how long a touch must be held before the slot lifts for
   *   a reorder on a phone (before that the gesture scrolls the strip).
   * Comfortable trim ranges come from `holds` above — one set of numbers
   * for fitting and for the manual handles.
   */
  timeline: {
    pxPerSecond: 40,
    rulerStepSec: 2,
    dragThresholdPx: 6,
    longPressMs: 350,
  },

  /**
   * Preset fallback parameters (M2, Stage 10: "presets are pure functions of
   * time"): used when a PresetRef carries no params of its own. The zooms
   * frame the photo moves (push-in / pull-out); slowRate and fastRate are the
   * speed curves the M7 style builder picks from (Stage 07, DEFAULT —
   * stretch uses the slower one).
   */
  presets: {
    pushInZoom: 1.12, // photo push-in end scale (Stage 07: photos get a slow push)
    pullOutZoom: 1.12, // photo pull-out start scale (Stage 07: push or pull)
    fadeSec: 0.5, // default crossfade length
    whipSec: 0.18, // whip cross-slot length (P2-M4, Stage 07 whip transitions)
    slowRate: 0.8, // slower speed (stretch / cinematic breathing)
    fastRate: 1.6, // fast montage slices
  },

  /**
   * Velocity edits (P2-M8, addendum "Velocity edits" / ER-11): speed curves
   * around the arc's drop. The brief's own words are "about 0.4x" before the
   * drop and "about 2x or normal on the drop" (DEFAULT: slowRate 0.4,
   * snapRate 2 with snap "fast" — the recipe allowance opts recipes in, none
   * but Hype does). rampTo is the rate the build's ramp reaches by the drop
   * (DEFAULT 1 = normal, so the snap on the drop still reads as a snap);
   * every slot keeps its duration — only which source seconds play changes.
   */
  velocity: {
    enabled: true,
    slowRate: 0.4,
    snapRate: 2,
    snap: "fast" as "fast" | "normal",
    rampTo: 1,
  },

  /**
   * Import thumbnails (M1, DEFAULT): stored small in IndexedDB next to each
   * MediaItem (Stage 08 thumbnailKey). widthPx caps the width; height keeps
   * the aspect ratio. Videos are seeked this many seconds in (clamped to half
   * the clip) to grab a representative frame. A thumbnail must be produced
   * within timeoutMs or the item is recorded without one (best effort).
   */
  thumbnails: {
    widthPx: 256,
    quality: 0.85,
    videoSeekSec: 1,
    timeoutMs: 5000,
  },

  /**
   * Splash screen (owner-approved addition, not in the 17-stage brief):
   * brand on the warm gradient holds for durationMs, then fades out over
   * fadeMs. Shown on every launch (owner spec, 2026-12-01).
   */
  splash: {
    durationMs: 1500,
    fadeMs: 300,
  },

  /**
   * Sound (M10, Stage 06 screen 7 + Stage 07 "Sound behavior"): every
   * tunable of the mix the Sound drawer controls. Both audio paths (preview
   * graph and export's offline mix) read these through audio/mix.ts, which
   * is what keeps preview and export sounding the same (Stage 13 M10).
   * - balanceWithMusic: the balance a freshly attached track starts at
   *   (0 = original only, 1 = music only; 0.5 hears both). The brief does
   *   not state a default — flagged call, DEFAULT, tuned in Stage 16.
   * - defaults: a fresh Project's MixSettings (ducking off by default; the
   *   drawer's auto-ducking switch flips it on). P2-M10 adds the effects
   *   switch (`sfxEnabled`, on — old drafts read the same default through
   *   the draft schema) and `sfxVolume` 0..1 (1 = the shipped sfxGain
   *   level); the drawer's Sound effects controls drive both.
   * - sfxGain: transition sound effects against the master bus (DEFAULT).
   * - peaksPerSec: resolution of the music peaks stored for the waveform row.
   * - waveformRowHeightPx: the timeline's music waveform row.
   * Ducking's level/attack/release numbers live in `ducking` above.
   */
  sound: {
    balanceWithMusic: 0.5,
    defaults: { ducking: false, balance: 0, muteOriginal: false, sfxEnabled: true, sfxVolume: 1 },
    sfxGain: 0.8,
    /**
     * P2-M3: how many seeded variants each synthesised sound ships — every
     * event picks one deterministically from its id+time, so repeats differ
     * ("never the same twice", Stage 03) but preview and export always
     * render the same bytes for the same project.
     */
    sfxVariants: 4,
    peaksPerSec: 25,
    waveformRowHeightPx: 24,
  },

  /**
   * Text (M12, FR-27 "basic animated text (titles)"): everything the text
   * layer and the Text drawer tune. Fonts are system stacks only (no
   * downloads — Stage 10 offline rule). sizeRatio is of the canvas height,
   * so preview and export show the same relative type (FR-30). The timing
   * numbers are the in/out phases every animation preset runs through
   * (DEFAULT — Stage 16 tunes): inSec fades/animates the item in, outSec
   * fades it out so it never pops away, the hold in between is whatever is
   * left of the item's duration.
   */
  text: {
    fonts: [
      { id: "modern", label: "Modern", family: "system-ui, sans-serif", weight: "600" },
      { id: "bold", label: "Bold", family: "system-ui, sans-serif", weight: "800" },
      { id: "serif", label: "Serif", family: "Georgia, 'Times New Roman', serif", weight: "700" },
      { id: "mono", label: "Mono", family: "ui-monospace, 'Courier New', monospace", weight: "600" },
    ],
    colors: ["#ffffff", "#ffe14d", "#000000", "#ff5c7a", "#7af0ff"],
    sizeRatio: 0.055,
    /** Outline width as a fraction of the text size (0 = no outline). */
    strokeRatio: 0.1,
    inSec: 0.45,
    outSec: 0.35,
    defaultDurationSec: 2.5,
    defaults: { animation: "fade-up", fontId: "modern", color: "#ffffff", x: 0.5, y: 0.72 },
    maxItems: 10,
    /** Per-animation preset parameters (all as fractions of the canvas). */
    animations: {
      riseRatio: 0.05, // fade-up travel distance (of height)
      popFrom: 0.6, // pop's starting scale
      popOvershoot: 1.08, // pop's peak before settling at 1
      slideRatio: 0.3, // slide travel (of width)
      typeRevealRatio: 0.6, // share of the duration the typewriter types in
    },

    /**
     * P2-M9 kinetic text (addendum "Kinetic text and end card", ER-13):
     * tunables for engine/textPlan.ts — words from the user's Details pop on
     * the beat grid, the end card holds title/CTA/logo over the outro.
     * Empty Details produce no items at all (that rule lives in the planner,
     * not here). Every number is DEFAULT (Stage 16 tunes).
     * - kinetic: Energy picks the tier — how many beats each word waits
     *   (beatsPerWord) and how long it shows (durationBeats), so high energy
     *   pops a word every beat and low energy types one every 4. `maxWords`
     *   caps what a long title may place; `minStartSec` keeps the first word
     *   out of the hook's opening frames; `position` is the canvas-fraction
     *   spot the words pop at (away from the end card's rows).
     * - endCard: the window the card holds for — the recipe's Outro section
     *   capped to `maxSec`, or the last `fallbackSec` seconds when the plan
     *   has no sections — plus the title/CTA rows (canvas fractions) and the
     *   logo's centred box (height and width as fractions of the canvas).
     */
    kinetic: {
      enabled: true,
      maxWords: 6,
      minStartSec: 0.6,
      position: { x: 0.5, y: 0.72 },
      /** Ascending energy: the LAST tier whose minEnergy the Energy clears. */
      tiers: [
        { minEnergy: 0, beatsPerWord: 4, durationBeats: 3, animation: "typewriter" },
        { minEnergy: 40, beatsPerWord: 2, durationBeats: 2, animation: "slide" },
        { minEnergy: 75, beatsPerWord: 1, durationBeats: 1, animation: "pop" },
      ],
    },
    endCard: {
      enabled: true,
      /** Longest the card may hold when the Outro section runs longer. */
      maxSec: 4,
      /** Card length with no sections to read (fit builds, no recipe arc). */
      fallbackSec: 2.5,
      title: { y: 0.46, animation: "pop" },
      cta: { y: 0.6, animation: "slide" },
      logo: { y: 0.3, heightRatio: 0.14, maxWidthRatio: 0.6 },
    },
  },

  /**
   * Effects (M12, Stage 07 style examples + Stage 07 "effects and
   * transitions are pure functions of time"): the preset parameters the
   * renderer feeds per frame. Every value is DEFAULT, tuned in Stage 16.
   * - shake: displacement amplitude as a fraction of canvas height and
   *   oscillations per second.
   * - glitch: RGB split in UV units and slice displacement, both scaled
   *   by the preset's time curve (heavy — the style cap bounds how many
   *   slots carry it).
   * - grain: NoiseFilter amount (0..1 range per the Pixi docs) with a seed
   *   step per second so preview and export flicker identically.
   * - vignette: darkening strength at the corners (0..1).
   */
  effects: {
    shake: { amplitudeRatio: 0.012, frequency: 14, decay: 4 },
    glitch: { rgbShift: 0.006, sliceShift: 0.05, peaksPerSec: 3, baseLevel: 0.3 },
    grain: { amount: 0.14, seedStep: 17 },
    vignette: { strength: 0.55, innerRadius: 0.45 },
  },

  /**
   * Hits (P2-M2, addendum M14): one-shot envelopes the renderer walks every
   * frame. Each window = fast linear attack + power decay that lands exactly
   * on 0 at `duration`. `peak` is the strongest value an envelope reaches at
   * full intensity (0..1 for flash/glitch, extra scale for the zoom hits);
   * shake mirrors config.effects.shake's vocabulary (fractions of the canvas,
   * oscillations per second). All DEFAULT, tuned in Stage 16.
   */
  hits: {
    flash: { attackSec: 0.03, decay: 1.6 },
    snapZoom: { attackSec: 0.04, decay: 2.2, peak: 0.1 },
    zoomPunch: { attackSec: 0.06, decay: 1.4, peak: 0.18 },
    shake: { attackSec: 0.03, decay: 1.8, amplitudeRatio: 0.03, frequency: 14 },
    glitch: { attackSec: 0.02, decay: 1.2, peak: 1 },
    freeze: {},
    /**
     * Default sound per hit type (P2-M3, addendum M15 hit-to-sound
     * mapping) — every hit carries one even before the hit planner lands;
     * the planner may override per hit via `Hit.sfxId` (P2-M4).
     */
    sfx: {
      flash: "shutter.wav",
      "snap-zoom": "pop.wav",
      "zoom-punch": "hit.wav",
      shake: "click.wav",
      glitch: "click.wav",
      freeze: "swell.wav",
    },
  },

  /**
   * Recipe defaults (P2-M2 scaffolding, grown in P2-M5): the Energy value
   * a fresh project carries until the length sheet's slider lands (P3: 50).
   * `picker` holds the Auto type's hint thresholds (addendum ER-2, DEFAULT):
   *
   * - photoShare: this share of the items being photos -> Slideshow.
   * - oneClipSec: exactly one video at least this long -> Event Highlight.
   * - fastBpm/shortClipSec/shortShare: music at or above fastBpm with this
   *   many short clips -> Hype.
   * - calmBpm: music at or below this -> Cinematic (of ER-2's "Cinematic or
   *   Showcase" pair — Showcase stays a chip pick, DEFAULT).
   * - otherwise -> Party (the microcopy example's default, DEFAULT).
   */
  recipes: {
    defaultEnergy: 50,
    picker: {
      photoShare: 0.8,
      oneClipSec: 30,
      fastBpm: 120,
      calmBpm: 90,
      shortClipSec: 3,
      shortShare: 0.5,
    },
  },

  /**
   * Color-grade looks (P2-M5, addendum Stage 05 "Look"): one steady grade
   * per id, applied by a single GLSL pass in the shared preview/export stage
   * (one render function, Stage 10). Per id: `saturate` multiplies chroma
   * around the luma axis, `contrast` pivots at 0.5, `warmth` biases red over
   * blue (positive = warm), `desaturate` mixes toward grey (0..1). Recipes
   * pick a look; the styles' own look lists are the fallback for projects
   * built without a recipe. All DEFAULT, tuned in Stage 16.
   */
  looks: {
    punchy: { saturate: 1.35, contrast: 1.16, warmth: 0.03, desaturate: 0 }, // Hype
    warm: { saturate: 1.1, contrast: 1.06, warmth: 0.15, desaturate: 0 }, // Party, Slideshow
    clean: { saturate: 1.05, contrast: 1.05, warmth: 0.02, desaturate: 0 }, // Promo, Showcase
    natural: { saturate: 1.06, contrast: 1.03, warmth: 0.08, desaturate: 0 }, // Event Highlight
    filmic: { saturate: 0.94, contrast: 1.12, warmth: 0.1, desaturate: 0.16 }, // Cinematic, Fashion
  },

  /**
   * The planners (P2-M4, addendum Stage 07: arc planner, cut patterns, hook/
   * drop/contrast rules). All DEFAULT, tuned in Stage 16.
   *
   * - arc: `floorSec` is P6's per-section minimum seconds (shares are clamped
   *   to it, then re-normalized to the total); `repeatMinSec` + `repeatExtra`
   *   are the long-video repeat rule (Hype repeats Build+Peak for 45 s or
   *   more; the pair runs twice total = one extra pass — P6 CONFIRMED); the
   *   `energy*` pairs map Energy 0..100 linearly onto cut length (Calm
   *   longer, Hype shorter) and hit density.
   * - cuts: `accelerating` is the 4-then-2-then-1-beats sequence; burst is
   *   the one deliberate off-grid exception (3–8 frames per cut), gated —
   *   when disabled the builder never cuts below config.holds.video.min.
   * - hits: hook window, contrast (minimum share of cuts WITHOUT a hit),
   *   per-type window lengths, and the drop composition (Stage 07: flash +
   *   zoom punch + one impact sound).
   */
  planner: {
    arc: {
      floorSec: 2,
      repeatMinSec: 45,
      repeatExtra: 1,
      energyBeatsAt0: 1.25,
      energyBeatsAt100: 0.75,
      energyDensityAt0: 0.7,
      energyDensityAt100: 1.3,
    },
    cuts: {
      burst: { enabled: true, framesMin: 3, framesMax: 8 },
      acceleratingBeats: [4, 2, 1],
    },
    hits: {
      hookFirstHitSec: 2,
      minNoHitShare: 0.2,
      energyIntensityAt0: 0.6,
      energyIntensityAt100: 1,
      durationSec: {
        flash: 0.12,
        "snap-zoom": 0.3,
        "zoom-punch": 0.4,
        shake: 0.28,
        glitch: 0.2,
        freeze: 0.6,
      },
      drop: { types: ["flash", "zoom-punch"], sfxId: "impact.wav" },
    },
  },

  /**
   * Drafts (M11, Flow H / FR-28): the active project autosaves as a draft on
   * this device. `autosaveMs` is the debounce after the last change before a
   * write; the flush on tab-hide closes the gap when the tab goes away.
   */
  storage: {
    autosaveMs: 800,
  },
} as const;

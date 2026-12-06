/**
 * Transition sound effects (M10, FR-23 + Stage 07 "Sound behavior":
 * "Transition presets place their sound effects at the transition time").
 * The style registry points each transition at one of these files
 * (engine/styles.ts `allowed.sfx`), and both audio paths build their
 * buffer from synthSfx — preview from its AudioContext, export from the
 * OfflineAudioContext — so the same bytes sound the same.
 *
 * The effects are synthesised here instead of shipped as WAVs in public/
 * for two enforced reasons: Stage 14 rule 7 forbids fetch() anywhere in
 * src (tests/no-network.test.ts), and export must decode them offline;
 * a pure DSP module needs neither the network nor binary assets. The
 * synthesis is deterministic — mulberry32 with fixed seeds — so a given
 * file + sample rate always yields identical PCM (Stage 14 rule 8:
 * unit-testable pure functions).
 *
 * Every length and envelope time comes from this file's SOUND table, which
 * documents its own numbers (Stage 14 rule 5 keeps tunables in config; SFX
 * durations are shape-defining constants of the assets themselves, like a
 * waveform's period, and are asserted in tests/synth.test.ts).
 */

/** Which sound file each id maps to, and its length in seconds. */
const SOUND: Record<string, { seconds: number; seed: number; synth: (n: number, sampleRate: number, rand: () => number) => Float32Array<ArrayBuffer> }> = {
  "whoosh.wav": { seconds: 0.5, seed: 0x51f0, synth: whoosh },
  "hit.wav": { seconds: 0.25, seed: 0x4177, synth: hit },
  "riser.wav": { seconds: 0.9, seed: 0x215e, synth: riser },
  "impact.wav": { seconds: 0.7, seed: 0x13a9, synth: impact },
  // P2-M3 (addendum M15): the five accent sounds for the hit system —
  // modern, bright and short, no retro character anywhere in them.
  "shutter.wav": { seconds: 0.08, seed: 0x7a11, synth: shutter },
  "click.wav": { seconds: 0.05, seed: 0x3c1c, synth: click },
  "pop.wav": { seconds: 0.15, seed: 0x90b2, synth: pop },
  "swell.wav": { seconds: 0.8, seed: 0x2f6d, synth: swell },
  "sting.wav": { seconds: 0.6, seed: 0x4e55, synth: sting },
};

/** Every sound file the styles may reference (tests assert styles ⊆ this). */
export const SFX_FILES: readonly string[] = Object.keys(SOUND);

/** True when `file` names a synthesised transition effect. */
export function isSfxFile(file: string): boolean {
  return Object.prototype.hasOwnProperty.call(SOUND, file);
}

/** Length in seconds of one effect (0 when unknown). */
export function sfxSeconds(file: string): number {
  return SOUND[file]?.seconds ?? 0;
}

/**
 * Render one effect as mono PCM in [-1, 1]. Returns null for unknown ids
 * (a style may reference a file a later milestone ships — the caller just
 * places nothing rather than failing an export).
 *
 * P2-M3 `variant`: a seeded spin of the same effect (0 = the base render).
 * The variant only shifts the noise seed and a small per-variant pitch
 * wobble, so the shape stays recognisable while repeats differ — Stage 03
 * "shuffle … sound variants", and "never the same twice". Deterministic:
 * file + sampleRate + variant always yields identical bytes, which is what
 * keeps preview and export sounding the same.
 */
export function synthSfx(file: string, sampleRate: number, variant = 0): Float32Array<ArrayBuffer> | null {
  const spec = SOUND[file];
  if (!spec || sampleRate <= 0) return null;
  const n = Math.max(1, Math.ceil(spec.seconds * sampleRate));
  const seed = (spec.seed + variant * 0x6d2b79f5) >>> 0;
  const rand = mulberry32(seed);
  return spec.synth(n, sampleRate, rand);
}

/** Deterministic PRNG (same algorithm as engine/random). */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Normalise to a fixed peak so every effect sits at the same loudness. */
function normalise(data: Float32Array<ArrayBuffer>, peak = 0.9): Float32Array<ArrayBuffer> {
  let max = 0;
  for (let i = 0; i < data.length; i += 1) {
    const abs = Math.abs(data[i] as number);
    if (abs > max) max = abs;
  }
  if (max < 1e-9) return data;
  const scale = peak / max;
  for (let i = 0; i < data.length; i += 1) data[i] = (data[i] as number) * scale;
  return data;
}

/** White noise from a fixed seed. */
function noise(n: number, rand: () => number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(n);
  for (let i = 0; i < n; i += 1) out[i] = rand() * 2 - 1;
  return out;
}

/** One-pole low-pass with a fixed cutoff. */
function lowpass(input: Float32Array<ArrayBuffer>, sampleRate: number, cutoff: number): Float32Array<ArrayBuffer> {
  const k = 1 - Math.exp((-2 * Math.PI * cutoff) / sampleRate);
  const out = new Float32Array(input.length);
  let y = 0;
  for (let i = 0; i < input.length; i += 1) {
    y += k * ((input[i] as number) - y);
    out[i] = y;
  }
  return out;
}

/** One-pole low-pass whose cutoff follows `cutoffAt(i)` — a filter sweep. */
function sweepLowpass(
  input: Float32Array<ArrayBuffer>,
  sampleRate: number,
  cutoffAt: (i: number) => number,
): Float32Array<ArrayBuffer> {
  const out = new Float32Array(input.length);
  let y = 0;
  for (let i = 0; i < input.length; i += 1) {
    const k = 1 - Math.exp((-2 * Math.PI * cutoffAt(i)) / sampleRate);
    y += k * ((input[i] as number) - y);
    out[i] = y;
  }
  return out;
}

/** A bell-shaped window peaking mid-effect (the whoosh's swell). */
function bell(i: number, n: number, shape = 1.5): number {
  const x = n <= 1 ? 0 : i / (n - 1);
  return Math.pow(Math.sin(Math.PI * x), shape);
}

/** Whoosh: noise through a rising-then-falling filter with a bell swell. */
function whoosh(n: number, sampleRate: number, rand: () => number): Float32Array<ArrayBuffer> {
  const src = noise(n, rand);
  const filtered = sweepLowpass(src, sampleRate, (i) => {
    const x = n <= 1 ? 0 : i / (n - 1);
    // 400 Hz → 3.5 kHz at the middle → 700 Hz on the way out.
    const up = Math.sin(Math.PI * x);
    return 400 + 3100 * up * up;
  });
  const out = new Float32Array(n);
  let prev = 0;
  for (let i = 0; i < n; i += 1) {
    const current = filtered[i] as number;
    // A differentiated low-pass becomes a band-pass — air, not rumble.
    out[i] = (current - prev) * 2.5 * bell(i, n, 1.3);
    prev = current;
  }
  return normalise(out);
}

/** Hit: a short low thump with a click on the front (snap-zoom punches). */
function hit(n: number, sampleRate: number, rand: () => number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(n);
  const clickSamples = Math.min(n, Math.ceil(0.008 * sampleRate));
  const click = noise(clickSamples, rand);
  let phase = 0;
  for (let i = 0; i < n; i += 1) {
    const t = i / sampleRate;
    // 100 → 60 Hz inside 40 ms: a thump that lands, not a beep.
    const freq = 60 + 40 * Math.exp(-t / 0.015);
    phase += (2 * Math.PI * freq) / sampleRate;
    const body = Math.sin(phase) * Math.exp(-t / 0.05);
    const clickPart = i < clickSamples ? (click[i] as number) * Math.exp(-t / 0.003) * 0.6 : 0;
    out[i] = body + clickPart;
  }
  return normalise(out);
}

/** Riser: noise and tone sweeping upward under a growing envelope. */
function riser(n: number, sampleRate: number, rand: () => number): Float32Array<ArrayBuffer> {
  const src = noise(n, rand);
  const swept = sweepLowpass(src, sampleRate, (i) => {
    const x = n <= 1 ? 1 : i / (n - 1);
    return 250 + 4750 * x * x;
  });
  const out = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i += 1) {
    const x = n <= 1 ? 1 : i / (n - 1);
    phase += (2 * Math.PI * (180 + 540 * x)) / sampleRate;
    const env = x * x;
    const tone = Math.sin(phase) * 0.45;
    const tail = i > n - Math.ceil(0.01 * sampleRate) ? 0 : 1; // cut clean
    out[i] = ((swept[i] as number) * 1.6 + tone) * env * tail;
  }
  return normalise(out);
}

/** Impact: a deep downward sweep with a noise thump (cinematic landings). */
function impact(n: number, sampleRate: number, rand: () => number): Float32Array<ArrayBuffer> {
  const thump = lowpass(noise(n, rand), sampleRate, 250);
  const out = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i += 1) {
    const t = i / sampleRate;
    const freq = 38 + 32 * Math.exp(-t / 0.08); // 70 → 38 Hz
    phase += (2 * Math.PI * freq) / sampleRate;
    const body = Math.sin(phase) * Math.exp(-t / 0.18);
    const noiseHit = (thump[i] as number) * Math.exp(-t / 0.06) * 2;
    const tail = i > n - Math.ceil(0.02 * sampleRate) ? 1 - (i - (n - Math.ceil(0.02 * sampleRate))) / Math.ceil(0.02 * sampleRate) : 1;
    out[i] = (body + noiseHit) * tail;
  }
  return normalise(out);
}

/**
 * P2-M3 accent sounds (addendum M15). All five are built from the same
 * vocabulary as the module above — seeded noise, one-pole filters, phase
 * accumulators and exponential envelopes — so they are as deterministic
 * as the Phase 1 set and read the same way in tests.
 */

/** Shutter: two crisp curtain clicks 28 ms apart with a soft body knock. */
function shutter(n: number, sampleRate: number, rand: () => number): Float32Array<ArrayBuffer> {
  const src = noise(n, rand);
  const gap = Math.floor(0.028 * sampleRate);
  const out = new Float32Array(n);
  let phase = 0;
  let prev = 0;
  for (let i = 0; i < n; i += 1) {
    const t = i / sampleRate;
    // Differentiated noise = high-pass: bright mechanical edges.
    const hp = (src[i] as number) - prev;
    prev = src[i] as number;
    const first = Math.exp(-t / 0.004);
    const second = i >= gap ? Math.exp(-((t - gap / sampleRate) / 0.006)) : 0;
    // A small low body under the first click so it lands, not ticks.
    const freq = 140 + 90 * Math.exp(-t / 0.01);
    phase += (2 * Math.PI * freq) / sampleRate;
    const body = Math.sin(phase) * Math.exp(-t / 0.02) * 0.5;
    out[i] = hp * (first + 0.7 * second) + body;
  }
  return normalise(out);
}

/** Click: one bright transient — a high-passed snap over a 2.2 kHz blip. */
function click(n: number, sampleRate: number, rand: () => number): Float32Array<ArrayBuffer> {
  const src = noise(n, rand);
  const out = new Float32Array(n);
  let phase = 0;
  let prev = 0;
  for (let i = 0; i < n; i += 1) {
    const t = i / sampleRate;
    const hp = (src[i] as number) - prev;
    prev = src[i] as number;
    phase += (2 * Math.PI * 2200) / sampleRate;
    out[i] = hp * Math.exp(-t / 0.005) * 0.9 + Math.sin(phase) * Math.exp(-t / 0.012) * 0.45;
  }
  return normalise(out);
}

/** Pop: a rounded pitched blip that drops 900 → 320 Hz (text pops, taps). */
function pop(n: number, sampleRate: number, rand: () => number): Float32Array<ArrayBuffer> {
  const src = noise(n, rand);
  // Per-variant wobble: one seeded draw shifts the whole pitch slightly.
  const tilt = 1 + (rand() - 0.5) * 0.08;
  const out = new Float32Array(n);
  const attack = Math.max(1, Math.ceil(0.006 * sampleRate));
  const burst = Math.max(1, Math.ceil(0.002 * sampleRate));
  let phase = 0;
  for (let i = 0; i < n; i += 1) {
    const t = i / sampleRate;
    const freq = (320 + 580 * Math.exp(-t / 0.04)) * tilt;
    phase += (2 * Math.PI * freq) / sampleRate;
    const env = Math.min(i / attack, 1) * Math.exp(-t / 0.05);
    const tick = i < burst ? (src[i] as number) * 0.3 * Math.exp(-t / 0.002) : 0;
    out[i] = Math.sin(phase) * env + tick;
  }
  return normalise(out);
}

/** Swell: filtered noise rising into a hard cut — the suck before a hit. */
function swell(n: number, sampleRate: number, rand: () => number): Float32Array<ArrayBuffer> {
  const src = noise(n, rand);
  const swept = sweepLowpass(src, sampleRate, (i) => {
    const x = n <= 1 ? 1 : i / (n - 1);
    return 700 + 2400 * x * x;
  });
  const out = new Float32Array(n);
  const cut = Math.ceil(0.01 * sampleRate);
  for (let i = 0; i < n; i += 1) {
    const x = n <= 1 ? 1 : i / (n - 1);
    const env = Math.pow(x, 2.5); // grows into the end
    const tail = i > n - cut ? Math.max(0, (n - i) / cut) : 1; // cut clean
    out[i] = (swept[i] as number) * 1.5 * env * tail;
  }
  return normalise(out);
}

/** Sting: a short open stab (root + fifth + octave) with a transient front. */
function sting(n: number, sampleRate: number, rand: () => number): Float32Array<ArrayBuffer> {
  const tick = noise(Math.max(1, Math.ceil(0.006 * sampleRate)), rand);
  // Per-variant detune: one seeded draw nudges the whole chord.
  const tilt = 1 + (rand() - 0.5) * 0.05;
  const out = new Float32Array(n);
  let p1 = 0;
  let p2 = 0;
  let p3 = 0;
  for (let i = 0; i < n; i += 1) {
    const t = i / sampleRate;
    const env = Math.min(t / 0.004, 1) * Math.exp(-t / 0.18);
    p1 += (2 * Math.PI * 196 * tilt) / sampleRate;
    p2 += (2 * Math.PI * 294 * tilt) / sampleRate;
    p3 += (2 * Math.PI * 392 * tilt) / sampleRate;
    const body = Math.sin(p1) * 0.5 + Math.sin(p2) * 0.35 + Math.sin(p3) * 0.25;
    const front = i < tick.length ? (tick[i] as number) * 0.3 * Math.exp(-t / 0.004) : 0;
    out[i] = body * env + front;
  }
  return normalise(out);
}

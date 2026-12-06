/**
 * Known-BPM test-track synthesis shared by the beat-detector unit tests and
 * the e2e fixture writer (Stage 15: "Beat detector on known test tracks").
 * Everything is generated locally — nothing is downloaded (Stage 14 rule 7).
 */
export const SAMPLE_RATE = 44100;

export interface KickTrackOptions {
  bpm: number;
  seconds: number;
  /** Sustained noise-bed amplitude; a step in it models a drop. */
  bed?: (t: number) => number;
}

/** Kicks (60 ms decaying 80 Hz bursts) exactly on a `bpm` grid. */
export function synthesizeKicks({ bpm, seconds, bed }: KickTrackOptions): Float32Array {
  const frames = Math.round(seconds * SAMPLE_RATE);
  const data = new Float32Array(frames);
  const period = 60 / bpm;
  const kickStarts: number[] = [];
  for (let k = 0; k * period < seconds; k++) kickStarts.push(k * period);
  const bedAt = bed ?? (() => 0.01);

  // xorshift: deterministic broadband bed, no external random source.
  let state = 0x9e3779b9;
  const noise = () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return ((state >>> 0) / 4294967296) * 2 - 1;
  };

  let kickIndex = 0;
  for (let i = 0; i < frames; i++) {
    const t = i / SAMPLE_RATE;
    while (kickIndex < kickStarts.length && t >= kickStarts[kickIndex] + 0.12) kickIndex++;
    let sample = bedAt(t) * noise();
    if (kickIndex < kickStarts.length && t >= kickStarts[kickIndex]) {
      const dt = t - kickStarts[kickIndex];
      sample += Math.exp(-dt / 0.06) * Math.sin(2 * Math.PI * 80 * dt);
    }
    data[i] = Math.max(-1, Math.min(1, sample));
  }
  return data;
}

/**
 * P2-M7 fixture (agreed-adjustments §2): richer synthetic percussion for the
 * cut-engine tests — kicks on a `bpm` grid over a quiet bed, optional hats
 * (high-band ticks) on the offbeats, an optional **known three-hit drop**
 * (three emphasized bass hits at the given times, well over the min gap) and
 * an optional speech segment (sustained mid-band syllable bursts, so the
 * voice guard sees sustained mid/full dominance). All deterministic: one
 * xorshift stream, no external randomness.
 */
export interface PercussionOptions {
  bpm: number;
  seconds: number;
  /** Emphasized bass hits (the three-hit drop); spaced ≥ min gap for tests. */
  threeHitDrop?: readonly [number, number, number];
  /** Add quiet high-band hat ticks on every offbeat. */
  hats?: boolean;
  /** Sustained mid-band "speech" bursts in this window. */
  speech?: { from: number; to: number };
}

export function synthesizePercussion(options: PercussionOptions): Float32Array {
  const { bpm, seconds, threeHitDrop, hats, speech } = options;
  const frames = Math.round(seconds * SAMPLE_RATE);
  const data = new Float32Array(frames);
  const period = 60 / bpm;
  const dropTimes = threeHitDrop ?? [];

  // xorshift: one deterministic broadband stream, as in synthesizeKicks.
  let state = 0x9e3779b9;
  const noise = () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return ((state >>> 0) / 4294967296) * 2 - 1;
  };

  for (let i = 0; i < frames; i++) {
    const t = i / SAMPLE_RATE;
    let sample = 0.01 * noise();

    // Regular kicks (80 Hz bursts, 0.5 amplitude so the emphasis below
    // clearly outranks them on the peak-normalised bass curve).
    const kickIndex = Math.floor(t / period);
    const kickStart = kickIndex * period;
    if (t >= kickStart && t < kickStart + 0.12) {
      const dt = t - kickStart;
      const emphasized = dropTimes.some((hit) => Math.abs(hit - kickStart) < 1e-6);
      const amp = emphasized ? 1 : 0.5;
      sample += amp * Math.exp(-dt / 0.06) * Math.sin(2 * Math.PI * 80 * dt);
    }

    // Three-hit drop: extra-low emphasis exactly at the listed times (they
    // may sit between grid kicks — the engine must land a cut on each).
    for (const hit of dropTimes) {
      const dt = t - hit;
      if (dt >= 0 && dt < 0.14) {
        sample += Math.exp(-dt / 0.07) * Math.sin(2 * Math.PI * 60 * dt);
      }
    }

    // Hats: 4 kHz ticks on the offbeat (odd half-beats), quiet.
    if (hats) {
      const half = period / 2;
      const k = Math.floor(t / half);
      const hatStart = k * half;
      const offbeat = k % 2 === 1;
      if (offbeat && t >= hatStart && t < hatStart + 0.03) {
        const dt = t - hatStart;
        sample += 0.2 * Math.exp(-dt / 0.01) * Math.sin(2 * Math.PI * 4000 * dt);
      }
    }

    // Speech: a continuous mid-band (700 Hz) voice with syllable swells every
    // 0.25 s inside the window. Continuous (never silent) so the mid/full
    // ratio stays voice-dominant for the guard's sustain; the swells are real
    // mid onsets for it to demote.
    if (speech && t >= speech.from && t < speech.to) {
      const local = t - speech.from;
      const syllable = local % 0.25;
      const swell = syllable < 0.18
        ? Math.min(1, syllable / 0.02) * Math.min(1, (0.18 - syllable) / 0.03)
        : 0;
      sample += (0.18 + 0.27 * swell) * Math.sin(2 * Math.PI * 700 * t);
    }

    data[i] = Math.max(-1, Math.min(1, sample));
  }
  return data;
}

/** 16-bit PCM mono RIFF/WAVE — decodeAudioData and mediabunny both read it. */
export function encodeWav(samples: Float32Array, sampleRate: number): Buffer {
  const dataBytes = samples.length * 2;
  const buffer = Buffer.alloc(44 + dataBytes);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + dataBytes, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16); // PCM fmt chunk size
  buffer.writeUInt16LE(1, 20); // format: PCM
  buffer.writeUInt16LE(1, 22); // channels: mono
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28); // byte rate
  buffer.writeUInt16LE(2, 32); // block align
  buffer.writeUInt16LE(16, 34); // bits per sample
  buffer.write("data", 36);
  buffer.writeUInt32LE(dataBytes, 40);
  for (let i = 0; i < samples.length; i++) {
    const sample = Math.max(-1, Math.min(1, samples[i]));
    buffer.writeInt16LE(Math.round(sample * 32767), 44 + i * 2);
  }
  return buffer;
}

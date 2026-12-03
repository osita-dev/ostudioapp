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

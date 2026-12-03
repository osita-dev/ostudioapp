/**
 * Audio scoring (M4, Stage 07): loudness and the rough speech check
 * ("energy in the voice band") computed from raw PCM in buckets on the
 * sample grid. Pure maths over typed arrays — workers have no AudioContext,
 * so nothing here touches Web Audio; the worker feeds decoded chunks in.
 */
import { config } from "@/config";

/** Loudness + voice-band ratio of one bucket on the sample grid. */
export interface BucketScore {
  /** RMS loudness in dBFS, clamped to config.analysis.loudMinDb..0. */
  loud: number;
  /** Voice-band energy as a fraction of total energy, 0..1. */
  speech: number;
}

/**
 * In-place iterative radix-2 FFT. `re`/`im` must be the same power-of-two
 * length and are overwritten with the spectrum (unnormalised).
 */
export function fft(re: Float32Array, im: Float32Array): void {
  const n = re.length;
  if (n < 2 || (n & (n - 1)) !== 0) throw new Error("fft length must be a power of two");

  // Bit-reversal permutation.
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
  }

  // Danielson–Lanczos with trig recurrence.
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wRe = Math.cos(ang);
    const wIm = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let curRe = 1;
      let curIm = 0;
      const half = len >> 1;
      for (let k = 0; k < half; k++) {
        const uRe = re[i + k];
        const uIm = im[i + k];
        const xRe = re[i + k + half];
        const xIm = im[i + k + half];
        const vRe = xRe * curRe - xIm * curIm;
        const vIm = xRe * curIm + xIm * curRe;
        re[i + k] = uRe + vRe;
        im[i + k] = uIm + vIm;
        re[i + k + half] = uRe - vRe;
        im[i + k + half] = uIm - vIm;
        const nextRe = curRe * wRe - curIm * wIm;
        curIm = curRe * wIm + curIm * wRe;
        curRe = nextRe;
      }
    }
  }
}

interface BucketAccum {
  sumSq: number;
  frames: number;
  /** Averaged power spectrum (fftSize / 2 + 1 bins), created on the first FFT. */
  power: Float32Array | null;
  windows: number;
}

/**
 * Accumulates decoded audio into buckets aligned with the analysis sample
 * grid: per-bucket RMS loudness, plus an averaged FFT power spectrum that
 * the voice-band ratio is read from. Chunks arrive in playback order; the
 * rolling FFT window follows the stream, so memory stays at one window plus
 * one small spectrum per bucket however long the clip is (Stage 10).
 */
export class AudioBucketScorer {
  private readonly intervalSec: number;
  private readonly fftSize: number;
  private readonly hann: Float32Array;
  private readonly buckets = new Map<number, BucketAccum>();
  /** Rolling window straddling the stream; attributed to its starting bucket. */
  private readonly window: Float32Array;
  private readonly imag: Float32Array;
  private windowFill = 0;
  private windowKey = 0;
  /** Constant per clip; recorded from the first chunk for the band reading. */
  private sampleRate = 0;

  constructor(intervalSec: number = config.analysis.sampleIntervalSec) {
    this.intervalSec = intervalSec;
    this.fftSize = config.analysis.fftSize;
    this.window = new Float32Array(this.fftSize);
    this.imag = new Float32Array(this.fftSize);
    this.hann = new Float32Array(this.fftSize);
    for (let i = 0; i < this.fftSize; i++) {
      this.hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (this.fftSize - 1)));
    }
  }

  /**
   * Add one decoded chunk of interleaved f32 PCM starting at `tStart`.
   * Mono is mixed down on the fly; every completed FFT window is folded
   * into the bucket it started in.
   */
  addInterleaved(data: Float32Array, channels: number, tStart: number, sampleRate: number): void {
    if (channels < 1 || sampleRate <= 0) return;
    const frames = Math.floor(data.length / channels);
    if (frames === 0) return;
    this.sampleRate = sampleRate;

    let key = Math.floor(tStart / this.intervalSec);
    let bucket = this.bucket(key);
    let boundary = (key + 1) * this.intervalSec;

    for (let f = 0; f < frames; f++) {
      const t = tStart + f / sampleRate;
      if (t >= boundary) {
        key += 1;
        boundary = (key + 1) * this.intervalSec;
        bucket = this.bucket(key);
      }

      let mono: number;
      if (channels === 1) {
        mono = data[f];
      } else {
        let sum = 0;
        const base = f * channels;
        for (let c = 0; c < channels; c++) sum += data[base + c];
        mono = sum / channels;
      }
      bucket.sumSq += mono * mono;
      bucket.frames += 1;

      // Rolling Hann window → power spectrum of the bucket that started it.
      if (this.windowFill === 0) this.windowKey = key;
      this.window[this.windowFill] = mono * this.hann[this.windowFill];
      this.windowFill += 1;
      if (this.windowFill === this.fftSize) {
        this.foldWindow(this.windowKey);
        this.windowFill = 0;
      }
    }
  }

  /** Final per-bucket scores, keyed by floor(t / intervalSec). */
  result(): Map<number, BucketScore> {
    // Flush a partial tail window so a clip shorter than fftSize still gets
    // a voice-band reading (zero-padded: the ratio scales, loudness does not).
    if (this.windowFill > 0) {
      this.window.fill(0, this.windowFill);
      this.foldWindow(this.windowKey);
      this.windowFill = 0;
    }

    const { bandLoHz, bandHiHz } = config.analysis.speech;
    const rate = this.sampleRate > 0 ? this.sampleRate : 48000;
    const out = new Map<number, BucketScore>();
    for (const [key, bucket] of this.buckets) {
      const meanSq = bucket.frames > 0 ? bucket.sumSq / bucket.frames : 0;
      const db = 10 * Math.log10(Math.max(meanSq, 1e-12));
      const loud = Math.min(0, Math.max(config.analysis.loudMinDb, db));

      let speech = 0;
      const power = bucket.power;
      if (power && bucket.windows > 0) {
        let total = 0;
        let voice = 0;
        // Bin k is frequency k * sampleRate / fftSize.
        for (let k = 1; k < power.length; k++) {
          const p = power[k];
          total += p;
          const hz = (k * rate) / this.fftSize;
          if (hz >= bandLoHz && hz <= bandHiHz) voice += p;
        }
        if (total > 1e-12) speech = Math.min(1, voice / total);
      }
      out.set(key, { loud, speech });
    }
    return out;
  }

  private bucket(key: number): BucketAccum {
    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = { sumSq: 0, frames: 0, power: null, windows: 0 };
      this.buckets.set(key, bucket);
    }
    return bucket;
  }

  /** FFT the Hann window in `this.window` and average its power into `key`. */
  private foldWindow(key: number): void {
    const re = Float32Array.from(this.window);
    const im = this.imag;
    im.fill(0);
    fft(re, im);
    const bucket = this.bucket(key);
    if (!bucket.power) bucket.power = new Float32Array(this.fftSize / 2 + 1);
    const power = bucket.power;
    for (let k = 0; k < power.length; k++) {
      power[k] += re[k] * re[k] + im[k] * im[k];
    }
    bucket.windows += 1;
  }
}

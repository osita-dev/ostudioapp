/**
 * Beat detection (M5, Stage 07): "Decode the music to mono, compute energy
 * in short windows, find onsets where energy jumps (a low-pass version
 * isolates kicks), estimate BPM by autocorrelation, snap beats to a steady
 * grid, and mark likely drops where energy rises most compared with the
 * preceding bars."
 *
 * Pure maths over typed arrays: the worker streams decoded PCM into the
 * EnergyExtractor (workers have no AudioContext), and detectBeats runs on
 * the two energy curves. Nothing here touches DOM or IndexedDB, so the whole
 * detector unit-tests in node against synthesised tracks (Stage 14 rule 8).
 */
import { config } from "@/config";
import type { BeatMap } from "@/engine/types";

/** Ids and plain data only (Stage 09 worker rules). */
export interface BeatJob {
  mediaId: string;
  /** OPFS path of the copy the worker opens itself. */
  opfsPath: string;
  duration: number;
}

/** The single-track runner the store drives (same shape as AnalysisRunner). */
export interface BeatRunner {
  run(job: BeatJob, onProgress: (fraction: number) => void): Promise<BeatMap>;
  /** Abort the in-flight job; the run rejects. */
  cancel(): void;
  /** Release the worker when the job is over (Stage 10 memory hygiene). */
  dispose(): void;
}

/** The two energy curves of one track, hop-sampled and normalised 0..1. */
export interface EnergyCurves {
  /** Low-passed (kick) band mean power per hop — drives onsets. */
  bass: Float32Array;
  /** Full-band mean power per hop — drives the curve and drops. */
  full: Float32Array;
  hopSec: number;
}

/** What detectBeats returns before the worker joins the mediaId (Stage 08). */
export interface BeatDetection {
  bpm: number;
  beats: number[];
  onsets: number[];
  drops: number[];
  energyCurve: number[];
}

interface HopBucket {
  bass: number;
  full: number;
  frames: number;
}

/**
 * Accumulates decoded audio into short-window energy curves: mono downmix,
 * a one-pole low-pass whose band isolates kicks (Stage 07), mean power per
 * hop. Chunks arrive in playback order; memory is one small bucket map per
 * track however long it is (Stage 10).
 */
export class EnergyExtractor {
  private readonly hopSec = config.beats.hopSec;
  private readonly cutoffHz = config.beats.lowPassHz;
  private readonly buckets = new Map<number, HopBucket>();
  private maxKey = -1;
  private sampleRate = 0;
  private lpCoeff = 0;
  private lpState = 0;

  /** Add one decoded chunk of interleaved f32 PCM starting at `tStart`. */
  addInterleaved(data: Float32Array, channels: number, tStart: number, sampleRate: number): void {
    if (channels < 1 || sampleRate <= 0) return;
    const frames = Math.floor(data.length / channels);
    if (frames === 0) return;
    if (this.sampleRate === 0) {
      this.sampleRate = sampleRate;
      this.lpCoeff = 1 - Math.exp((-2 * Math.PI * this.cutoffHz) / sampleRate);
    }

    let key = Math.floor(tStart / this.hopSec);
    let boundary = (key + 1) * this.hopSec;
    let bucket = this.bucket(key);

    for (let f = 0; f < frames; f++) {
      const t = tStart + f / sampleRate;
      while (t >= boundary) {
        key += 1;
        boundary = (key + 1) * this.hopSec;
        bucket = this.bucket(key);
      }

      let mono: number;
      if (channels === 1) {
        mono = data[f];
      } else {
        const base = f * channels;
        let sum = 0;
        for (let c = 0; c < channels; c++) sum += data[base + c];
        mono = sum / channels;
      }

      this.lpState += this.lpCoeff * (mono - this.lpState);
      bucket.full += mono * mono;
      bucket.bass += this.lpState * this.lpState;
      bucket.frames += 1;
    }
  }

  /** The finished curves, each normalised so its peak is 1. */
  finish(): EnergyCurves {
    const count = Math.max(0, this.maxKey + 1);
    const bass = new Float32Array(count);
    const full = new Float32Array(count);
    for (const [key, bucket] of this.buckets) {
      if (bucket.frames > 0) {
        bass[key] = bucket.bass / bucket.frames;
        full[key] = bucket.full / bucket.frames;
      }
    }
    normalise(bass);
    normalise(full);
    return { bass, full, hopSec: this.hopSec };
  }

  private bucket(key: number): HopBucket {
    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = { bass: 0, full: 0, frames: 0 };
      this.buckets.set(key, bucket);
    }
    if (key > this.maxKey) this.maxKey = key;
    return bucket;
  }
}

function normalise(values: Float32Array): void {
  let max = 0;
  for (let i = 0; i < values.length; i++) if (values[i] > max) max = values[i];
  if (max <= 0) return;
  for (let i = 0; i < values.length; i++) values[i] /= max;
}

/**
 * Onsets, BPM, the snapped grid, drops and the display curve for one track.
 * Throws "No beats could be found in this track." when the onset count is
 * below config.beats.minOnsets (silent or unrhythmic audio).
 */
export function detectBeats(curves: EnergyCurves, duration: number): BeatDetection {
  const tuning = config.beats;
  const { bass, full, hopSec } = curves;
  const n = bass.length;
  if (!(duration > 0) || n === 0) {
    throw new Error("No beats could be found in this track.");
  }

  // ---- Onsets: jumps of the low-passed (kick) energy (Stage 07).
  const flux = new Float32Array(n);
  // Frame 0 rises from pre-track silence: a hit on the very first sample is
  // a real onset, so its jump is measured against zero.
  if (n > 0) flux[0] = bass[0];
  for (let i = 1; i < n; i++) {
    const jump = bass[i] - bass[i - 1];
    if (jump > 0) flux[i] = jump;
  }

  const halfWindow = Math.max(1, Math.round(tuning.onsetWindowSec / hopSec / 2));
  const minGapFrames = Math.max(1, Math.round(tuning.minGapSec / hopSec));
  const onsets: number[] = [];
  let lastOnsetFrame = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < n - 1; i++) {
    if (flux[i] < tuning.onsetFloor) continue;
    const left = i > 0 ? flux[i - 1] : 0;
    if (!(flux[i] >= left && flux[i] > flux[i + 1])) continue;
    const threshold = Math.max(
      tuning.onsetFloor,
      medianWindow(flux, i, halfWindow) * tuning.onsetFactor,
    );
    if (flux[i] <= threshold) continue;
    if (i - lastOnsetFrame < minGapFrames) continue;
    onsets.push(i * hopSec);
    lastOnsetFrame = i;
  }

  if (onsets.length < tuning.minOnsets) {
    throw new Error("No beats could be found in this track.");
  }

  // ---- BPM: autocorrelation of the onset envelope (Stage 07).
  const lagMin = Math.max(2, Math.round(60 / tuning.bpm.max / hopSec));
  const lagMax = Math.min(
    Math.max(lagMin + 2, Math.round(60 / tuning.bpm.min / hopSec)),
    Math.max(lagMin + 2, Math.floor(n / 2)),
  );
  if (lagMax <= lagMin) {
    throw new Error("No beats could be found in this track.");
  }

  // Raw sums (no overlap normalisation): for a periodic envelope the shorter
  // lag pairs up more often, so the fundamental octave wins over its
  // harmonics — and the lag range itself bounds the tempo search.
  const r = new Float32Array(lagMax + 2);
  for (let lag = 1; lag <= lagMax + 1; lag++) {
    let sum = 0;
    for (let i = 0; i + lag < n; i++) sum += flux[i] * flux[i + lag];
    r[lag] = sum;
  }
  let bestLag = lagMin;
  for (let lag = lagMin + 1; lag <= lagMax; lag++) {
    if (r[lag] > r[bestLag]) bestLag = lag;
  }
  let period = bestLag * hopSec;
  const denom = r[bestLag - 1] - 2 * r[bestLag] + r[bestLag + 1];
  if (denom !== 0) {
    const shift = (0.5 * (r[bestLag - 1] - r[bestLag + 1])) / denom;
    if (Math.abs(shift) <= 1) period += shift * hopSec;
  }

  // ---- Snap to a steady grid (Stage 07): the median folded inter-onset
  // interval sharpens the period, then a least-squares fit of the grid to
  // every onset keeps a long track from drifting off its own beats.
  period = refinePeriod(onsets, period);
  let phase = bestFluxPhase(flux, duration, period, hopSec);
  for (let iteration = 0; iteration < 2; iteration++) {
    const fit = fitGrid(onsets, phase, period);
    if (!fit) break;
    period = fit.period;
    phase = fit.phase;
  }
  const bpm = 60 / period;

  const beats: number[] = [];
  let beat = phase + Math.ceil(-phase / period) * period;
  for (; beat < duration - 1e-9; beat += period) beats.push(beat);

  // ---- Drops: bars whose energy rose most against the preceding bars.
  const barPeriod = period * tuning.beatsPerBar;
  const drops: number[] = [];
  const barEnergy = barMeans(full, phase, barPeriod, hopSec, duration);
  if (barEnergy.length > 1) {
    let loudest = 0;
    for (const energy of barEnergy) if (energy > loudest) loudest = energy;
    const floor = loudest * tuning.dropMinRise;
    let lastDropBar = -tuning.dropMinGapBars;
    for (let bar = 1; bar < barEnergy.length; bar++) {
      const from = Math.max(0, bar - tuning.barsBack);
      let previous = 0;
      let count = 0;
      for (let p = from; p < bar; p++) {
        previous += barEnergy[p];
        count += 1;
      }
      if (count === 0) continue;
      const rise = barEnergy[bar] - previous / count;
      if (rise >= floor && bar - lastDropBar >= tuning.dropMinGapBars) {
        drops.push(phase + Math.ceil(-phase / barPeriod) * barPeriod + bar * barPeriod);
        lastDropBar = bar;
      }
    }
  }

  // ---- Display curve: mean-pooled full-band energy at curvePointsPerSec.
  const pointCount = Math.max(1, Math.round(duration * tuning.curvePointsPerSec));
  const energyCurve = new Array<number>(pointCount);
  for (let point = 0; point < pointCount; point++) {
    const from = (point / pointCount) * n;
    const to = ((point + 1) / pointCount) * n;
    energyCurve[point] = meanRange(full, from, to);
  }

  return { bpm, beats, onsets, drops, energyCurve };
}

/** Median of flux around frame `i`, ±half frames. */
function medianWindow(values: Float32Array, i: number, half: number): number {
  const lo = Math.max(0, i - half);
  const hi = Math.min(values.length - 1, i + half);
  const window: number[] = [];
  for (let k = lo; k <= hi; k++) window.push(values[k]);
  window.sort((a, b) => a - b);
  return window[window.length >> 1];
}

/** Mean of values over the frame range [from, to), 0 when empty. */
function meanRange(values: Float32Array, from: number, to: number): number {
  const lo = Math.max(0, Math.floor(from));
  const hi = Math.min(values.length, Math.ceil(to));
  if (hi <= lo) return 0;
  let sum = 0;
  for (let i = lo; i < hi; i++) sum += values[i];
  return sum / (hi - lo);
}

/**
 * Median inter-onset interval folded by the seed period: each interval is a
 * whole number of beats, so dividing it out and taking the median rejects
 * the occasional missed or false onset.
 */
function refinePeriod(onsets: readonly number[], seed: number): number {
  const intervals: number[] = [];
  for (let i = 1; i < onsets.length; i++) {
    const ioi = onsets[i] - onsets[i - 1];
    const multiples = Math.round(ioi / seed);
    if (multiples < 1) continue;
    intervals.push(ioi / multiples);
  }
  if (intervals.length === 0) return seed;
  intervals.sort((a, b) => a - b);
  const median = intervals[intervals.length >> 1];
  // Stay near the autocorrelation estimate — a wild median means bad folds.
  if (!Number.isFinite(median) || median <= 0 || Math.abs(median - seed) > seed * 0.1) {
    return seed;
  }
  return median;
}

/** Least-squares fit of `onset = phase + k·period` on the current grid. */
function fitGrid(
  onsets: readonly number[],
  phase: number,
  period: number,
): { phase: number; period: number } | null {
  const count = onsets.length;
  const ks = new Array<number>(count);
  let sumK = 0;
  let sumO = 0;
  for (let i = 0; i < count; i++) {
    ks[i] = Math.round((onsets[i] - phase) / period);
    sumK += ks[i];
    sumO += onsets[i];
  }
  const meanK = sumK / count;
  const meanO = sumO / count;
  let sumKK = 0;
  let sumKO = 0;
  for (let i = 0; i < count; i++) {
    const dK = ks[i] - meanK;
    sumKK += dK * dK;
    sumKO += dK * (onsets[i] - meanO);
  }
  if (sumKK <= 0) return null;
  const slope = sumKO / sumKK;
  if (!(slope > 0) || Math.abs(slope - period) > period * 0.1) return null;
  return { period: slope, phase: meanO - slope * meanK };
}

/** Grid phase (seconds) whose points collect the most onset-envelope mass. */
function bestFluxPhase(
  flux: Float32Array,
  duration: number,
  period: number,
  hopSec: number,
): number {
  const phaseFrames = Math.max(1, Math.round(period / hopSec));
  let bestPhase = 0;
  let bestScore = Number.NEGATIVE_INFINITY;
  for (let p = 0; p < phaseFrames; p++) {
    let score = 0;
    for (let t = p * hopSec; t < duration; t += period) {
      score += sampleAt(flux, t / hopSec);
    }
    if (score > bestScore) {
      bestScore = score;
      bestPhase = p;
    }
  }
  return bestPhase * hopSec;
}

/** Linear interpolation of the curve at a fractional frame index. */
function sampleAt(values: Float32Array, index: number): number {
  if (values.length === 0) return 0;
  const i = Math.floor(index);
  if (i < 0) return 0;
  if (i >= values.length - 1) return values[values.length - 1];
  const frac = index - i;
  return values[i] * (1 - frac) + values[i + 1] * frac;
}

/** Mean full-band energy of every bar of the beat grid, in time order. */
function barMeans(
  full: Float32Array,
  phase: number,
  barPeriod: number,
  hopSec: number,
  duration: number,
): number[] {
  if (!(barPeriod > 0)) return [];
  const means: number[] = [];
  let start = phase + Math.ceil(-phase / barPeriod) * barPeriod;
  for (; start < duration - 1e-9; start += barPeriod) {
    const end = Math.min(duration, start + barPeriod);
    means.push(meanRange(full, start / hopSec, end / hopSec));
  }
  return means;
}

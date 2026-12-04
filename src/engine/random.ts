/**
 * Seeded random (M7, Stage 07: choices come "from the style's allowed lists
 * using the seeded random generator", Stage 15: randomness is seeded). A
 * mulberry32 generator: tiny, fast, deterministic across runs and engines —
 * the same seed always yields the same sequence, which is what makes the
 * built Project reproducible (Stage 13 M7 done-when). Pure, no DOM.
 */

export type Rng = () => number;

/** mulberry32: a 32-bit seed in, a well-distributed 0..1 sequence out. */
export function createRng(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Uniform pick from a non-empty list (the caller guarantees the list). */
export function pick<T>(rng: Rng, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length)] as T;
}

/**
 * Weighted pick: weight multipliers shift the odds (Stage 07 — heavy effects
 * gain weight on beats and drops). Zero total weight falls back to uniform
 * so a fully-weighted-down set can never divide by zero.
 */
export function weightedPick<T>(rng: Rng, items: readonly T[], weight: (item: T) => number): T {
  let total = 0;
  const weights = items.map((item) => {
    const value = Math.max(0, weight(item));
    total += value;
    return value;
  });
  if (total <= 0) return pick(rng, items);
  let roll = rng() * total;
  for (let index = 0; index < items.length; index += 1) {
    roll -= weights[index] as number;
    if (roll <= 0) return items[index] as T;
  }
  return items[items.length - 1] as T;
}

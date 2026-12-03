/**
 * Visual scoring (M4, Stage 07 automatic trimming): the pure pixel maths
 * behind sharpness, brightness and motion. The worker draws a tiny (~144 px)
 * frame and hands the raw RGBA bytes over; everything here is plain typed
 * arrays so it can be unit-tested without a browser (Stage 14 rule 8).
 */

/** Rec.709 luma of one pixel — the same weights the eye uses. */
function lumaAt(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** RGBA bytes → one luma plane; every metric below reads this plane. */
export function toGray(rgba: Uint8ClampedArray, width: number, height: number): Float32Array {
  const gray = new Float32Array(width * height);
  for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
    gray[i] = lumaAt(rgba[p], rgba[p + 1], rgba[p + 2]);
  }
  return gray;
}

/**
 * Variance of a 4-neighbour Laplacian over the interior pixels — Stage 07's
 * sharpness measure ("variance of a Laplacian; low is blurry"). A flat frame
 * gives 0, a textured one gives hundreds or thousands.
 */
export function laplacianVariance(gray: Float32Array, width: number, height: number): number {
  if (width < 3 || height < 3) return 0;
  let sum = 0;
  let sumSq = 0;
  let count = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const v = gray[i - 1] + gray[i + 1] + gray[i - width] + gray[i + width] - 4 * gray[i];
      sum += v;
      sumSq += v * v;
      count += 1;
    }
  }
  if (count === 0) return 0;
  const mean = sum / count;
  return sumSq / count - mean * mean;
}

/** Mean luma of the frame — Stage 07's brightness measure, 0..255. */
export function meanLuma(gray: Float32Array): number {
  if (gray.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < gray.length; i++) sum += gray[i];
  return sum / gray.length;
}

/** Mean absolute difference between neighbouring samples — Stage 07 motion, 0..255. */
export function meanAbsDiff(a: Float32Array, b: Float32Array): number {
  const n = Math.min(a.length, b.length);
  if (n === 0) return 0;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += Math.abs(a[i] - b[i]);
  return sum / n;
}

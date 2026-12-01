/**
 * Generates O Studio's app icons — our own original artwork, drawn from scratch
 * (Stage 06: use our own icons; Stage 14 rule 7: nothing downloaded).
 *
 * Design: warm peach → orange diagonal gradient (the Home header gradient)
 * with a white ring — the "O" of O Studio.
 *
 * Usage: bun scripts/generate-icons.ts
 * Output: public/icons/{icon-192,icon-512,icon-maskable-512,apple-touch-icon}.png
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { encodePng, type PixelFn } from "./lib/png";

/** Warm gradient + white ring, scaled by markScale. */
function iconPixel(size: number, markScale: number): PixelFn {
  const gradientStart = [255, 230, 196]; // #FFE6C4 peach
  const gradientEnd = [255, 154, 85]; // #FF9A55 orange
  const center = size / 2;
  const ringRadius = 0.26 * size * markScale;
  const ringWidth = 0.1 * size * markScale;

  return (x, y) => {
    const t = (x + y) / (2 * (size - 1));
    const r = Math.round(gradientStart[0] + (gradientEnd[0] - gradientStart[0]) * t);
    const g = Math.round(gradientStart[1] + (gradientEnd[1] - gradientStart[1]) * t);
    const b = Math.round(gradientStart[2] + (gradientEnd[2] - gradientStart[2]) * t);

    const dx = x + 0.5 - center;
    const dy = y + 0.5 - center;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const onRing = Math.abs(dist - ringRadius) <= ringWidth / 2;

    return onRing ? [255, 255, 255, 255] : [r, g, b, 255];
  };
}

const outDir = join(import.meta.dir, "..", "public", "icons");
mkdirSync(outDir, { recursive: true });

const targets: { file: string; size: number; markScale: number }[] = [
  { file: "icon-192.png", size: 192, markScale: 1 },
  { file: "icon-512.png", size: 512, markScale: 1 },
  // Maskable: mark shrunk to sit inside the 80% safe circle.
  { file: "icon-maskable-512.png", size: 512, markScale: 0.72 },
  { file: "apple-touch-icon.png", size: 180, markScale: 0.9 },
];

for (const { file, size, markScale } of targets) {
  const bytes = encodePng(size, size, iconPixel(size, markScale));
  writeFileSync(join(outDir, file), bytes);
  console.log(`wrote ${file} (${size}x${size}, ${bytes.length} bytes)`);
}

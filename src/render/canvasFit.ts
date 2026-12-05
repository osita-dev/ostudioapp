/**
 * Canvas sizing (M12, FR-24/FR-29 + Stage 06 "Canvas" tool): one place
 * turns the project's canvas shape into the two rectangles that render it —
 * the preview box (fit inside the preview budget, Stage 10 performance
 * budget) and the export frame (the selected resolution's SHORT side lands
 * on the canvas's short side, so 1080p stays 1080×1920 at 9:16, 1080×1080
 * at 1:1 and 1920×1080 at 16:9).
 *
 * Pure and DOM-free so tests can pin both mappings (Stage 15).
 */
import { config } from "@/config";

export interface CanvasRect {
  width: number;
  height: number;
}

/** Preview: the canvas aspect scaled to fit inside the preview budget. */
export function previewSizeFor(canvas: CanvasRect): CanvasRect {
  const scale = Math.min(config.preview.width / canvas.width, config.preview.height / canvas.height);
  return {
    width: Math.max(1, Math.round(canvas.width * scale)),
    height: Math.max(1, Math.round(canvas.height * scale)),
  };
}

/** Export: `resolutionWidth` is the SHORT side of the output frame. */
export function exportSizeFor(canvas: CanvasRect, resolutionWidth: number): CanvasRect {
  const shortSide = Math.max(1, Math.round(resolutionWidth));
  if (canvas.width === canvas.height) return { width: shortSide, height: shortSide };
  if (canvas.width < canvas.height) {
    // Portrait (9:16): the width is the short side.
    return { width: shortSide, height: Math.round((shortSide * canvas.height) / canvas.width) };
  }
  // Landscape (16:9): the height is the short side.
  return { width: Math.round((shortSide * canvas.width) / canvas.height), height: shortSide };
}

/**
 * Text layer (M12, FR-27 + Stage 11 tech stack: "Canvas 2D for text").
 * ONE function draws every text item for a frame; the stage feeds it the
 * preview frame's canvas and the same code runs for export through the
 * stage (text is part of the rendered frame), so preview and export cannot
 * drift (Stage 15 acceptance: "Preview and exported video match in
 * timing…").
 *
 * Positions and animation offsets are fractions of the canvas, the font
 * size is a fraction of its height (config.text) — the same relative layout
 * at 405×720 preview and 1080×1920 export (FR-30). The animation math is
 * the registry's pure functions (Stage 15: presets stay in range and start
 * and end cleanly).
 */
import { config } from "@/config";
import type { Project, TextItem } from "@/engine/types";
import { resolveTextAnimation } from "@/presets/registry";

/** Items whose window covers `time` (start inclusive, end exclusive). */
export function activeTexts(items: readonly TextItem[], time: number): TextItem[] {
  return items.filter((item) => time >= item.start && time < item.start + item.duration);
}

function fontString(fontId: string, sizePx: number): string {
  const font = config.text.fonts.find((candidate) => candidate.id === fontId) ?? config.text.fonts[0];
  return `${font.weight} ${Math.round(sizePx)}px ${font.family}`;
}

/** Draw every text item active at `time` onto `ctx` (cleared first). */
export function drawTextLayer(
  ctx: CanvasRenderingContext2D,
  project: Project,
  time: number,
  width: number,
  height: number,
): void {
  ctx.clearRect(0, 0, width, height);
  const items = activeTexts(project.text, time);
  if (items.length === 0) return;

  const sizePx = config.text.sizeRatio * height;
  const strokePx = config.text.strokeRatio * sizePx;

  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const item of items) {
    if (item.text.length === 0) continue;
    const preset = resolveTextAnimation(item.animation.id);
    const values = preset?.(time - item.start, {
      durationSec: item.duration,
      ...(item.animation.params ?? {}),
    });
    if (!values || values.alpha <= 0.001) continue;

    let text = item.text;
    if (item.animation.id === "typewriter") {
      const count = Math.floor(values.typeProgress * item.text.length + 1e-9);
      text = item.text.slice(0, count);
      if (text.length === 0) continue;
    }

    ctx.save();
    ctx.globalAlpha = Math.min(1, Math.max(0, values.alpha));
    ctx.font = fontString(item.fontId, sizePx);
    ctx.translate(item.position.x * width + values.dx * width, item.position.y * height + values.dy * height);
    ctx.scale(values.scale, values.scale);
    ctx.lineJoin = "round";
    if (strokePx > 0) {
      ctx.lineWidth = strokePx;
      ctx.strokeStyle = "rgba(0, 0, 0, 0.45)";
      ctx.strokeText(text, 0, 0);
    }
    ctx.fillStyle = item.color;
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }
  ctx.restore();
}

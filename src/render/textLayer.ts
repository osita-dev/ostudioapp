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
import { getRecipe } from "@/engine/recipes";
import type { Project, TextItem } from "@/engine/types";
import {
  endCardWindow as planEndCardWindow,
  type EndCardWindow,
} from "@/engine/textPlan";
import { resolveTextAnimation } from "@/presets/registry";
import { peekLogo } from "./logoCache";
import { projectDuration } from "./timeline";

/** Items whose window covers `time` (start inclusive, end exclusive). */
export function activeTexts(items: readonly TextItem[], time: number): TextItem[] {
  return items.filter((item) => time >= item.start && time < item.start + item.duration);
}

/**
 * P2-M9: THIS project's end-card window — the same rule the planner placed
 * the card items with (engine/textPlan), read back off the stored sections.
 * Null = no card (config off, empty timeline).
 */
export function endCardWindow(project: Project): EndCardWindow | null {
  return planEndCardWindow(project.sections, projectDuration(project));
}

/**
 * True when the end card's logo draws at `time`: a logo is set, the
 * resolved recipe allows the card (the same flag the planner read) AND the
 * window covers this frame. The stage uses it to keep the text layer
 * visible for a logo-only card; drawTextLayer uses it to decide the draw —
 * one rule in both places.
 */
export function logoActive(project: Project, time: number): boolean {
  if (!project.details.logoMediaId) return false;
  const recipe = project.resolved ? getRecipe(project.resolved.recipeId) : null;
  if (!recipe?.text.endCard) return false;
  const window = endCardWindow(project);
  return window !== null && time >= window.start && time < window.end;
}

function fontString(fontId: string, sizePx: number): string {
  const font = config.text.fonts.find((candidate) => candidate.id === fontId) ?? config.text.fonts[0];
  return `${font.weight} ${Math.round(sizePx)}px ${font.family}`;
}

/**
 * Draw every text item active at `time` onto `ctx` (cleared first), plus
 * the end card's logo when the frame sits inside the card's window — the
 * logo is drawn contained and centred over the card, faded by the same
 * in/out envelope every text item runs through.
 */
export function drawTextLayer(
  ctx: CanvasRenderingContext2D,
  project: Project,
  time: number,
  width: number,
  height: number,
): void {
  ctx.clearRect(0, 0, width, height);
  const items = activeTexts(project.text, time);
  // P2-M9: the logo-only end card (Details with a logo and no words) must
  // still draw — so the layer cannot early-return on "no text items".
  const card = logoActive(project, time) ? endCardWindow(project) : null;
  const logo = card ? peekLogo(project.details.logoMediaId) : null;
  if (items.length === 0 && !logo) return;

  const sizePx = config.text.sizeRatio * height;
  const strokePx = config.text.strokeRatio * sizePx;

  ctx.save();
  if (card && logo && logo.width > 0 && logo.height > 0) {
    // Fade the logo with the card's own envelope (fade-up's alpha only —
    // the box never moves), so it arrives and leaves like the words do.
    const envelope = resolveTextAnimation("fade-up")?.(time - card.start, {
      durationSec: card.end - card.start,
    });
    const alpha = Math.min(1, Math.max(0, envelope?.alpha ?? 1));
    if (alpha > 0.001) {
      const box = config.text.endCard.logo;
      const scale = Math.min(
        (box.heightRatio * height) / logo.height,
        (box.maxWidthRatio * width) / logo.width,
      );
      const drawWidth = logo.width * scale;
      const drawHeight = logo.height * scale;
      ctx.globalAlpha = alpha;
      ctx.drawImage(
        logo.source,
        (width - drawWidth) / 2,
        box.y * height - drawHeight / 2,
        drawWidth,
        drawHeight,
      );
      ctx.globalAlpha = 1;
    }
  }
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

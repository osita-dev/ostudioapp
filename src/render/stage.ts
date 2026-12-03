/**
 * Pixi stage (M2/M3, Stage 10 layer 4): one render function that takes a
 * Project and a time and draws that frame — the same frame export reads back
 * (Stage 10: "one timeline, one render function"). Contains each slot inside
 * the 9:16 canvas, applies the camera preset, and crossfades the outgoing
 * slot using the transition preset (Stage 07: effects and transitions are
 * pure functions of time).
 *
 * Two configurations share this code: preview appends the canvas to a
 * container at preview size; export creates it offscreen at full export
 * size with preserveDrawingBuffer so each finished frame can be copied into
 * the encoder's capture canvas (WebGL buffers are not guaranteed readable
 * otherwise).
 *
 * Rendering is manual: the player's audio-clock loop (preview) or the frame
 * walk (export) calls renderFrame, so picture and sound stay on one clock
 * (Stage 07).
 */
import { Application, Container, Sprite, Texture } from "pixi.js";
import type { Project, Slot } from "@/engine/types";
import { resolveCamera, resolveTransition } from "@/presets/registry";
import { activeSlotIndex, transitionOverlap } from "./timeline";

/** What the stage reads from a texture provider — MediaPool or ExportTextures. */
export interface StageTextureSource {
  getTexture(id: string): Texture | null;
  /** Optional recency hook: preview's bounded pool uses it, export does not. */
  touch?(id: string): void;
}

export interface StageRenderer {
  renderFrame(project: Project, time: number): void;
  canvas: HTMLCanvasElement;
  destroy(): void;
}

export interface StageOptions {
  width: number;
  height: number;
  /** Preview appends the canvas here; export renders offscreen without one. */
  container?: HTMLElement;
  /** Export reads frames back — keep the drawing buffer between renders. */
  preserveDrawingBuffer?: boolean;
}

/** Letterbox colour: the light preview token from tokens.css (Stage 06). */
function previewBackgroundColor(): string {
  const token = getComputedStyle(document.documentElement)
    .getPropertyValue("--preview-bg")
    .trim();
  return token ? `hsl(${token})` : "hsl(0 0% 100%)";
}

export async function createStage(
  pool: StageTextureSource,
  options: StageOptions,
): Promise<StageRenderer> {
  const app = new Application();
  await app.init({
    width: options.width,
    height: options.height,
    background: previewBackgroundColor(),
    antialias: true,
    // Export passes true so drawImage can read each frame back; preview does
    // not need it and keeps the faster default.
    preserveDrawingBuffer: options.preserveDrawingBuffer ?? false,
    resolution: 1, // exact export pixels — never scaled by devicePixelRatio
  });
  app.ticker.stop(); // the caller's clock renders, not the ticker

  const canvas = app.canvas;
  if (options.container) {
    canvas.style.display = "block";
    canvas.style.maxWidth = "100%";
    canvas.style.maxHeight = "100%";
    options.container.appendChild(canvas);
  }

  // Two sprites only: the outgoing slot beneath, the incoming slot above.
  // Stage 10 allows Containers (not Sprites) as parents in Pixi v8.
  const outgoing = new Sprite(Texture.EMPTY);
  const incoming = new Sprite(Texture.EMPTY);
  for (const sprite of [outgoing, incoming]) {
    sprite.anchor.set(0.5);
    sprite.visible = false;
  }
  const layer = new Container();
  layer.addChild(outgoing, incoming);
  app.stage.addChild(layer);

  const width = app.screen.width;
  const height = app.screen.height;

  const drawSlot = (sprite: Sprite, slot: Slot, time: number): void => {
    const texture = pool.getTexture(slot.mediaId);
    if (!texture || texture.orig.width <= 0 || texture.orig.height <= 0) {
      sprite.visible = false;
      return;
    }
    pool.touch?.(slot.mediaId);
    // Contain fit (fill: "none" — whole frame visible, letterboxed by the
    // background). fill: "blur" arrives with M7's builder; every M2 slot is "none".
    const fit = Math.min(width / texture.orig.width, height / texture.orig.height);
    const camera = resolveCamera(slot.camera.id);
    const values = camera
      ? camera(time - slot.start, { ...(slot.camera.params ?? {}), durationSec: slot.duration })
      : { zoom: 1, offsetX: 0, offsetY: 0 };
    sprite.texture = texture;
    sprite.scale.set(fit * values.zoom);
    sprite.position.set(width / 2 + values.offsetX, height / 2 + values.offsetY);
    sprite.visible = true;
  };

  const renderFrame = (project: Project, time: number): void => {
    const slots = project.slots;
    let index = activeSlotIndex(slots, time);
    if (index < 0 && slots.length > 0) {
      // At or past the end: hold the last frame (paused-at-end state).
      index = slots.length - 1;
    }

    const slot = index >= 0 ? slots[index] : null;
    const prev = slot && index > 0 ? slots[index - 1] : null;
    const overlap = slot && prev ? transitionOverlap(prev, slot) : 0;
    const transition = prev?.transitionOut ? resolveTransition(prev.transitionOut.id) : null;
    const inFade =
      slot !== null &&
      prev !== null &&
      transition !== null &&
      prev.transitionOut !== null &&
      overlap > 0 &&
      time >= slot.start &&
      time - slot.start < overlap;

    if (slot && inFade && prev && transition && prev.transitionOut) {
      drawSlot(outgoing, prev, Math.min(time, prev.start + prev.duration));
      drawSlot(incoming, slot, time);
      incoming.alpha = transition.alpha(time - slot.start, {
        ...(prev.transitionOut.params ?? {}),
        durationSec: overlap,
      });
    } else if (slot) {
      outgoing.visible = false;
      drawSlot(incoming, slot, time);
      incoming.alpha = 1;
    } else {
      outgoing.visible = false;
      incoming.visible = false;
    }
    app.render();
  };

  return {
    renderFrame,
    canvas,
    destroy: () => {
      canvas.remove();
      // First arg: view options (false = leave the view to us, removed above).
      // Second: stage/container options — destroy the sprites, never the pool's textures.
      app.destroy(false, { children: true });
    },
  };
}

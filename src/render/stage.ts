/**
 * Pixi stage (M2/M3/M12, Stage 10 layer 4): one render function that takes
 * a Project and a time and draws that frame — the same frame export reads
 * back (Stage 10: "one timeline, one render function"). Contains each slot
 * inside the canvas and applies the camera preset (M2), crossfades the
 * outgoing slot with the transition preset (M2), fills non-canvas-shaped
 * media with a blurred copy of itself (FR-24, M12), applies the slot's
 * effect — shake as a position offset, glitch/grain/vignette as filters
 * with custom GLSL (Stage 07: effects are pure functions of time) — and
 * draws every text item through the shared Canvas 2D text layer (FR-27,
 * Stage 11: "Canvas 2D for text"). Everything is part of the frame export
 * captures, so preview and export match by construction (Stage 15).
 *
 * Two configurations share this code: preview appends the canvas to a
 * container at preview size (sized to the project's canvas aspect); export
 * creates it offscreen at full export size with preserveDrawingBuffer so
 * each finished frame can be copied into the encoder's capture canvas
 * (WebGL buffers are not guaranteed readable otherwise). The renderer is
 * pinned to WebGL so the custom GLSL always runs (Stage 07 parity).
 *
 * Rendering is manual: the player's audio-clock loop (preview) or the frame
 * walk (export) calls renderFrame, so picture and sound stay on one clock
 * (Stage 07).
 */
import { Application, BlurFilter, Container, Filter, NoiseFilter, Sprite, Texture, defaultFilterVert } from "pixi.js";
import { config } from "@/config";
import type { Project, Slot } from "@/engine/types";
import { glitchEffect, grainEffect, shakeEffect, vignetteEffect } from "@/presets/effects";
import { activeHits, evaluateHit } from "@/presets/hits";
import { resolveCamera, resolveEffect, resolveLook, resolveTransition } from "@/presets/registry";
import { projectLook, type GradeValues } from "@/presets/looks";
import { glitchFragment, gradeFragment, vignetteFragment } from "./effectShaders";
import { ensureLogo } from "./logoCache";
import { activeTexts, drawTextLayer, logoActive } from "./textLayer";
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
    // Custom GLSL effects (M12): WebGL everywhere supports them; WebGPU
    // would skip a fragment-only program (checked in Filter's docs).
    preference: "webgl",
  });
  app.ticker.stop(); // the caller's clock renders, not the ticker

  const canvas = app.canvas;
  if (options.container) {
    canvas.style.display = "block";
    canvas.style.maxWidth = "100%";
    canvas.style.maxHeight = "100%";
    options.container.appendChild(canvas);
  }

  const width = app.screen.width;
  const height = app.screen.height;

  // Bottom → top: blur background of the outgoing slot, the outgoing slot,
  // blur background of the incoming slot, the incoming slot, then text.
  const outgoing = new Sprite(Texture.EMPTY);
  const incoming = new Sprite(Texture.EMPTY);
  const blurOut = new Sprite(Texture.EMPTY);
  const blurIn = new Sprite(Texture.EMPTY);
  const textSprite = new Sprite(Texture.EMPTY);
  for (const sprite of [outgoing, incoming, blurOut, blurIn, textSprite]) {
    sprite.anchor.set(0.5);
    sprite.visible = false;
  }
  textSprite.position.set(width / 2, height / 2); // texture matches the stage exactly

  // FR-24: the blurred fill is its own filter per blur sprite (two, so the
  // preview and export sizes each get a filter built for their height).
  // Assigned once here; an invisible sprite pays no filter cost.
  const blurStrength = Math.max(1, config.canvas.backgroundBlur.radiusRatio * height);
  const ownedFilters: Filter[] = [];
  const makeBlurFilter = (): BlurFilter => {
    const filter = new BlurFilter({
      strength: blurStrength,
      quality: config.canvas.backgroundBlur.quality,
    });
    ownedFilters.push(filter);
    return filter;
  };
  blurOut.filters = [makeBlurFilter()];
  blurIn.filters = [makeBlurFilter()];
  // Overshoot so the blur never pulls transparency in at the canvas edge.
  const blurOverscan = 1 + 2 * config.canvas.backgroundBlur.radiusRatio;

  const layer = new Container();
  layer.addChild(blurOut, outgoing, blurIn, incoming, textSprite);
  app.stage.addChild(layer);

  /**
   * P2-M2 hits: the composed envelope of every hit covering this frame,
   * folded once per frame before the slots draw (scales multiply, offsets
   * add, flash and glitch take the max). Drawn last — a flash covers text.
   */
  const flashSprite = new Sprite(Texture.WHITE);
  flashSprite.anchor.set(0.5);
  flashSprite.position.set(width / 2, height / 2);
  flashSprite.width = width;
  flashSprite.height = height;
  flashSprite.visible = false;
  app.stage.addChild(flashSprite);

  const hitState = { scale: 1, offsetX: 0, offsetY: 0, flash: 0, glitch: 0, seed: 0 };

  const composeHits = (project: Project, time: number): void => {
    hitState.scale = 1;
    hitState.offsetX = 0;
    hitState.offsetY = 0;
    hitState.flash = 0;
    hitState.glitch = 0;
    hitState.seed = 0;
    for (const hit of activeHits(project.hits, time)) {
      const values = evaluateHit(hit, time);
      hitState.scale *= values.scale;
      hitState.offsetX += values.offsetX;
      hitState.offsetY += values.offsetY;
      if (values.flash > hitState.flash) hitState.flash = values.flash;
      // Freeze is consumed by sourceTimeAt (preview seeks + export walk),
      // never here — the picture already holds the frozen frame.
      if (values.glitch >= hitState.glitch) {
        hitState.glitch = values.glitch;
        hitState.seed = values.seed;
      }
    }
  };

  /** Effect filters are built once per stage and reused (uniforms updated). */
  const effectFilters = new Map<string, Filter>();
  function effectFilter(id: string): Filter | null {
    if (id === "grain") return null; // built-in NoiseFilter, created below
    let filter = effectFilters.get(id);
    if (!filter && id === "glitch") {
      filter = Filter.from({
        gl: { vertex: defaultFilterVert, fragment: glitchFragment },
        resources: {
          glitch: {
            uAmount: { value: 0, type: "f32" },
            uSeed: { value: 0, type: "f32" },
            uRgb: { value: config.effects.glitch.rgbShift, type: "f32" },
            uSlice: { value: config.effects.glitch.sliceShift, type: "f32" },
          },
        },
      });
      effectFilters.set(id, filter);
      ownedFilters.push(filter);
    }
    if (!filter && id === "vignette") {
      filter = Filter.from({
        gl: { vertex: defaultFilterVert, fragment: vignetteFragment },
        resources: {
          vignette: {
            uStrength: { value: config.effects.vignette.strength, type: "f32" },
            uInner: { value: config.effects.vignette.innerRadius, type: "f32" },
          },
        },
      });
      effectFilters.set(id, filter);
      ownedFilters.push(filter);
    }
    if (!filter && id === "grade") {
      // P2-M5: neutral defaults; applyEffect writes this frame's grade.
      filter = Filter.from({
        gl: { vertex: defaultFilterVert, fragment: gradeFragment },
        resources: {
          grade: {
            uSat: { value: 1, type: "f32" },
            uContrast: { value: 1, type: "f32" },
            uWarmth: { value: 0, type: "f32" },
            uDesat: { value: 0, type: "f32" },
          },
        },
      });
      effectFilters.set(id, filter);
      ownedFilters.push(filter);
    }
    return filter ?? null;
  }

  let grainFilter: NoiseFilter | null = null;

  /** Text (FR-27): a Canvas 2D layer uploaded as the top sprite's texture. */
  let textCanvas: HTMLCanvasElement | null = null;
  let textTexture: Texture | null = null;
  function ensureTextTexture(): Texture | null {
    if (textTexture) return textTexture;
    if (typeof document === "undefined") return null;
    textCanvas = document.createElement("canvas");
    textCanvas.width = width;
    textCanvas.height = height;
    textTexture = Texture.from(textCanvas);
    textSprite.texture = textTexture;
    return textTexture;
  }

  const drawSlot = (blur: Sprite, sprite: Sprite, slot: Slot, time: number): void => {
    const texture = pool.getTexture(slot.mediaId);
    if (!texture || texture.orig.width <= 0 || texture.orig.height <= 0) {
      sprite.visible = false;
      blur.visible = false;
      return;
    }
    pool.touch?.(slot.mediaId);
    // Contain fit: whole frame visible, letterboxed by the background (or by
    // the blurred fill below when the slot's shape does not fit the canvas).
    const fit = Math.min(width / texture.orig.width, height / texture.orig.height);
    const camera = resolveCamera(slot.camera.id);
    const values = camera
      ? camera(time - slot.start, { ...(slot.camera.params ?? {}), durationSec: slot.duration })
      : { zoom: 1, offsetX: 0, offsetY: 0 };
    // Shake (M12): a pure function of time folded into the position — no
    // filter needed, and export walks the same function.
    let offsetX = values.offsetX;
    let offsetY = values.offsetY;
    if (slot.effect?.id === "shake") {
      const shake = shakeEffect(time - slot.start, { ...(slot.effect.params ?? {}) });
      offsetX += shake.offsetX * width;
      offsetY += shake.offsetY * height;
    }
    sprite.texture = texture;
    sprite.scale.set(fit * values.zoom * hitState.scale);
    sprite.position.set(
      width / 2 + offsetX + hitState.offsetX * width,
      height / 2 + offsetY + hitState.offsetY * height,
    );
    sprite.visible = true;

    // FR-24 blurred fill: a cover-fit copy of the same frame behind it.
    if (slot.fill === "blur") {
      const cover = Math.max(width / texture.orig.width, height / texture.orig.height);
      blur.texture = texture;
      blur.scale.set(cover * blurOverscan);
      blur.position.set(width / 2, height / 2);
      blur.visible = true;
      blur.alpha = sprite.alpha;
    } else {
      blur.visible = false;
    }
  };

  /**
   * The look filters for this frame: the project's color grade (P2-M5)
   * first, then the active slot effect plus any hit glitch (P2-M2) on one
   * list - hits never fork the render path. Shake stays a position offset
   * (drawSlot folds both effects and hits in) and flash is the sprite above,
   * so only filter-based looks pass through here.
   */
  const applyEffect = (slot: Slot | null, time: number, grade: GradeValues | null): void => {
    const filters: Filter[] = [];
    if (grade) {
      const filter = effectFilter("grade");
      if (filter) {
        const uniforms = filter.resources.grade.uniforms as Record<string, number>;
        uniforms.uSat = grade.saturate;
        uniforms.uContrast = grade.contrast;
        uniforms.uWarmth = grade.warmth;
        uniforms.uDesat = grade.desaturate;
        filters.push(filter);
      }
    }
    const id = slot?.effect?.id ?? null;
    const params = slot?.effect?.params ?? {};
    let effectGlitch = 0;
    let effectSeed = 0;
    if (id && slot && resolveEffect(id)) {
      if (id === "grain") {
        const values = grainEffect(time - slot.start, params);
        grainFilter ??= new NoiseFilter({ noise: values.amount, seed: values.seed });
        grainFilter.noise = values.amount;
        grainFilter.seed = values.seed;
        filters.push(grainFilter);
      } else if (id === "glitch") {
        const values = glitchEffect(time - slot.start, params);
        effectGlitch = values.amount;
        effectSeed = values.seed;
      } else if (id === "vignette") {
        const filter = effectFilter("vignette");
        if (filter) {
          const values = vignetteEffect(time - slot.start, params);
          const uniforms = filter.resources.vignette.uniforms as Record<string, number>;
          uniforms.uStrength = values.strength;
          filters.push(filter);
        }
      }
      // shake: a position offset, not a look (returns without a filter).
    }
    const glitchAmount = Math.max(effectGlitch, hitState.glitch);
    if (glitchAmount > 0) {
      const filter = effectFilter("glitch");
      if (filter) {
        const uniforms = filter.resources.glitch.uniforms as Record<string, number>;
        uniforms.uAmount = glitchAmount;
        uniforms.uSeed = hitState.glitch >= effectGlitch ? hitState.seed : effectSeed;
        filters.push(filter);
      }
    }
    layer.filters = filters.length > 0 ? filters : null;
  };

  /**
   * Upload the text layer for this frame (or hide it when nothing shows).
   * P2-M9: a logo-only end card counts as "something shows" — logoActive
   * mirrors the planner's rules — and every frame with a logo kicks its
   * one-time decode (fire and forget; the export awaits it before its walk).
   */
  const drawText = (project: Project, time: number): void => {
    if (!logoActive(project, time) && activeTexts(project.text, time).length === 0) {
      textSprite.visible = false;
      return;
    }
    const texture = ensureTextTexture();
    const context = textCanvas?.getContext("2d");
    if (!texture || !context) {
      textSprite.visible = false;
      return;
    }
    if (project.details.logoMediaId) ensureLogo(project.details.logoMediaId);
    drawTextLayer(context, project, time, width, height);
    texture.source.update(); // canvas pixels changed → re-upload this frame
    textSprite.visible = true;
  };

  const renderFrame = (project: Project, time: number): void => {
    composeHits(project, time); // P2-M2: fold every active hit before drawing
    // P2-M5: the project's grade for this frame (recipe look, else style).
    const lookRef = projectLook(project);
    const lookFn = lookRef ? resolveLook(lookRef.id) : null;
    const grade = lookRef && lookFn ? lookFn(time, lookRef.params ?? {}) : null;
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
      drawSlot(blurOut, outgoing, prev, Math.min(time, prev.start + prev.duration));
      drawSlot(blurIn, incoming, slot, time);
      incoming.alpha = transition.alpha(time - slot.start, {
        ...(prev.transitionOut.params ?? {}),
        durationSec: overlap,
      });
      // The blur backgrounds follow the alpha of the slot they belong to.
      // Visibility is drawSlot's call alone (only fill === "blur" shows one) —
      // re-setting it here would resurrect a stale texture whose media the
      // export pool has already released (crash: null texture source).
      blurOut.alpha = outgoing.alpha;
      blurIn.alpha = incoming.alpha;
    } else if (slot) {
      outgoing.visible = false;
      blurOut.visible = false;
      drawSlot(blurIn, incoming, slot, time);
      incoming.alpha = 1;
      blurIn.alpha = 1; // visible only when drawSlot filled it (see above)
    } else {
      outgoing.visible = false;
      incoming.visible = false;
      blurOut.visible = false;
      blurIn.visible = false;
    }

    applyEffect(slot, time, grade);
    drawText(project, time);
    flashSprite.alpha = hitState.flash; // P2-M2: white blow-out over everything
    flashSprite.visible = hitState.flash > 0;
    app.render();
  };

  return {
    renderFrame,
    canvas,
    destroy: () => {
      canvas.remove();
      if (textTexture) {
        textTexture.destroy(true); // our texture and its canvas source
        textTexture = null;
        textCanvas = null;
      }
      // First arg: view options (false = leave the view to us, removed above).
      // Second: stage/container options — destroy the sprites, never the pool's textures.
      app.destroy(false, { children: true });
      // Filters are shader programs, not children: release them explicitly
      // so the per-edit stage cycles never accumulate GPU programs.
      for (const filter of ownedFilters) filter.destroy();
      if (grainFilter) {
        grainFilter.destroy();
        grainFilter = null;
      }
      effectFilters.clear();
    },
  };
}

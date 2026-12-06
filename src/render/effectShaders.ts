/**
 * Custom GLSL fragment shaders (M12; Stage 11 tech stack: "custom GLSL
 * fragment shaders"): three effect looks - glitch, vignette and (P2-M5)
 * the color grade - plus the built-in NoiseFilter for grain (Pixi ships
 * WGSL for that one, which is why grain does not need a custom program).
 *
 * Boilerplate matches Pixi v8's filter contract: `vTextureCoord` over the
 * filter input, `uTexture` sampling it premultiplied, `finalColor` written
 * back (the default filter vertex shader supplies the rest — checked
 * against node_modules/pixi.js/lib/filters/defaults/noise/noise.frag).
 */

/** RGB channel split + banded slice displacement. */
export const glitchFragment = /* glsl */ `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform float uAmount;
uniform float uSeed;
uniform float uRgb;
uniform float uSlice;

float rand(vec2 co) {
  return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
}

void main() {
  vec2 uv = vTextureCoord;
  float band = floor(uv.y * 14.0);
  float n = rand(vec2(band + 1.0, uSeed));
  float shift = (n > 0.6) ? (n - 0.5) * 2.0 * uSlice * uAmount : 0.0;
  vec2 suv = vec2(clamp(uv.x + shift, 0.0, 1.0), uv.y);

  vec4 base = texture(uTexture, suv);
  vec4 left = texture(uTexture, vec2(clamp(suv.x + uRgb * uAmount, 0.0, 1.0), suv.y));
  vec4 right = texture(uTexture, vec2(clamp(suv.x - uRgb * uAmount, 0.0, 1.0), suv.y));

  vec3 rgb = vec3(left.r, base.g, right.b);
  float a = base.a;
  if (a > 0.0) rgb /= a; // un-premultiply, mix channels, re-premultiply
  rgb *= a;
  finalColor = vec4(rgb, a);
}
`;

/** Corner darkening that follows the clip's bounds, not the canvas. */
export const vignetteFragment = /* glsl */ `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform float uStrength;
uniform float uInner;

void main() {
  vec4 color = texture(uTexture, vTextureCoord);
  if (color.a > 0.0) color.rgb /= color.a;
  float d = length(vTextureCoord - vec2(0.5)) / 0.70710678; // 0 centre, 1 corner
  float f = smoothstep(uInner, 1.0, d);
  color.rgb *= 1.0 - uStrength * f;
  color.rgb *= color.a;
  finalColor = color;
}
`;

/**
 * P2-M5 color grade (addendum Stage 05 "Look"): saturate, contrast, warmth
 * and a final desaturate mix - the four config.looks knobs. One steady pass
 * the shared stage applies to the composed frame, so preview and export
 * read the same uniforms from the same pure function (Stage 15). Follows
 * the vignette's premultiply handling: un-premultiply, grade, re-premultiply.
 */
export const gradeFragment = /* glsl */ `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform float uSat;
uniform float uContrast;
uniform float uWarmth;
uniform float uDesat;

void main() {
  vec4 color = texture(uTexture, vTextureCoord);
  if (color.a > 0.0) color.rgb /= color.a;

  vec3 c = color.rgb;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); // Rec. 709 luma
  c = mix(vec3(l), c, uSat);                      // saturate
  c = (c - 0.5) * uContrast + 0.5;                // contrast at mid grey
  c += vec3(uWarmth, uWarmth * 0.35, -uWarmth);   // warmth (warm shift)
  float l2 = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(c, vec3(l2), uDesat);                   // desaturate toward grey

  color.rgb = clamp(c, 0.0, 1.0) * color.a;
  finalColor = color;
}
`;

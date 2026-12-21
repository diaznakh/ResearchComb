/* Dither background — ported from React Bits (https://reactbits.dev/backgrounds/dither), MIT + Commons Clause, Copyright (c) 2026 David Haz.
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, and distribute the Software as part of
 * an application, website, or product, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * Commons Clause Restriction: You may use this Software, including for any
 * commercial purpose, so long as you do not sell, sublicense, or redistribute
 * the components themselves — whether alone, in a bundle, or as a ported version.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND.
 *
 * Vanilla WebGL port for the ResearchComb docs site: full-page fixed background.
 * Ivory/charcoal + warm gold palettes. Pointer interaction only when
 * event.pointerType === "mouse". Canvas is pointer-events:none.
 */
(() => {
  const loadCss = () => {
    const script = document.currentScript || [...document.scripts].find((node) => node.src && node.src.includes("dither.js"));
    if (!script?.src) return;
    const href = new URL("../css/dither.css?v=2", script.src).href;
    if (document.querySelector(`link[data-ui-css="dither.css"]`)) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.dataset.uiCss = "dither.css";
    document.head.appendChild(link);
  };
  loadCss();

  const MODES = { bayer: 0, bayer4: 1, bayer2: 2, halftone: 3, lines: 4, crosshatch: 5, noise: 6, none: 7 };
  const EFFECTS = { erase: 0, reveal: 1, ripple: 2 };
  const MAX_TRAIL = 16;
  const MAX_RIPPLES = 4;
  const MAX_PALETTE = 8;
  const INTRO_SECONDS = 1.8;
  const RIPPLE_SECONDS = 1.6;
  const THEME_BLEND_SECONDS = 0.42;

  // Soft editorial ivory + champagne gold. Tuned so #161614 text stays readable.
  const LIGHT = {
    waveSpeed: 0.026,
    waveFrequency: 2.4,
    waveAmplitude: 0.16,
    waveColor: "#c4a35a",
    backgroundColor: "#f7f6f2",
    colorNum: 4,
    pixelSize: 3,
    palette: ["#f7f6f2", "#f1ebe0", "#e8dcc4", "#d9c49a", "#c9b07a"],
    scale: 1.12,
    contrast: 0.58,
    brightness: 0.06,
    mouseStrength: 0.42,
    trail: 0.3
  };

  // Atmospheric charcoal + burnished gold. Never neon.
  const DARK = {
    waveSpeed: 0.032,
    waveFrequency: 2.7,
    waveAmplitude: 0.22,
    waveColor: "#e5b84b",
    backgroundColor: "#0f0f0e",
    colorNum: 5,
    pixelSize: 3,
    palette: ["#0f0f0e", "#161410", "#241e16", "#3d321c", "#7a6128", "#c9a04a"],
    scale: 1.06,
    contrast: 0.72,
    brightness: -0.02,
    mouseStrength: 0.58,
    trail: 0.38
  };

  const BASE = {
    disableAnimation: false,
    enableMouseInteraction: true,
    mouseRadius: 0.32,
    ditherMode: "bayer",
    mouseEffect: "erase",
    clickRipple: false,
    intro: true,
    dpr: undefined
  };

  const VERTEX = `#version 300 es
in vec2 aPosition;
void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

  const WAVE_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
uniform vec2 uResolution;
uniform float uCell;
uniform float uTime;
uniform float uWaveSpeed;
uniform float uWaveFrequency;
uniform float uWaveAmplitude;
uniform float uScale;
uniform float uContrast;
uniform float uBrightness;
uniform int uEffect;
uniform float uRadius;
uniform float uStrength;
uniform vec3 uTrail[${MAX_TRAIL}];
uniform int uTrailCount;
uniform vec4 uRipples[${MAX_RIPPLES}];
uniform int uRippleCount;
uniform float uIntro;
uniform float uReach;
out vec4 outColor;

vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
vec2 fade(vec2 t) { return t * t * t * (t * (t * 6.0 - 15.0) + 10.0); }

float cnoise(vec2 P) {
  vec4 Pi = floor(P.xyxy) + vec4(0.0, 0.0, 1.0, 1.0);
  vec4 Pf = fract(P.xyxy) - vec4(0.0, 0.0, 1.0, 1.0);
  Pi = mod289(Pi);
  vec4 ix = Pi.xzxz;
  vec4 iy = Pi.yyww;
  vec4 fx = Pf.xzxz;
  vec4 fy = Pf.yyww;
  vec4 i = permute(permute(ix) + iy);
  vec4 gx = fract(i * (1.0 / 41.0)) * 2.0 - 1.0;
  vec4 gy = abs(gx) - 0.5;
  vec4 tx = floor(gx + 0.5);
  gx = gx - tx;
  vec2 g00 = vec2(gx.x, gy.x);
  vec2 g10 = vec2(gx.y, gy.y);
  vec2 g01 = vec2(gx.z, gy.z);
  vec2 g11 = vec2(gx.w, gy.w);
  vec4 norm = taylorInvSqrt(vec4(dot(g00, g00), dot(g01, g01), dot(g10, g10), dot(g11, g11)));
  g00 *= norm.x;
  g01 *= norm.y;
  g10 *= norm.z;
  g11 *= norm.w;
  float n00 = dot(g00, vec2(fx.x, fy.x));
  float n10 = dot(g10, vec2(fx.y, fy.y));
  float n01 = dot(g01, vec2(fx.z, fy.z));
  float n11 = dot(g11, vec2(fx.w, fy.w));
  vec2 fadeXY = fade(Pf.xy);
  vec2 nx = mix(vec2(n00, n01), vec2(n10, n11), fadeXY.x);
  return 2.3 * mix(nx.x, nx.y, fadeXY.y);
}

float fbm(vec2 p) {
  float value = 0.0;
  float amp = 1.0;
  for (int i = 0; i < 4; i++) {
    value += amp * abs(cnoise(p));
    p *= uWaveFrequency;
    amp *= uWaveAmplitude;
  }
  return value;
}

float pattern(vec2 p) {
  vec2 p2 = p - uTime * uWaveSpeed;
  return fbm(p + fbm(p2));
}

void main() {
  vec2 corner = (gl_FragCoord.xy - 0.5) * uCell;
  vec2 uv = corner / uResolution - 0.5;
  uv.x *= uResolution.x / uResolution.y;

  float touch = 0.0;
  for (int i = 0; i < ${MAX_TRAIL}; i++) {
    if (i >= uTrailCount) break;
    vec3 point = uTrail[i];
    float reach = uRadius * mix(0.55, 1.0, point.z);
    touch = max(touch, point.z * (1.0 - smoothstep(0.0, reach, length(uv - point.xy))));
  }

  vec2 warp = vec2(0.0);
  float ring = 0.0;
  for (int i = 0; i < ${MAX_RIPPLES}; i++) {
    if (i >= uRippleCount) break;
    vec4 ripple = uRipples[i];
    vec2 delta = uv - ripple.xy;
    float dist = length(delta);
    float life = clamp(ripple.z / ${RIPPLE_SECONDS.toFixed(2)}, 0.0, 1.0);
    float wave = exp(-pow((dist - ripple.z * 0.9) / 0.07, 2.0)) * (1.0 - life) * (1.0 - life) * ripple.w;
    warp += (dist > 0.0001 ? delta / dist : vec2(0.0)) * wave * 0.035;
    ring += wave;
  }

  if (uEffect == 2 && touch > 0.0) {
    vec3 head = uTrail[0];
    vec2 delta = uv - head.xy;
    float dist = length(delta);
    warp += (dist > 0.0001 ? delta / dist : vec2(0.0)) * sin(dist / max(uRadius, 0.001) * 16.0 - uTime * 7.0) * 0.04 * touch * uStrength;
  }

  float f = pattern((uv + warp) / uScale);
  if (uEffect == 0) f -= 0.5 * touch * uStrength;
  if (uEffect == 1) f += 0.5 * touch * uStrength;
  f += ring * 0.55;
  f = (f - 0.5) * uContrast + 0.5 + uBrightness;
  float show = clamp((uIntro * uReach - length(uv)) / 0.45, 0.0, 1.0);
  float v = clamp(f, 0.0, 1.0) * show * show * (3.0 - 2.0 * show);
  outColor = vec4(floor(v * 255.0) / 255.0, fract(v * 255.0), 0.0, 1.0);
}`;

  const DITHER_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uField;
uniform ivec2 uFieldSize;
uniform float uCellDevice;
uniform int uMode;
uniform float uColorNum;
uniform vec3 uWave;
uniform vec3 uBackground;
uniform vec3 uPalette[${MAX_PALETTE}];
uniform int uPaletteCount;
uniform float uTransparent;
out vec4 outColor;

const float bayer8[64] = float[64](
  0.0 / 64.0, 48.0 / 64.0, 12.0 / 64.0, 60.0 / 64.0, 3.0 / 64.0, 51.0 / 64.0, 15.0 / 64.0, 63.0 / 64.0,
  32.0 / 64.0, 16.0 / 64.0, 44.0 / 64.0, 28.0 / 64.0, 35.0 / 64.0, 19.0 / 64.0, 47.0 / 64.0, 31.0 / 64.0,
  8.0 / 64.0, 56.0 / 64.0, 4.0 / 64.0, 52.0 / 64.0, 11.0 / 64.0, 59.0 / 64.0, 7.0 / 64.0, 55.0 / 64.0,
  40.0 / 64.0, 24.0 / 64.0, 36.0 / 64.0, 20.0 / 64.0, 43.0 / 64.0, 27.0 / 64.0, 39.0 / 64.0, 23.0 / 64.0,
  2.0 / 64.0, 50.0 / 64.0, 14.0 / 64.0, 62.0 / 64.0, 1.0 / 64.0, 49.0 / 64.0, 13.0 / 64.0, 61.0 / 64.0,
  34.0 / 64.0, 18.0 / 64.0, 46.0 / 64.0, 30.0 / 64.0, 33.0 / 64.0, 17.0 / 64.0, 45.0 / 64.0, 29.0 / 64.0,
  10.0 / 64.0, 58.0 / 64.0, 6.0 / 64.0, 54.0 / 64.0, 9.0 / 64.0, 57.0 / 64.0, 5.0 / 64.0, 53.0 / 64.0,
  42.0 / 64.0, 26.0 / 64.0, 38.0 / 64.0, 22.0 / 64.0, 41.0 / 64.0, 25.0 / 64.0, 37.0 / 64.0, 21.0 / 64.0
);

const float bayer4[16] = float[16](
  0.0 / 16.0, 8.0 / 16.0, 2.0 / 16.0, 10.0 / 16.0,
  12.0 / 16.0, 4.0 / 16.0, 14.0 / 16.0, 6.0 / 16.0,
  3.0 / 16.0, 11.0 / 16.0, 1.0 / 16.0, 9.0 / 16.0,
  15.0 / 16.0, 7.0 / 16.0, 13.0 / 16.0, 5.0 / 16.0
);

const float bayer2[4] = float[4](0.0 / 4.0, 2.0 / 4.0, 3.0 / 4.0, 1.0 / 4.0);

float threshold(vec2 cell) {
  if (uMode == 1) {
    ivec2 c = ivec2(mod(cell, 4.0));
    return bayer4[c.y * 4 + c.x];
  }
  if (uMode == 2) {
    ivec2 c = ivec2(mod(cell, 2.0));
    return bayer2[c.y * 2 + c.x];
  }
  if (uMode == 3) {
    vec2 r = vec2(cell.x + cell.y, cell.x - cell.y) * 0.70710678 / 4.0;
    return clamp(length(fract(r) - 0.5) * 1.41421356, 0.0, 0.999);
  }
  if (uMode == 4) {
    return abs(fract(cell.y / 4.0) - 0.5) * 2.0 * 0.999;
  }
  if (uMode == 5) {
    float a = abs(fract((cell.x + cell.y) / 6.0) - 0.5) * 2.0;
    float b = abs(fract((cell.x - cell.y) / 6.0) - 0.5) * 2.0;
    return min(a, b) * 0.999;
  }
  if (uMode == 6) {
    return fract(52.9829189 * fract(dot(cell, vec2(0.06711056, 0.00583715))));
  }
  if (uMode == 7) {
    return 0.25;
  }
  ivec2 c = ivec2(mod(cell, 8.0));
  return bayer8[c.y * 8 + c.x];
}

vec3 toSrgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

void main() {
  vec2 cell = floor(gl_FragCoord.xy / uCellDevice);
  vec4 sampleValue = texelFetch(uField, clamp(ivec2(cell), ivec2(0), uFieldSize - 1), 0);
  float f = sampleValue.r + sampleValue.g / 255.0;
  float t = threshold(cell) - 0.25;

  if (uPaletteCount > 1) {
    float n = float(uPaletteCount);
    float v = f + t / (n - 1.0);
    v = clamp(v - mix(0.2, 0.0, smoothstep(0.45, 0.8, v)), 0.0, 1.0);
    int index = int(floor(v * (n - 1.0) + 0.5));
    outColor = vec4(toSrgb(uPalette[index]), 1.0);
    return;
  }

  float levels = max(uColorNum, 1.01) - 1.0;
  if (uTransparent > 0.5) {
    float v = f + t / levels;
    v = clamp(v - mix(0.2, 0.0, smoothstep(0.45, 0.8, v)), 0.0, 1.0);
    float a = floor(v * levels + 0.5) / levels;
    outColor = vec4(toSrgb(uWave) * a, a);
    return;
  }

  float base = dot(uBackground, vec3(0.2126, 0.7152, 0.0722));
  vec3 offset = (uWave - vec3(base)) * f + t / levels;
  float luminance = dot(uBackground + offset, vec3(0.2126, 0.7152, 0.0722));
  offset -= mix(0.2, 0.0, smoothstep(0.45, 0.8, luminance));
  bool rising = dot(uWave, vec3(0.2126, 0.7152, 0.0722)) >= base;
  float lower = rising ? 0.0 : -max(uBackground.r, max(uBackground.g, uBackground.b));
  float upper = rising ? 1.0 - min(uBackground.r, min(uBackground.g, uBackground.b)) : 0.0;
  offset = floor(clamp(offset, lower, upper) * levels + 0.5) / levels;
  outColor = vec4(toSrgb(uBackground + offset), 1.0);
}`;

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const lerp = (a, b, t) => a + (b - a) * t;
  const isMouseEvent = (event) => event.pointerType === "mouse";
  const toLinear = (value) => (value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4));
  const isDark = () => document.documentElement.classList.contains("dark");
  const reduceMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const themeName = (theme) => {
    if (theme === "dark" || theme === true) return "dark";
    if (theme === "light" || theme === false) return "light";
    return isDark() ? "dark" : "light";
  };
  const themePack = (theme) => ({ ...BASE, ...(themeName(theme) === "dark" ? DARK : LIGHT) });

  const compile = (gl, type, source) => {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
    gl.deleteShader(shader);
    return null;
  };

  const link = (gl, fragmentSource) => {
    const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
    const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentSource);
    const program = gl.createProgram();
    if (!vertex || !fragment || !program) return null;
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.bindAttribLocation(program, 0, "aPosition");
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return null;
    }
    const uniforms = {};
    const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < count; i++) {
      const info = gl.getActiveUniform(program, i);
      if (info) uniforms[info.name.replace("[0]", "")] = gl.getUniformLocation(program, info.name);
    }
    return { program, uniforms };
  };

  const normalize = (raw) => ({
    ...raw,
    colorNum: Math.max(2, raw.colorNum),
    pixelSize: Math.max(1, raw.pixelSize),
    mouseRadius: Math.max(0.001, raw.mouseRadius),
    mode: MODES[raw.ditherMode] ?? 0,
    palette: Array.isArray(raw.palette) ? raw.palette.filter(Boolean).slice(0, MAX_PALETTE) : [],
    scale: Math.max(0.05, raw.scale),
    effect: EFFECTS[raw.mouseEffect] ?? 0,
    mouseStrength: Math.max(0, raw.mouseStrength),
    trail: clamp(raw.trail, 0, 1)
  });

  let currentTheme = isDark() ? "dark" : "light";
  const settings = normalize(themePack(currentTheme));
  const instances = new Set();

  const mixRgb = (from, to, t) => [0, 1, 2].map((i) => lerp(from[i] ?? 0, to[i] ?? 0, t));

  const ensureHost = () => {
    const existing = document.querySelector("[data-dither]");
    if (existing) return existing;
    if (!document.body) return null;
    const host = document.createElement("div");
    host.setAttribute("data-dither", "");
    host.className = "dither-host";
    host.setAttribute("aria-hidden", "true");
    host.dataset.ditherAuto = "1";
    document.body.prepend(host);
    return host;
  };

  const mount = (target) => {
    const host = target || ensureHost();
    if (!host || host.dataset.ditherMounted === "1") return host || null;
    host.dataset.ditherMounted = "1";
    host.classList.add("dither-host");
    if (!host.hasAttribute("data-dither")) host.setAttribute("data-dither", "");
    host.setAttribute("aria-hidden", "true");

    const canvas = document.createElement("canvas");
    canvas.className = "dither-canvas";
    canvas.setAttribute("aria-hidden", "true");
    host.append(canvas);

    const gl = canvas.getContext("webgl2", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "low-power"
    });
    if (!gl) {
      canvas.remove();
      delete host.dataset.ditherMounted;
      return host;
    }

    const wave = link(gl, WAVE_FRAGMENT);
    const dither = link(gl, DITHER_FRAGMENT);
    if (!wave || !dither) {
      try {
        gl.getExtension("WEBGL_lose_context")?.loseContext();
      } catch (_) {
        /* ignore */
      }
      canvas.remove();
      delete host.dataset.ditherMounted;
      return host;
    }

    const buffer = gl.createBuffer();
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const field = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, field);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const framebuffer = gl.createFramebuffer();

    const probe = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    const cache = new Map();
    const toColor = (value) => {
      if (Array.isArray(value)) return [0, 1, 2].map((i) => clamp(Number(value[i]) || 0, 0, 1));
      const key = String(value);
      if (cache.has(key)) return cache.get(key);
      let rgb = [0, 0, 0];
      if (probe) {
        probe.clearRect(0, 0, 1, 1);
        probe.fillStyle = "#000000";
        probe.fillStyle = key;
        probe.fillRect(0, 0, 1, 1);
        const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
        rgb = [r, g, b].map((channel) => toLinear(channel / 255));
      }
      cache.set(key, rgb);
      return rgb;
    };

    const view = { width: 1, height: 1, ratio: 1, cell: 1, cellCss: 1, cols: 1, rows: 1 };
    const pointer = { x: 0, y: 0, inside: false, set: false };
    const trailPoints = [];
    const ripples = [];
    const trailData = new Float32Array(MAX_TRAIL * 3);
    const rippleData = new Float32Array(MAX_RIPPLES * 4);
    const paletteData = new Float32Array(MAX_PALETTE * 3);
    const state = {
      time: 0,
      hx: 0,
      hy: 0,
      presence: 0,
      reveal: settings.intro && !reduceMotion() ? 0 : 1
    };
    const blend = {
      t: 1,
      fromWave: toColor(settings.waveColor),
      toWave: toColor(settings.waveColor),
      fromBg: toColor(settings.backgroundColor),
      toBg: toColor(settings.backgroundColor),
      fromPalette: settings.palette.map(toColor),
      toPalette: settings.palette.map(toColor),
      fromAmp: settings.waveAmplitude,
      toAmp: settings.waveAmplitude,
      fromContrast: settings.contrast,
      toContrast: settings.contrast,
      fromBrightness: settings.brightness,
      toBrightness: settings.brightness,
      fromSpeed: settings.waveSpeed,
      toSpeed: settings.waveSpeed,
      fromStrength: settings.mouseStrength,
      toStrength: settings.mouseStrength
    };
    let raf = 0;
    let last = 0;
    let visible = true;
    let lost = false;
    let alive = true;
    let reduce = reduceMotion();

    const snapshotBlend = () => {
      const t = blend.t >= 1 ? 1 : blend.t * blend.t * (3 - 2 * blend.t);
      blend.fromWave = mixRgb(blend.fromWave, blend.toWave, t);
      blend.fromBg = mixRgb(blend.fromBg, blend.toBg, t);
      const count = Math.max(blend.fromPalette.length, blend.toPalette.length, 1);
      blend.fromPalette = Array.from({ length: count }, (_, i) =>
        mixRgb(
          blend.fromPalette[Math.min(i, blend.fromPalette.length - 1)] || [0, 0, 0],
          blend.toPalette[Math.min(i, blend.toPalette.length - 1)] || [0, 0, 0],
          t
        )
      );
      blend.fromAmp = lerp(blend.fromAmp, blend.toAmp, t);
      blend.fromContrast = lerp(blend.fromContrast, blend.toContrast, t);
      blend.fromBrightness = lerp(blend.fromBrightness, blend.toBrightness, t);
      blend.fromSpeed = lerp(blend.fromSpeed, blend.toSpeed, t);
      blend.fromStrength = lerp(blend.fromStrength, blend.toStrength, t);
      blend.t = 1;
    };

    const applyTheme = (immediate = false) => {
      snapshotBlend();
      blend.toWave = toColor(settings.waveColor);
      blend.toBg = toColor(settings.backgroundColor);
      blend.toPalette = settings.palette.map(toColor);
      blend.toAmp = settings.waveAmplitude;
      blend.toContrast = settings.contrast;
      blend.toBrightness = settings.brightness;
      blend.toSpeed = settings.waveSpeed;
      blend.toStrength = settings.mouseStrength;
      if (immediate || reduce) {
        blend.fromWave = blend.toWave.slice();
        blend.fromBg = blend.toBg.slice();
        blend.fromPalette = blend.toPalette.map((rgb) => rgb.slice());
        blend.fromAmp = blend.toAmp;
        blend.fromContrast = blend.toContrast;
        blend.fromBrightness = blend.toBrightness;
        blend.fromSpeed = blend.toSpeed;
        blend.fromStrength = blend.toStrength;
        blend.t = 1;
        render();
        return;
      }
      blend.t = 0;
      wake();
    };

    const allocate = () => {
      view.cell = Math.max(1, Math.round(settings.pixelSize * view.ratio));
      view.cellCss = view.cell / view.ratio;
      view.cols = Math.max(1, Math.ceil(canvas.width / view.cell));
      view.rows = Math.max(1, Math.ceil(canvas.height / view.cell));
      gl.bindTexture(gl.TEXTURE_2D, field);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, view.cols, view.rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, field, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    };

    const toUv = (x, y) => {
      const aspect = view.width / view.height;
      return [(x / view.width - 0.5) * aspect, -(y / view.height - 0.5)];
    };

    const live = () => {
      const t = blend.t >= 1 ? 1 : blend.t * blend.t * (3 - 2 * blend.t);
      return {
        wave: mixRgb(blend.fromWave, blend.toWave, t),
        background: mixRgb(blend.fromBg, blend.toBg, t),
        palette: Array.from({ length: Math.max(blend.fromPalette.length, blend.toPalette.length) }, (_, i) =>
          mixRgb(
            blend.fromPalette[Math.min(i, blend.fromPalette.length - 1)] || [0, 0, 0],
            blend.toPalette[Math.min(i, blend.toPalette.length - 1)] || [0, 0, 0],
            t
          )
        ),
        amplitude: lerp(blend.fromAmp, blend.toAmp, t),
        contrast: lerp(blend.fromContrast, blend.toContrast, t),
        brightness: lerp(blend.fromBrightness, blend.toBrightness, t),
        speed: lerp(blend.fromSpeed, blend.toSpeed, t),
        strength: lerp(blend.fromStrength, blend.toStrength, t)
      };
    };

    const render = () => {
      if (lost) return;
      const expected = Math.max(1, Math.round(settings.pixelSize * view.ratio));
      if (expected !== view.cell) allocate();
      const paint = live();

      let trailCount = 0;
      for (let i = 0; i < trailPoints.length && trailCount < MAX_TRAIL; i++) {
        const point = trailPoints[i];
        if (point.weight <= 0.01) continue;
        trailData.set([point.x, point.y, point.weight], trailCount * 3);
        trailCount++;
      }
      let rippleCount = 0;
      for (let i = ripples.length - 1; i >= 0 && rippleCount < MAX_RIPPLES; i--) {
        rippleData.set([ripples[i].x, ripples[i].y, ripples[i].age, 1], rippleCount * 4);
        rippleCount++;
      }

      const eased = settings.intro && !reduce ? state.reveal * state.reveal * (3 - 2 * state.reveal) : 1;

      gl.bindVertexArray(vao);
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.viewport(0, 0, view.cols, view.rows);
      gl.useProgram(wave.program);
      const w = wave.uniforms;
      gl.uniform2f(w.uResolution, canvas.width / view.ratio, canvas.height / view.ratio);
      gl.uniform1f(w.uCell, view.cellCss);
      gl.uniform1f(w.uTime, state.time);
      gl.uniform1f(w.uWaveSpeed, paint.speed);
      gl.uniform1f(w.uWaveFrequency, settings.waveFrequency);
      gl.uniform1f(w.uWaveAmplitude, paint.amplitude);
      gl.uniform1f(w.uScale, settings.scale);
      gl.uniform1f(w.uContrast, paint.contrast);
      gl.uniform1f(w.uBrightness, paint.brightness);
      gl.uniform1i(w.uEffect, settings.effect);
      gl.uniform1f(w.uRadius, settings.mouseRadius);
      gl.uniform1f(w.uStrength, paint.strength);
      gl.uniform3fv(w.uTrail, trailData);
      gl.uniform1i(w.uTrailCount, trailCount);
      gl.uniform4fv(w.uRipples, rippleData);
      gl.uniform1i(w.uRippleCount, rippleCount);
      gl.uniform1f(w.uIntro, eased);
      gl.uniform1f(w.uReach, 0.5 * Math.hypot(view.width / view.height, 1) + 0.45);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(dither.program);
      const d = dither.uniforms;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, field);
      gl.uniform1i(d.uField, 0);
      gl.uniform2i(d.uFieldSize, view.cols, view.rows);
      gl.uniform1f(d.uCellDevice, view.cell);
      gl.uniform1i(d.uMode, settings.mode);
      gl.uniform1f(d.uColorNum, settings.colorNum);
      gl.uniform3fv(d.uWave, paint.wave);
      const transparent = settings.backgroundColor === "transparent";
      gl.uniform3fv(d.uBackground, transparent ? [0, 0, 0] : paint.background);
      gl.uniform1f(d.uTransparent, transparent ? 1 : 0);
      paint.palette.forEach((value, index) => paletteData.set(value, index * 3));
      gl.uniform3fv(d.uPalette, paletteData);
      gl.uniform1i(d.uPaletteCount, paint.palette.length);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const clearPointer = () => {
      pointer.inside = false;
      pointer.set = false;
    };

    const frame = (now) => {
      raf = 0;
      if (!visible || document.hidden || lost) return;
      const dt = last ? clamp((now - last) / 1000, 0.0005, 0.05) : 1 / 60;
      last = now;
      if (!settings.disableAnimation && !reduce) state.time += dt;
      if (blend.t < 1) blend.t = Math.min(1, blend.t + dt / THEME_BLEND_SECONDS);

      const engaged = settings.enableMouseInteraction && pointer.inside && !reduce;
      state.presence += ((engaged ? 1 : 0) - state.presence) * (1 - Math.exp(-dt / (engaged ? 0.12 : 0.35)));
      if (pointer.set) {
        const [tx, ty] = toUv(pointer.x, pointer.y);
        const follow = 1 - Math.exp(-dt / 0.06);
        const moved = Math.hypot(tx - state.hx, ty - state.hy);
        state.hx += (tx - state.hx) * follow;
        state.hy += (ty - state.hy) * follow;
        const decay = Math.exp(-dt / (0.08 + settings.trail * 0.7));
        trailPoints.forEach((point) => {
          point.weight *= decay;
        });
        const head = trailPoints[0];
        if (!head || Math.hypot(head.x - state.hx, head.y - state.hy) > 0.012 || moved > 0.012) {
          trailPoints.unshift({ x: state.hx, y: state.hy, weight: state.presence });
        } else {
          head.x = state.hx;
          head.y = state.hy;
          head.weight = state.presence;
        }
        if (settings.trail <= 0.001) trailPoints.length = Math.min(trailPoints.length, 1);
        while (
          trailPoints.length > MAX_TRAIL ||
          (trailPoints.length > 1 && trailPoints[trailPoints.length - 1].weight < 0.01)
        ) {
          trailPoints.pop();
        }
      }

      for (let i = ripples.length - 1; i >= 0; i--) {
        ripples[i].age += dt;
        if (ripples[i].age >= RIPPLE_SECONDS) ripples.splice(i, 1);
      }

      if (!settings.intro || reduce) state.reveal = 1;
      else if (state.reveal < 1) state.reveal = Math.min(1, state.reveal + dt / INTRO_SECONDS);

      render();
      const busy =
        blend.t < 1 ||
        !settings.disableAnimation ||
        state.reveal < 1 ||
        ripples.length > 0 ||
        state.presence > 0.002 ||
        trailPoints.some((point) => point.weight > 0.01);
      if (busy && !reduce) raf = requestAnimationFrame(frame);
      else if (busy && reduce && blend.t < 1) raf = requestAnimationFrame(frame);
      else last = 0;
    };

    const wake = () => {
      if (!raf && visible && !document.hidden && !lost) raf = requestAnimationFrame(frame);
    };

    const resize = () => {
      const width = Math.max(1, host.clientWidth || window.innerWidth || 1);
      const height = Math.max(1, host.clientHeight || window.innerHeight || 1);
      const ratio = Math.min(settings.dpr || window.devicePixelRatio || 1, 1.5);
      view.width = width;
      view.height = height;
      canvas.width = Math.max(1, Math.round(width * ratio));
      canvas.height = Math.max(1, Math.round(height * ratio));
      view.ratio = canvas.width / width;
      allocate();
      render();
      wake();
    };

    const locate = (event) => {
      const rect = host.getBoundingClientRect();
      pointer.x = event.clientX - rect.left;
      pointer.y = event.clientY - rect.top;
      pointer.inside = pointer.x >= 0 && pointer.y >= 0 && pointer.x <= rect.width && pointer.y <= rect.height;
      if (pointer.inside && !pointer.set) {
        const [x, y] = toUv(pointer.x, pointer.y);
        state.hx = x;
        state.hy = y;
        pointer.set = true;
      }
    };

    const onPointerMove = (event) => {
      if (!isMouseEvent(event)) {
        clearPointer();
        return;
      }
      if (!settings.enableMouseInteraction || reduce) return;
      locate(event);
      wake();
    };

    const onPointerDown = (event) => {
      if (!isMouseEvent(event)) {
        clearPointer();
        return;
      }
      if (!settings.clickRipple || reduce) return;
      locate(event);
      if (!pointer.inside) return;
      const [x, y] = toUv(pointer.x, pointer.y);
      ripples.push({ x, y, age: 0 });
      if (ripples.length > MAX_RIPPLES) ripples.shift();
      wake();
    };

    const onPointerUp = (event) => {
      if (!isMouseEvent(event)) clearPointer();
    };

    const onPointerLeave = () => {
      pointer.inside = false;
    };

    const onVisibility = () => {
      last = 0;
      if (document.hidden) {
        cancelAnimationFrame(raf);
        raf = 0;
        return;
      }
      wake();
    };

    const onReduceChange = () => {
      reduce = reduceMotion();
      if (reduce) {
        trailPoints.length = 0;
        ripples.length = 0;
        clearPointer();
        state.presence = 0;
        state.reveal = 1;
        render();
      }
      last = 0;
      wake();
    };

    const release = (requeue = false) => {
      if (!alive) return;
      alive = false;
      lost = true;
      cancelAnimationFrame(raf);
      raf = 0;
      instances.delete(api);
      resizeObserver.disconnect();
      intersection.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      window.removeEventListener("resize", resize);
      document.documentElement.removeEventListener("pointerleave", onPointerLeave);
      document.removeEventListener("visibilitychange", onVisibility);
      reduceQuery?.removeEventListener?.("change", onReduceChange);
      canvas.removeEventListener("webglcontextlost", onLost);
      try {
        gl.getExtension("WEBGL_lose_context")?.loseContext();
      } catch (_) {
        /* ignore */
      }
      canvas.remove();
      delete host.dataset.ditherMounted;
      if (requeue && host.isConnected) mount(host);
    };

    const onLost = (event) => {
      event.preventDefault();
      release(true);
    };

    const api = { host, applyTheme, render, wake };
    instances.add(api);

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(host);
    const intersection = new IntersectionObserver((entries) => {
      visible = entries.some((entry) => entry.isIntersecting);
      if (visible) {
        last = 0;
        wake();
      } else {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    });
    intersection.observe(host);
    const reduceQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    window.addEventListener("pointercancel", onPointerUp, { passive: true });
    window.addEventListener("resize", resize, { passive: true });
    document.documentElement.addEventListener("pointerleave", onPointerLeave);
    document.addEventListener("visibilitychange", onVisibility);
    reduceQuery?.addEventListener?.("change", onReduceChange);
    canvas.addEventListener("webglcontextlost", onLost);
    resize();
    if (reduce) render();
    return host;
  };

  const setTheme = (theme, options = {}) => {
    currentTheme = themeName(theme);
    Object.assign(settings, normalize(themePack(currentTheme)));
    const immediate = options.immediate === true || reduceMotion();
    instances.forEach((instance) => instance.applyTheme(immediate));
    return currentTheme;
  };

  const boot = () => {
    const hosts = [...document.querySelectorAll("[data-dither]")];
    if (hosts.length) hosts.forEach((host) => mount(host));
    else mount();
  };

  const watchTheme = () => {
    new MutationObserver(() => {
      const next = isDark() ? "dark" : "light";
      if (next === currentTheme) return;
      setTheme(next);
    }).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  };

  const schedule = () => {
    const run = () => {
      watchTheme();
      boot();
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run, { once: true });
    else run();
  };

  window.RCDither = { mount, setTheme, LIGHT, DARK };

  schedule();
})();

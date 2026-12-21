/* Specular Button — ported from React Bits (https://reactbits.dev/components/specular-button), MIT + Commons Clause, Copyright (c) 2026 David Haz.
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
 * Lean vanilla port for this static site. Mounts on [data-specular-button]
 * anchors/buttons. Mouse follow only when pointerType === "mouse" / fine pointer.
 */
(() => {
  const loadCss = () => {
    const script = document.currentScript || [...document.scripts].find((node) => node.src && node.src.includes("specular-button.js"));
    if (!script?.src) return;
    const href = new URL("../css/specular-button.css?v=1", script.src).href;
    if (document.querySelector(`link[data-ui-css="specular-button.css"]`)) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.dataset.uiCss = "specular-button.css";
    document.head.appendChild(link);
  };
  loadCss();

  const themeGold = () => (document.documentElement.classList.contains("dark") ? "#e5b84b" : "#eab308");
  const PAD = 24;
  const TAU = Math.PI * 2;

  const VERTEX = `#version 300 es
in vec2 aPosition;
void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

  const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uCenter;
uniform vec2 uHalf;
uniform float uRadius;
uniform float uPx;
uniform float uSpot;
uniform vec2 uEntry;
uniform vec3 uLineColor;
uniform vec3 uBaseColor;
uniform float uIntensity;
uniform vec2 uWindow;
uniform float uThickness;
uniform float uGlow;
out vec4 outColor;

float roundedBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

float loopPosition(vec2 p, vec2 b, float r) {
  vec2 inner = b - r;
  float arc = 1.5707963 * r;
  float quarter = inner.x + inner.y + arc;
  vec2 a = abs(p);
  vec2 q = a - inner;
  float s = q.x > 0.0 && q.y > 0.0
    ? inner.y + atan(q.y, q.x) * r
    : (q.x > q.y ? min(a.y, inner.y) : inner.y + arc + inner.x - min(a.x, inner.x));
  if (p.x < 0.0) s = p.y >= 0.0 ? 2.0 * quarter - s : 2.0 * quarter + s;
  else if (p.y < 0.0) s = 4.0 * quarter - s;
  return s / max(4.0 * quarter, 0.0001);
}

float lobe(float position, float center) {
  float gap = abs(fract(position - center + 0.5) - 0.5);
  return 1.0 - smoothstep(uWindow.x, uWindow.x + uWindow.y, gap);
}

void main() {
  vec2 p = gl_FragCoord.xy - uCenter;
  float d = roundedBox(p, uHalf, uRadius);
  float position = loopPosition(p, uHalf, uRadius);
  float key = lobe(position, uSpot);
  float back = lobe(position, uSpot + 0.5);
  float streak = key + back * 0.45;
  float width = max(uThickness * uPx * mix(1.0, max(key, back), 0.6), 0.35);
  float band = smoothstep(-width - 0.6, -width + 0.6, d) * (1.0 - smoothstep(-0.6, 0.6, d));
  float hair = smoothstep(-uPx - 0.6, -uPx + 0.6, d) * (1.0 - smoothstep(-0.6, 0.6, d));
  float inside = 1.0 - smoothstep(-0.6, 0.6, d);
  vec2 pool = (p - uEntry) / (uHalf.y * vec2(1.6, 1.1));
  float glow = streak * 0.2 * exp(-abs(d + width * 0.5) / (5.0 * uPx)) + inside * 0.08 * exp(-dot(pool, pool));
  float light = clamp((band * streak + glow * uGlow) * uIntensity, 0.0, 1.0);
  vec4 base = vec4(uBaseColor, 1.0) * hair * 0.6;
  outColor = vec4(uLineColor, 1.0) * light + base * (1.0 - light);
}`;

  const UNIFORMS = [
    "uCenter",
    "uHalf",
    "uRadius",
    "uPx",
    "uSpot",
    "uEntry",
    "uLineColor",
    "uBaseColor",
    "uIntensity",
    "uWindow",
    "uThickness",
    "uGlow"
  ];

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const wrap = (value) => value - Math.floor(value);
  const num = (value, fallback) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  };

  const loopPosition = (x, y, halfX, halfY, r) => {
    const innerX = halfX - r;
    const innerY = halfY - r;
    const arc = (Math.PI / 2) * r;
    const quarter = innerX + innerY + arc;
    const ax = Math.abs(x);
    const ay = Math.abs(y);
    const qx = ax - innerX;
    const qy = ay - innerY;
    let s;
    if (qx > 0 && qy > 0) s = innerY + Math.atan2(qy, qx) * r;
    else if (qx > qy) s = Math.min(ay, innerY);
    else s = innerY + arc + innerX - Math.min(ax, innerX);
    if (x < 0) s = y >= 0 ? 2 * quarter - s : 2 * quarter + s;
    else if (y < 0) s = 4 * quarter - s;
    return wrap(s / Math.max(4 * quarter, 0.0001));
  };

  const rimPoint = (position, halfX, halfY, r) => {
    const innerX = halfX - r;
    const innerY = halfY - r;
    const arc = (Math.PI / 2) * r;
    const quarter = innerX + innerY + arc;
    let s = wrap(position) * 4 * quarter;
    let signX = 1;
    let signY = 1;
    if (s > 3 * quarter) {
      s = 4 * quarter - s;
      signY = -1;
    } else if (s > 2 * quarter) {
      s -= 2 * quarter;
      signX = -1;
      signY = -1;
    } else if (s > quarter) {
      s = 2 * quarter - s;
      signX = -1;
    }
    let x = innerX - (s - innerY - arc);
    let y = halfY;
    if (s <= innerY) {
      x = halfX;
      y = s;
    } else if (s <= innerY + arc) {
      const angle = (s - innerY) / Math.max(r, 0.0001);
      x = innerX + Math.cos(angle) * r;
      y = innerY + Math.sin(angle) * r;
    }
    return [x * signX, y * signY];
  };

  const compile = (gl, type, source) => {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
    gl.deleteShader(shader);
    return null;
  };

  const link = (gl) => {
    const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
    const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
    const program = gl.createProgram();
    if (!vertex || !fragment || !program) return null;
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.bindAttribLocation(program, 0, "aPosition");
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program;
    gl.deleteProgram(program);
    return null;
  };

  const finePointer = () => window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  const readSettings = (el) => ({
    radius: Math.max(0, num(el.dataset.sbRadius, 999)),
    lineColor: el.dataset.sbLine || themeGold(),
    baseColor: el.dataset.sbBase || "#55564f",
    intensity: Math.max(0, num(el.dataset.sbIntensity, 1)),
    idleIntensity: clamp(num(el.dataset.sbIdle, 0.55), 0, 1),
    shineSize: Math.max(0, num(el.dataset.sbShine, 10)),
    shineFade: Math.max(0, num(el.dataset.sbFade, 34)),
    thickness: Math.max(0, num(el.dataset.sbThickness, 1.2)),
    glow: Math.max(0, num(el.dataset.sbGlow, 1)),
    speed: num(el.dataset.sbSpeed, 0.35),
    followMouse: el.dataset.sbFollow !== "false",
    proximity: Math.max(1, num(el.dataset.sbProximity, 250)),
    // Traveling edge light on by default (React Bits Specular look). Opt out with data-sb-auto="false".
    autoAnimate: el.dataset.sbAuto !== "false",
    disabled: el.matches(":disabled, [aria-disabled='true']")
  });

  // Logical concurrent Specular lights (React Bits edge animation). All buttons share
  // ONE WebGL2 context and blit into per-button 2D canvases, so raising this to 16 does
  // not burn the browser WebGL budget that Neon Glyphs / Dither / Reflective Card need.
  const MAX_ACTIVE_LIGHTS = 16;
  const activeLights = new Set();
  const waitingLights = new Set();

  const visibilityScore = (el) => {
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return -Infinity;
    const viewTop = 0;
    const viewBottom = window.innerHeight || 1;
    const overlap = Math.min(rect.bottom, viewBottom) - Math.max(rect.top, viewTop);
    if (overlap <= 0) return -Math.min(Math.abs(rect.top - viewBottom), Math.abs(rect.bottom - viewTop));
    const mid = (rect.top + rect.bottom) / 2;
    const center = viewBottom / 2;
    return overlap * 1000 - Math.abs(mid - center);
  };

  const styleSpecularButton = (el) => {
    const size = el.dataset.sbSize || "md";
    el.classList.add("specular-button", `specular-button--${size}`);
    const tint = el.dataset.sbTint || themeGold();
    const tintOpacity = clamp(num(el.dataset.sbTintOpacity, 1), 0, 1);
    const blur = Math.max(0, num(el.dataset.sbBlur, 0));
    const textColor = el.dataset.sbText || "#0f0f0e";
    const radius = Math.max(0, num(el.dataset.sbRadius, 999));
    el.style.setProperty("--sb-radius", `${radius}px`);
    el.style.setProperty("--sb-tint", tint);
    el.style.setProperty("--sb-tint-opacity", String(tintOpacity));
    el.style.setProperty("--sb-blur", `${blur}px`);
    el.style.setProperty("--sb-text-color", textColor);
    el.style.color = textColor;
    let label = el.querySelector(".specular-button__label");
    if (!label) {
      label = document.createElement("span");
      label.className = "specular-button__label";
      while (el.firstChild) label.append(el.firstChild);
      el.append(label);
    }
    return label;
  };

  const isPinnedCta = (el) => el.classList.contains("specular-button--cta") || el.hasAttribute("data-sb-pin");

  // Shared WebGL renderer — one context for every Specular button on the page.
  let sharedRenderer = null;

  const createSharedRenderer = () => {
    const glCanvas = document.createElement("canvas");
    const gl = glCanvas.getContext("webgl2", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: true
    });
    if (!gl) return null;

    let program = link(gl);
    if (!program) return null;
    let uniforms = {};
    for (const name of UNIFORMS) uniforms[name] = gl.getUniformLocation(program, name);
    let buffer = gl.createBuffer();
    let vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    const probe = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    const colors = new Map();

    const toRgb = (value) => {
      if (colors.has(value)) return colors.get(value);
      let rgb = [1, 1, 1];
      if (probe) {
        probe.clearRect(0, 0, 1, 1);
        probe.fillStyle = "#000000";
        probe.fillStyle = value;
        probe.fillRect(0, 0, 1, 1);
        const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
        rgb = [r / 255, g / 255, b / 255];
      }
      colors.set(value, rgb);
      return rgb;
    };

    const rebuild = () => {
      program = link(gl);
      if (!program) return false;
      uniforms = {};
      for (const name of UNIFORMS) uniforms[name] = gl.getUniformLocation(program, name);
      buffer = gl.createBuffer();
      vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.bindVertexArray(null);
      colors.clear();
      return true;
    };

    const blit = (outCanvas, outCtx, view, spot, level, press, s) => {
      if (gl.isContextLost() || !program) return;
      const { width, height, ratio } = view;
      const pixelW = Math.max(1, Math.round((width + PAD * 2) * ratio));
      const pixelH = Math.max(1, Math.round((height + PAD * 2) * ratio));
      if (glCanvas.width !== pixelW || glCanvas.height !== pixelH) {
        glCanvas.width = pixelW;
        glCanvas.height = pixelH;
      }
      if (outCanvas.width !== pixelW || outCanvas.height !== pixelH) {
        outCanvas.width = pixelW;
        outCanvas.height = pixelH;
      }
      const scaleX = pixelW / (width + PAD * 2);
      const scaleY = pixelH / (height + PAD * 2);
      gl.viewport(0, 0, pixelW, pixelH);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(program);
      gl.uniform2f(uniforms.uCenter, (PAD + width / 2) * scaleX, (PAD + height / 2) * scaleY);
      gl.uniform2f(uniforms.uHalf, (width / 2) * scaleX, (height / 2) * scaleY);
      gl.uniform1f(uniforms.uRadius, Math.min(s.radius, width / 2, height / 2) * scaleX);
      gl.uniform1f(uniforms.uPx, ratio);
      const r = Math.min(s.radius, width / 2, height / 2);
      const [rimX, rimY] = rimPoint(spot, width / 2, height / 2, r);
      const pull = 1 - Math.min(0.35 * (height / 2), Math.hypot(rimX, rimY)) / Math.max(Math.hypot(rimX, rimY), 0.0001);
      gl.uniform1f(uniforms.uSpot, spot);
      gl.uniform2f(uniforms.uEntry, rimX * pull * scaleX, rimY * pull * scaleY);
      gl.uniform3fv(uniforms.uLineColor, toRgb(s.lineColor));
      gl.uniform3fv(uniforms.uBaseColor, toRgb(s.baseColor));
      gl.uniform1f(uniforms.uIntensity, s.intensity * (level + press * 0.8));
      gl.uniform2f(uniforms.uWindow, s.shineSize / 360 + press * 0.06, s.shineFade / 360 + 0.0001);
      gl.uniform1f(uniforms.uThickness, s.thickness);
      gl.uniform1f(uniforms.uGlow, s.glow);
      gl.bindVertexArray(vao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null);
      outCtx.clearRect(0, 0, pixelW, pixelH);
      outCtx.drawImage(glCanvas, 0, 0);
    };

    glCanvas.addEventListener("webglcontextlost", (event) => {
      event.preventDefault();
    });
    glCanvas.addEventListener("webglcontextrestored", () => {
      if (rebuild()) {
        for (const el of activeLights) el.__specularLight?.wake();
      }
    });

    return { blit, rebuild, gl };
  };

  const getSharedRenderer = () => {
    if (sharedRenderer && !sharedRenderer.gl.isContextLost()) return sharedRenderer;
    sharedRenderer = createSharedRenderer();
    return sharedRenderer;
  };

  function attachSpecularLight(el) {
    if (el.__specularLight) return el.__specularLight;
    if (activeLights.size >= MAX_ACTIVE_LIGHTS && !isPinnedCta(el)) {
      waitingLights.add(el);
      return null;
    }

    if (activeLights.size >= MAX_ACTIVE_LIGHTS && isPinnedCta(el)) {
      for (const other of activeLights) {
        if (!isPinnedCta(other)) {
          other.__specularLight?.release(true);
          break;
        }
      }
      if (activeLights.size >= MAX_ACTIVE_LIGHTS) return null;
    }

    const shared = getSharedRenderer();
    if (!shared) return null;

    const canvas = document.createElement("canvas");
    canvas.className = "specular-button__light";
    canvas.setAttribute("aria-hidden", "true");
    el.prepend(canvas);
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      canvas.remove();
      return null;
    }

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const view = { width: 1, height: 1, ratio: 1 };
    const pointer = { x: 0, y: 0, known: false, mouse: false };
    const state = { spot: 0, level: 0, press: 0, ready: false };
    let settings = readSettings(el);
    let raf = 0;
    let last = 0;
    let alive = true;

    const cornerRadius = (s) => Math.min(s.radius, view.width / 2, view.height / 2);

    const restSpot = (s) => {
      const r = cornerRadius(s);
      const inset = r * (1 - Math.SQRT1_2);
      return loopPosition(inset - view.width / 2, view.height / 2 - inset, view.width / 2, view.height / 2, r);
    };

    const aim = (s) => {
      if (!s.followMouse || s.disabled || !pointer.known || !pointer.mouse || !finePointer()) return null;
      const rect = el.getBoundingClientRect();
      const scale = rect.width / view.width || 1;
      const halfX = view.width / 2;
      const halfY = view.height / 2;
      const x = (pointer.x - rect.left - rect.width / 2) / scale;
      const y = (rect.top + rect.height / 2 - pointer.y) / scale;
      const distance = Math.hypot(Math.max(Math.abs(x) - halfX, 0), Math.max(Math.abs(y) - halfY, 0));
      const t = clamp(1 - distance / s.proximity, 0, 1);
      const near = t * t * (3 - 2 * t);
      const nearest = loopPosition(x, y, halfX, halfY, cornerRadius(s));
      if (distance > 0) return { spot: nearest, near };
      const depth = clamp(Math.min(halfX - Math.abs(x), halfY - Math.abs(y)) / (halfY * 0.8), 0, 1);
      const sway = restSpot(s) - (x / halfX) * 0.06 - (y / halfY) * 0.02;
      const offset = sway - nearest - Math.round(sway - nearest);
      return { spot: wrap(nearest + offset * depth * depth * (3 - 2 * depth)), near };
    };

    const draw = (s) => {
      if (!alive) return;
      const renderer = getSharedRenderer();
      if (!renderer) return;
      renderer.blit(canvas, ctx, view, state.spot, state.level, state.press, s);
    };

    const frame = (now) => {
      raf = 0;
      if (!alive) return;
      settings = readSettings(el);
      const s = settings;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      const target = aim(s);
      const spinning = s.autoAnimate && !reduce;
      const steering = !!target && target.near > 0;
      if (!state.ready) {
        state.spot = restSpot(s);
        state.level = s.autoAnimate ? 1 : s.idleIntensity;
        state.ready = true;
      }
      let diff = 0;
      if (spinning && !steering) state.spot = wrap(state.spot + (s.speed / TAU) * dt);
      else {
        diff = (steering ? target.spot : restSpot(s)) - state.spot;
        diff -= Math.round(diff);
        state.spot = wrap(state.spot + diff * (1 - Math.exp(-dt * 8)));
      }
      const level = s.autoAnimate ? 1 : s.idleIntensity + (1 - s.idleIntensity) * (target ? target.near : 0);
      state.level += (level - state.level) * (1 - Math.exp(-dt * 7));
      state.press *= Math.exp(-dt * 5);
      draw(s);
      const settling = Math.abs(diff) > 0.0002 || Math.abs(level - state.level) > 0.001 || state.press > 0.002;
      if (settling || (spinning && !steering)) raf = requestAnimationFrame(frame);
      else last = 0;
    };

    const wake = () => {
      if (!raf && alive) raf = requestAnimationFrame(frame);
    };

    const measure = (entry) => {
      if (!alive) return;
      const box = entry?.borderBoxSize?.[0];
      view.width = Math.max(1, box ? box.inlineSize : el.offsetWidth);
      view.height = Math.max(1, box ? box.blockSize : el.offsetHeight);
      view.ratio = Math.min(window.devicePixelRatio || 1, 3);
      if (state.ready) draw(settings);
      wake();
    };

    const onPointerMove = (event) => {
      if (event.pointerType !== "mouse") {
        pointer.mouse = false;
        return;
      }
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.known = true;
      pointer.mouse = true;
      wake();
    };

    const onPointerDown = (event) => {
      if (event.pointerType === "mouse") {
        pointer.x = event.clientX;
        pointer.y = event.clientY;
        pointer.known = true;
        pointer.mouse = true;
        if (!settings.disabled) state.press = 1;
        wake();
      }
    };

    const onPointerEnd = (event) => {
      if (event.pointerType === "mouse") return;
      pointer.known = false;
      pointer.mouse = false;
      wake();
    };

    const onPointerLeave = () => {
      pointer.known = false;
      pointer.mouse = false;
      wake();
    };

    const resizeObserver = new ResizeObserver((entries) => measure(entries[entries.length - 1]));
    resizeObserver.observe(el);

    const flushWaiters = () => {
      const ordered = [...waitingLights]
        .filter((waiter) => {
          if (waiter.isConnected && waiter.__specularWantLight) return true;
          waitingLights.delete(waiter);
          return false;
        })
        .sort((a, b) => visibilityScore(b) - visibilityScore(a));
      for (const waiter of ordered) {
        if (activeLights.size >= MAX_ACTIVE_LIGHTS) break;
        waitingLights.delete(waiter);
        attachSpecularLight(waiter);
      }
    };

    const release = (requeue = false) => {
      if (!alive) return;
      alive = false;
      cancelAnimationFrame(raf);
      raf = 0;
      resizeObserver.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerEnd);
      window.removeEventListener("pointercancel", onPointerEnd);
      document.documentElement.removeEventListener("pointerleave", onPointerLeave);
      el.removeEventListener("pointerdown", onPointerDown);
      canvas.remove();
      activeLights.delete(el);
      delete el.__specularLight;
      if (requeue && el.__specularWantLight) waitingLights.add(el);
      flushWaiters();
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerup", onPointerEnd, { passive: true });
    window.addEventListener("pointercancel", onPointerEnd, { passive: true });
    document.documentElement.addEventListener("pointerleave", onPointerLeave);
    el.addEventListener("pointerdown", onPointerDown);

    const api = { release, wake, measure };
    el.__specularLight = api;
    activeLights.add(el);
    waitingLights.delete(el);
    measure();
    return api;
  }

  function mountSpecularButton(el) {
    if (el.dataset.specularReady) return;
    el.dataset.specularReady = "1";
    styleSpecularButton(el);
    el.__specularWantLight = false;

    const setWanted = (wanted) => {
      el.__specularWantLight = wanted;
      if (wanted) {
        if (!el.__specularLight) {
          if (activeLights.size >= MAX_ACTIVE_LIGHTS && !isPinnedCta(el)) {
            let weakest = null;
            let weakestScore = Infinity;
            for (const other of activeLights) {
              if (isPinnedCta(other)) continue;
              const score = visibilityScore(other);
              if (score < weakestScore) {
                weakestScore = score;
                weakest = other;
              }
            }
            if (weakest && visibilityScore(el) > weakestScore) {
              weakest.__specularLight?.release(true);
            }
          }
          attachSpecularLight(el);
        } else el.__specularLight.wake();
      } else if (el.__specularLight && !isPinnedCta(el)) {
        el.__specularLight.release(false);
      } else if (!wanted) {
        waitingLights.delete(el);
      }
    };

    const intersection = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((entry) => entry.isIntersecting);
        setWanted(visible);
      },
      { rootMargin: "80px 0px", threshold: [0, 0.01, 0.25, 0.5, 1] }
    );
    intersection.observe(el);

    if (isPinnedCta(el)) {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.bottom > 0 && rect.top < window.innerHeight) setWanted(true);
    }
  }

  const mountAll = (root = document) => {
    root.querySelectorAll("[data-specular-button]").forEach(mountSpecularButton);
  };

  const restyleMounted = () => {
    document.querySelectorAll("[data-specular-button][data-specular-ready]").forEach((el) => {
      styleSpecularButton(el);
      el.__specularLight?.wake();
    });
  };

  new MutationObserver(restyleMounted).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"]
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => mountAll(), { once: true });
  } else {
    mountAll();
  }
  window.SpecularButton = { mount: mountSpecularButton, mountAll };
})();

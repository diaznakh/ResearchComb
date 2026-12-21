/* Particle Rays — lightweight Canvas 2D gold rays and drifting dust.
 * Inspired by React Bits Particle Rays; kept to ~80–200 particles for static sites.
 */
(() => {
  const loadCss = () => {
    const script = document.currentScript || [...document.scripts].find((node) => node.src && node.src.includes("particle-rays.js"));
    if (!script?.src) return;
    const href = new URL("../css/particle-rays.css?v=2", script.src).href;
    if (document.querySelector(`link[data-ui-css="particle-rays.css"]`)) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.dataset.uiCss = "particle-rays.css";
    document.head.appendChild(link);
  };
  loadCss();

  const reduceMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const isDark = () => document.documentElement.classList.contains("dark");
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const num = (value, fallback) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  };

  const themePaint = () => {
    if (isDark()) {
      return {
        gold: [229, 184, 75],
        ray: 0.16,
        dust: 0.55,
        wash: 0.18,
        spark: 0.85
      };
    }
    return {
      gold: [234, 179, 8],
      ray: 0.14,
      dust: 0.4,
      wash: 0.14,
      spark: 0.6
    };
  };

  const mount = (host) => {
    if (host.dataset.prMounted === "1") return;
    host.dataset.prMounted = "1";

    if (reduceMotion()) {
      host.classList.add("is-particle-rays-static");
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.className = "particle-rays";
    canvas.setAttribute("aria-hidden", "true");
    host.prepend(canvas);
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) {
      canvas.remove();
      host.classList.add("is-particle-rays-static");
      return;
    }

    const intensity = clamp(num(host.dataset.prIntensity, 1), 0.2, 1.6);
    const count = Math.round(clamp(num(host.dataset.prCount, 128), 80, 200));
    const view = { w: 1, h: 1, dpr: 1 };
    const pointer = { x: 0, y: 0, active: false };
    const ripples = [];
    const sparks = [];
    let particles = [];
    let rays = [];
    let raf = 0;
    let running = false;
    let visible = true;
    let last = 0;
    let paint = themePaint();

    const makeParticle = () => ({
      x: Math.random(),
      y: Math.random(),
      r: 0.6 + Math.random() * 1.6,
      vx: (Math.random() - 0.5) * 0.018,
      vy: -0.012 - Math.random() * 0.028,
      a: 0.25 + Math.random() * 0.55,
      tw: Math.random() * Math.PI * 2
    });

    const makeRays = () => {
      const n = 7;
      rays = Array.from({ length: n }, (_, i) => ({
        angle: -Math.PI * 0.72 + (i / (n - 1)) * Math.PI * 0.95,
        width: 0.045 + (i % 3) * 0.018,
        drift: 0.04 + (i % 4) * 0.015,
        phase: i * 0.7
      }));
    };

    const resize = () => {
      const rect = host.getBoundingClientRect();
      view.w = Math.max(1, rect.width);
      view.h = Math.max(1, rect.height);
      view.dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(view.w * view.dpr);
      canvas.height = Math.round(view.h * view.dpr);
      canvas.style.width = `${view.w}px`;
      canvas.style.height = `${view.h}px`;
      ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    };

    const rgba = (alpha) => `rgba(${paint.gold[0]}, ${paint.gold[1]}, ${paint.gold[2]}, ${alpha})`;

    const drawWash = () => {
      const g = ctx.createRadialGradient(view.w * 0.5, view.h * 0.12, 8, view.w * 0.5, view.h * 0.2, Math.max(view.w, view.h) * 0.72);
      g.addColorStop(0, rgba(paint.wash * intensity));
      g.addColorStop(1, rgba(0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, view.w, view.h);
    };

    const drawRays = (time) => {
      const ox = view.w * 0.5;
      const oy = view.h * -0.04;
      const len = Math.hypot(view.w, view.h) * 1.15;
      rays.forEach((ray) => {
        const sway = Math.sin(time * ray.drift + ray.phase) * 0.045;
        const angle = ray.angle + sway;
        const x2 = ox + Math.cos(angle) * len;
        const y2 = oy + Math.sin(angle) * len;
        const nx = Math.cos(angle + Math.PI / 2) * view.w * ray.width;
        const ny = Math.sin(angle + Math.PI / 2) * view.h * ray.width;
        const grad = ctx.createLinearGradient(ox, oy, x2, y2);
        grad.addColorStop(0, rgba(paint.ray * intensity));
        grad.addColorStop(0.45, rgba(paint.ray * 0.45 * intensity));
        grad.addColorStop(1, rgba(0));
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(x2 + nx, y2 + ny);
        ctx.lineTo(x2 - nx, y2 - ny);
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();
      });
    };

    const drawDust = (dt, time) => {
      particles.forEach((p) => {
        p.x += p.vx * dt * 18;
        p.y += p.vy * dt * 18;
        p.tw += dt * 1.6;
        if (p.y < -0.04) {
          p.y = 1.04;
          p.x = Math.random();
        }
        if (p.x < -0.04) p.x = 1.04;
        if (p.x > 1.04) p.x = -0.04;
        const alpha = p.a * paint.dust * intensity * (0.65 + 0.35 * Math.sin(p.tw + time));
        ctx.beginPath();
        ctx.fillStyle = rgba(alpha);
        ctx.arc(p.x * view.w, p.y * view.h, p.r, 0, Math.PI * 2);
        ctx.fill();
      });
    };

    const drawSparks = (dt) => {
      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const s = sparks[i];
        s.life -= dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        if (s.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.fillStyle = rgba(paint.spark * (s.life / s.max) * intensity);
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const drawRipples = (dt) => {
      for (let i = ripples.length - 1; i >= 0; i -= 1) {
        const ripple = ripples[i];
        ripple.life -= dt;
        ripple.radius += ripple.speed * dt;
        if (ripple.life <= 0) {
          ripples.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.strokeStyle = rgba(0.28 * (ripple.life / ripple.max) * intensity);
        ctx.lineWidth = 1.25;
        ctx.arc(ripple.x, ripple.y, ripple.radius, 0, Math.PI * 2);
        ctx.stroke();
      }
    };

    const frame = (now) => {
      raf = 0;
      if (!running) return;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      const time = now / 1000;
      ctx.clearRect(0, 0, view.w, view.h);
      drawWash();
      drawRays(time);
      drawDust(dt, time);
      drawSparks(dt);
      drawRipples(dt);
      raf = requestAnimationFrame(frame);
    };

    const start = () => {
      if (running || !visible || reduceMotion()) return;
      running = true;
      last = 0;
      raf = requestAnimationFrame(frame);
    };

    const stop = () => {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    };

    const spawnSpark = (x, y) => {
      if (sparks.length > 28) sparks.shift();
      sparks.push({
        x: x + (Math.random() - 0.5) * 10,
        y: y + (Math.random() - 0.5) * 10,
        vx: (Math.random() - 0.5) * 28,
        vy: (Math.random() - 0.5) * 28,
        r: 0.8 + Math.random() * 1.4,
        life: 0.35 + Math.random() * 0.25,
        max: 0.6
      });
    };

    /* Host sits behind content (pointer-events: none); track the window and
       map coordinates when the pointer is inside the host bounds. */
    const insideHost = (clientX, clientY) => {
      const rect = host.getBoundingClientRect();
      return (
        clientX >= rect.left &&
        clientX <= rect.right &&
        clientY >= rect.top &&
        clientY <= rect.bottom
      );
    };

    const onPointerMove = (event) => {
      if (event.pointerType !== "mouse") return;
      if (!insideHost(event.clientX, event.clientY)) {
        pointer.active = false;
        return;
      }
      const rect = host.getBoundingClientRect();
      pointer.x = event.clientX - rect.left;
      pointer.y = event.clientY - rect.top;
      pointer.active = true;
      if (Math.random() > 0.55) spawnSpark(pointer.x, pointer.y);
    };

    const onPointerDown = (event) => {
      if (event.pointerType !== "mouse") return;
      if (!insideHost(event.clientX, event.clientY)) return;
      const rect = host.getBoundingClientRect();
      ripples.push({
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
        radius: 6,
        speed: 140,
        life: 0.55,
        max: 0.55
      });
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });

    particles = Array.from({ length: count }, makeParticle);
    makeRays();
    resize();

    const resizeObserver = new ResizeObserver(() => resize());
    resizeObserver.observe(host);

    const io = new IntersectionObserver((entries) => {
      visible = entries.some((entry) => entry.isIntersecting);
      if (visible) start();
      else stop();
    }, { rootMargin: "80px 0px" });
    io.observe(host);

    new MutationObserver(() => {
      paint = themePaint();
    }).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

    start();
  };

  const boot = () => {
    document.querySelectorAll("[data-particle-rays]").forEach(mount);
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }

  window.ParticleRays = { mount };
})();

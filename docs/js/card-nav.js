/* Card Nav — ported from React Bits (https://reactbits.dev/components/card-nav), MIT + Commons Clause, Copyright (c) 2026 David Haz.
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
 */
(() => {
  const shell = document.querySelector("[data-card-nav]");
  if (!shell) return;

  const root = shell.querySelector(".card-nav");
  const panel = shell.querySelector(".card-nav__panel");
  const bar = shell.querySelector(".card-nav__bar");
  const menuBtn = shell.querySelector(".card-nav__menu");
  const content = shell.querySelector(".card-nav__content");
  const cardsWrap = shell.querySelector(".card-nav__cards");
  const cta = shell.querySelector(".card-nav__cta");
  if (!root || !panel || !bar || !menuBtn || !content || !cardsWrap) return;

  document.body.classList.add("has-card-nav");

  const NARROW = 560;
  const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const easeOut = (t) => 1 - (1 - t) ** 3;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Site palette (ink / paper / acid)
  const vars = {
    "--cn-max": "800px",
    "--cn-bar": "60px",
    "--cn-inset": "8px",
    "--cn-gap": "8px",
    "--cn-radius": "18px",
    "--cn-logo": "28px",
    "--cn-card": "176px",
    "--cn-panel": "rgba(12, 13, 12, 0.78)",
    "--cn-edge": "rgba(241, 240, 233, 0.12)",
    "--cn-highlight": "rgba(241, 240, 233, 0.08)",
    "--cn-shadow": "0 24px 48px -20px rgba(0, 0, 0, 0.8), 0 6px 16px -8px rgba(0, 0, 0, 0.5)",
    "--cn-text": "#f1f0e9",
    "--cn-muted": "rgba(241, 240, 233, 0.56)",
    "--cn-hover": "rgba(241, 240, 233, 0.08)",
    "--cn-ring": "rgba(201, 255, 74, 0.85)",
    "--cn-tile": "linear-gradient(180deg, #1a1b18 0%, #111310 100%)",
    "--cn-tile-rim":
      "inset 0 0 0 1px rgba(241, 240, 233, 0.08), inset 0 1px 0 rgba(241, 240, 233, 0.1), 0 4px 10px -4px rgba(0, 0, 0, 0.6)",
    "--cn-cta": "#c9ff4a",
    "--cn-cta-ink": "#0c0d0c",
    "--cn-cta-shadow": "inset 0 1px 0 rgba(255, 255, 255, 0.28), 0 6px 16px -6px rgba(0, 0, 0, 0.45)",
    "--cn-cta-hover": "brightness(1.08)",
    "--cn-blur": "blur(20px) saturate(1.4)"
  };
  Object.entries(vars).forEach(([key, value]) => root.style.setProperty(key, value));

  // GitHub CTA stays on the bar only — never clone into the expanded menu.
  shell.querySelectorAll(".card-nav__cta--wide").forEach((node) => node.remove());

  const cardEls = Array.from(cardsWrap.querySelectorAll(".card-nav__card"));
  let open = false;
  let shown = false;
  let narrow = false;
  const settings = { open: false, stagger: 0.12, bounce: 0.2, speed: 1 };
  const state = { p: 0, v: 0, height: 0, bar: 60 };
  let raf = 0;
  let last = 0;

  const setLinkTabIndex = () => {
    content.querySelectorAll(".card-nav__link").forEach((link) => {
      link.tabIndex = open ? 0 : -1;
    });
    if (cta) cta.tabIndex = 0;
  };

  const render = () => {
    state.bar = parseFloat(getComputedStyle(panel).getPropertyValue("--cn-bar")) || 60;
    panel.style.height = `${state.bar + Math.max(0, state.p) * state.height}px`;
    const targets = cardEls;
    const count = targets.filter((el) => el && !el.hidden).length;
    const lag = count > 1 ? Math.min(settings.stagger, 0.7 / (count - 1)) : 0;
    const span = 1 - lag * (count - 1);
    targets.forEach((card, index) => {
      if (!card || card.hidden) return;
      const local = clamp((state.p - index * lag) / Math.max(span, 0.05), 0, 1);
      const e = easeOut(local);
      card.style.transform = `translateY(${(1 - e) * 26}px) scale(${0.97 + 0.03 * e})`;
      card.style.opacity = `${e}`;
    });
  };

  const tick = (now) => {
    raf = 0;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
    last = now;
    const target = settings.open ? 1 : 0;
    if (reduce) {
      state.p = target;
      state.v = 0;
    } else {
      const k = 160 * settings.speed * settings.speed;
      const zeta = settings.open ? 1 - 0.68 * settings.bounce : 1;
      const steps = Math.ceil(dt / (1 / 240));
      const h = dt / steps;
      for (let i = 0; i < steps; i++) {
        state.v += (-k * (state.p - target) - 2 * zeta * Math.sqrt(k) * state.v) * h;
        state.p += state.v * h;
      }
    }
    const done = Math.abs(state.p - target) < 0.0005 && Math.abs(state.v) < 0.002;
    if (done) {
      state.p = target;
      state.v = 0;
    }
    render();
    if (done && target === 0) {
      shown = false;
      root.removeAttribute("data-shown");
    }
    if (!done) raf = requestAnimationFrame(tick);
  };

  const wake = () => {
    if (!raf) {
      last = 0;
      raf = requestAnimationFrame(tick);
    }
  };

  const refresh = () => {
    state.height = content.offsetHeight;
    render();
  };

  const setOpen = (next) => {
    if (next === open) return;
    open = next;
    settings.open = next;
    menuBtn.setAttribute("aria-expanded", String(next));
    content.setAttribute("aria-hidden", String(!next));
    const openWord = menuBtn.querySelector(".card-nav__word--open");
    const closeWord = menuBtn.querySelector(".card-nav__word--close");
    if (next) {
      shown = true;
      root.dataset.open = "";
      root.dataset.shown = "";
      if (openWord) openWord.setAttribute("aria-hidden", "true");
      if (closeWord) closeWord.setAttribute("aria-hidden", "false");
    } else {
      root.removeAttribute("data-open");
      if (openWord) openWord.setAttribute("aria-hidden", "false");
      if (closeWord) closeWord.setAttribute("aria-hidden", "true");
    }
    setLinkTabIndex();
    refresh();
    wake();
  };

  menuBtn.addEventListener("click", () => setOpen(!open));
  content.querySelectorAll(".card-nav__link").forEach((link) => {
    link.addEventListener("click", () => setOpen(false));
  });

  const measure = () => {
    narrow = root.offsetWidth < NARROW;
    if (narrow) root.dataset.narrow = "";
    else root.removeAttribute("data-narrow");
    setLinkTabIndex();
    refresh();
  };
  measure();
  new ResizeObserver(measure).observe(root);
  new ResizeObserver(refresh).observe(content);

  document.addEventListener("pointerdown", (event) => {
    if (!open || shell.contains(event.target)) return;
    setOpen(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !open) return;
    setOpen(false);
    menuBtn.focus();
  });

  const updateScrollBlend = () => {
    if (window.scrollY < 24) shell.dataset.atTop = "";
    else delete shell.dataset.atTop;
  };
  if (window.scrollY < 24) shell.dataset.atTop = "";
  window.addEventListener("scroll", updateScrollBlend, { passive: true });

  if (!reduce) {
    const width = panel.offsetWidth;
    const height = panel.offsetHeight || 60;
    const radius = parseFloat(getComputedStyle(panel).borderTopLeftRadius) || 18;
    panel.animate(
      [
        { clipPath: `inset(0px ${Math.max(0, (width - height) / 2)}px round ${height / 2}px)`, opacity: 0 },
        { clipPath: `inset(0px 0px round ${radius}px)`, opacity: 1 }
      ],
      { duration: 820, easing: EASE_OUT, fill: "backwards" }
    );
    Array.from(bar.children).forEach((child, index) => {
      child.animate(
        [
          { opacity: 0, transform: "translateY(8px)" },
          { opacity: 1, transform: "translateY(0)" }
        ],
        { duration: 560, delay: 220 + index * 70, easing: EASE_OUT, fill: "backwards" }
      );
    });
  }

  refresh();
  setLinkTabIndex();
})();

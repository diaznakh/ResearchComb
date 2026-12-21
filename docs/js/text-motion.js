/* Text Motion — hero blur/fade reveal and in-view counters. */
(() => {
  const loadCss = () => {
    const script = document.currentScript || [...document.scripts].find((node) => node.src && node.src.includes("text-motion.js"));
    if (!script?.src) return;
    const href = new URL("../css/text-motion.css?v=1", script.src).href;
    if (document.querySelector(`link[data-ui-css="text-motion.css"]`)) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.dataset.uiCss = "text-motion.css";
    document.head.appendChild(link);
  };
  loadCss();

  const reduceMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

  const splitReveal = (root) => {
    if (root.dataset.tmMounted === "1") return;
    root.dataset.tmMounted = "1";

    const units = [];
    const walk = (node) => {
      [...node.childNodes].forEach((child) => {
        if (child.nodeType === Node.TEXT_NODE) {
          const text = child.textContent || "";
          if (!text.trim()) return;
          const frag = document.createDocumentFragment();
          text.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) {
              frag.appendChild(document.createTextNode(part));
              return;
            }
            const span = document.createElement("span");
            span.className = "text-motion__unit";
            span.textContent = part;
            frag.appendChild(span);
            units.push(span);
          });
          child.replaceWith(frag);
          return;
        }
        if (child.nodeType === Node.ELEMENT_NODE && child.tagName !== "BR") walk(child);
      });
    };
    walk(root);
    units.forEach((unit, index) => unit.style.setProperty("--tm-i", String(index)));

    if (reduceMotion()) {
      root.classList.add("is-revealed");
      return;
    }

    const io = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        root.classList.add("is-revealed");
        io.disconnect();
      }
    }, { threshold: 0.35 });
    io.observe(root);
  };

  const formatCount = (value, decimals, useComma) => {
    if (decimals > 0) return value.toFixed(decimals);
    const rounded = String(Math.round(value));
    if (!useComma) return rounded;
    return rounded.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  };

  const mountCount = (el) => {
    if (el.dataset.cuMounted === "1") return;
    el.dataset.cuMounted = "1";
    const to = Number(el.dataset.countTo);
    if (!Number.isFinite(to)) return;
    const suffix = el.dataset.countSuffix || "";
    const prefix = el.dataset.countPrefix || "";
    const useComma = el.dataset.countFormat === "comma";
    const decimals = Math.max(0, Number(el.dataset.countDecimals) || (String(el.dataset.countTo).includes(".") ? 1 : 0));
    const duration = Math.max(200, Number(el.dataset.countDuration) || 1100);

    const finish = () => {
      el.textContent = `${prefix}${formatCount(to, decimals, useComma)}${suffix}`;
    };

    if (reduceMotion()) {
      finish();
      return;
    }

    el.textContent = `${prefix}${formatCount(0, decimals, useComma)}${suffix}`;

    const run = () => {
      const start = performance.now();
      const tick = (now) => {
        const t = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        el.textContent = `${prefix}${formatCount(to * eased, decimals, useComma)}${suffix}`;
        if (t < 1) requestAnimationFrame(tick);
        else finish();
      };
      requestAnimationFrame(tick);
    };

    const io = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        io.disconnect();
        run();
      }
    }, { threshold: 0.4 });
    io.observe(el);
  };

  const boot = () => {
    document.querySelectorAll("[data-text-reveal]").forEach(splitReveal);
    document.querySelectorAll("[data-count-up]").forEach(mountCount);
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }

  window.TextMotion = { boot };
})();

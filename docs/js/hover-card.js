/* Hover Card — editorial delayed preview with collision flipping. */
(() => {
  const loadCss = () => {
    const script = document.currentScript || [...document.scripts].find((node) => node.src && node.src.includes("hover-card.js"));
    if (!script?.src) return;
    const href = new URL("../css/hover-card.css?v=1", script.src).href;
    if (document.querySelector(`link[data-ui-css="hover-card.css"]`)) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.dataset.uiCss = "hover-card.css";
    document.head.appendChild(link);
  };
  loadCss();

  const OPEN_DELAY = 180;
  const CLOSE_DELAY = 140;
  const GAP = 10;
  const EDGE = 12;

  let card;
  let activeTrigger = null;
  let openTimer = 0;
  let closeTimer = 0;
  let lastPointer = "mouse";

  const canHover = () => window.matchMedia?.("(hover: hover) and (pointer: fine)").matches ?? false;

  const ensureCard = () => {
    if (card?.isConnected) return card;
    card = document.createElement("div");
    card.className = "hover-card";
    card.id = "hover-card";
    card.setAttribute("role", "tooltip");
    card.hidden = true;
    document.body.appendChild(card);
    card.addEventListener("pointerenter", () => {
      window.clearTimeout(closeTimer);
    });
    card.addEventListener("pointerleave", () => scheduleClose());
    return card;
  };

  const readContent = (trigger) => {
    const template = trigger.querySelector("template[data-hover-content]");
    if (template) return { html: template.innerHTML };
    return {
      title: trigger.getAttribute("data-hover-title") || "",
      body: trigger.getAttribute("data-hover-body") || "",
      meta: trigger.getAttribute("data-hover-meta") || "",
      badge: trigger.getAttribute("data-hover-badge") || ""
    };
  };

  const fillCard = (trigger) => {
    const root = ensureCard();
    const content = readContent(trigger);
    if (content.html) {
      root.innerHTML = content.html;
      return;
    }
    root.replaceChildren();
    if (content.badge) {
      const badge = document.createElement("p");
      badge.className = "hover-card__badge";
      badge.textContent = content.badge;
      root.appendChild(badge);
    }
    if (content.title) {
      const title = document.createElement("p");
      title.className = "hover-card__title";
      title.textContent = content.title;
      root.appendChild(title);
    }
    if (content.body) {
      const body = document.createElement("p");
      body.className = "hover-card__body";
      body.textContent = content.body;
      root.appendChild(body);
    }
    if (content.meta) {
      const meta = document.createElement("p");
      meta.className = "hover-card__meta";
      meta.textContent = content.meta;
      root.appendChild(meta);
    }
  };

  const place = (trigger) => {
    const root = ensureCard();
    const rect = trigger.getBoundingClientRect();
    root.hidden = false;
    root.classList.remove("is-open");
    const cardRect = root.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let top = rect.bottom + GAP;
    let left = rect.left + rect.width / 2 - cardRect.width / 2;
    let side = "bottom";

    if (top + cardRect.height > vh - EDGE && rect.top - GAP - cardRect.height >= EDGE) {
      top = rect.top - GAP - cardRect.height;
      side = "top";
    }
    if (left < EDGE) left = EDGE;
    if (left + cardRect.width > vw - EDGE) left = vw - EDGE - cardRect.width;
    if (top < EDGE) top = EDGE;
    if (top + cardRect.height > vh - EDGE) top = Math.max(EDGE, vh - EDGE - cardRect.height);

    if (rect.right + GAP + cardRect.width < vw - EDGE && (rect.left < EDGE || left === EDGE) && cardRect.width < vw / 2) {
      const rightLeft = rect.right + GAP;
      if (rightLeft + cardRect.width <= vw - EDGE && rect.top + cardRect.height < vh - EDGE) {
        left = rightLeft;
        top = Math.min(Math.max(EDGE, rect.top), vh - EDGE - cardRect.height);
        side = "right";
      }
    }

    root.dataset.side = side;
    root.style.top = `${Math.round(top)}px`;
    root.style.left = `${Math.round(left)}px`;
  };

  const open = (trigger) => {
    window.clearTimeout(closeTimer);
    window.clearTimeout(openTimer);
    activeTrigger = trigger;
    fillCard(trigger);
    place(trigger);
    const root = ensureCard();
    root.hidden = false;
    requestAnimationFrame(() => root.classList.add("is-open"));
    trigger.setAttribute("aria-describedby", "hover-card");
    trigger.setAttribute("aria-expanded", "true");
  };

  const close = () => {
    window.clearTimeout(openTimer);
    window.clearTimeout(closeTimer);
    if (activeTrigger) {
      activeTrigger.removeAttribute("aria-describedby");
      activeTrigger.setAttribute("aria-expanded", "false");
    }
    activeTrigger = null;
    if (!card) return;
    card.classList.remove("is-open");
    window.setTimeout(() => {
      if (!card.classList.contains("is-open")) card.hidden = true;
    }, 140);
  };

  const scheduleOpen = (trigger) => {
    window.clearTimeout(closeTimer);
    window.clearTimeout(openTimer);
    openTimer = window.setTimeout(() => open(trigger), OPEN_DELAY);
  };

  const scheduleClose = () => {
    window.clearTimeout(openTimer);
    window.clearTimeout(closeTimer);
    closeTimer = window.setTimeout(close, CLOSE_DELAY);
  };

  const enhance = (trigger) => {
    if (trigger.dataset.hcMounted === "1") return;
    trigger.dataset.hcMounted = "1";
    if (!trigger.hasAttribute("tabindex") && trigger.tabIndex < 0) trigger.tabIndex = 0;
    trigger.setAttribute("aria-expanded", "false");

    trigger.addEventListener("pointerenter", (event) => {
      lastPointer = event.pointerType || "mouse";
      if (event.pointerType !== "mouse" || !canHover()) return;
      scheduleOpen(trigger);
    });

    trigger.addEventListener("pointerleave", (event) => {
      if (event.pointerType !== "mouse") return;
      scheduleClose();
    });

    trigger.addEventListener("focus", () => {
      if (lastPointer === "touch") return;
      scheduleOpen(trigger);
    });

    trigger.addEventListener("blur", () => {
      scheduleClose();
    });

    trigger.addEventListener("click", (event) => {
      if (canHover() && lastPointer === "mouse") return;
      if (trigger.tagName !== "A") event.preventDefault();
      if (activeTrigger === trigger && card?.classList.contains("is-open")) close();
      else open(trigger);
    });

    trigger.addEventListener("keydown", (event) => {
      if (event.key === "Escape") close();
    });
  };

  document.addEventListener("pointerdown", (event) => {
    lastPointer = event.pointerType || lastPointer;
    if (!activeTrigger) return;
    if (event.target.closest?.("[data-hover-card]") === activeTrigger) return;
    if (card?.contains(event.target)) return;
    close();
  });

  window.addEventListener("scroll", () => {
    if (activeTrigger) place(activeTrigger);
  }, { passive: true });

  window.addEventListener("resize", () => {
    if (activeTrigger) place(activeTrigger);
  });

  const boot = () => {
    document.querySelectorAll("[data-hover-card]").forEach(enhance);
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }

  window.HoverCard = { open, close };
})();

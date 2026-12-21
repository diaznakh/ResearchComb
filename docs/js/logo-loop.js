/* Logo Loop — ported from React Bits (https://reactbits.dev/animations/logo-loop), MIT + Commons Clause, Copyright (c) 2026 David Haz.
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
 * Seamless CSS marquee of ResearchComb hosts and scholarly sources. Pause on hover. No WebGL.
 * prefers-reduced-motion is handled in logo-loop.css (static wrap, no scroll).
 */
(() => {
  const loadCss = () => {
    const script = document.currentScript || [...document.scripts].find((node) => node.src && node.src.includes("logo-loop.js"));
    if (!script?.src) return;
    const href = new URL("../css/logo-loop.css?v=1", script.src).href;
    if (document.querySelector(`link[data-ui-css="logo-loop.css"]`)) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.dataset.uiCss = "logo-loop.css";
    document.head.appendChild(link);
  };
  loadCss();

  const ICONS = {
    cursor: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.2 4.4 18.8 12l-5.1 1.3 2.6 6.3-2.5 1-2.6-6.3L6.2 18.4z"/></svg>',
    claude: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4.2v15.6M6.4 7.4l11.2 9.2M17.6 7.4 6.4 16.6"/><circle cx="12" cy="12" r="2.1"/></svg>',
    codex: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4.2" y="4.2" width="15.6" height="15.6" rx="3.2"/><path d="m9 9.2 3 2.8-3 2.8M13.4 15.2H16"/></svg>',
    crossref: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.2 7.2h7.6v9.6H8.2z"/><path d="M10.2 10.2h3.6M10.2 12h3.6M10.2 13.8h2.4"/><path d="M6.4 9.2v8.4h8.2"/></svg>',
    openalex: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7.4"/><path d="M4.8 12h14.4M12 4.6c2.2 2.2 3.3 4.7 3.3 7.4S14.2 17.2 12 19.4C9.8 17.2 8.7 14.7 8.7 12S9.8 6.8 12 4.6z"/></svg>',
    scholar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.4 10.2 12 6.4l7.6 3.8L12 14z"/><path d="M7.2 12.2v3.6c0 1.4 2.2 2.6 4.8 2.6s4.8-1.2 4.8-2.6v-3.6"/><path d="M19.6 10.4v5.2"/></svg>',
    arxiv: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5.4h7.2L18.8 10v8.6H7z"/><path d="M14.2 5.4V10h4.6"/><path d="M9.4 13.2h6.2M9.4 16h4.4"/></svg>',
    pubmed: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.2 5.2h7.6v13.6H8.2z"/><path d="M10.4 9.2h3.2M12 7.6v3.2"/><path d="M10.2 14.6h3.6M10.2 16.6h2.4"/></svg>'
  };

  const ITEMS = [
    { label: "Cursor", icon: "cursor" },
    { label: "Claude Code", icon: "claude" },
    { label: "OpenAI Codex", icon: "codex" },
    { label: "Crossref", icon: "crossref" },
    { label: "OpenAlex", icon: "openalex" },
    { label: "Semantic Scholar", icon: "scholar" },
    { label: "arXiv", icon: "arxiv" },
    { label: "PubMed", icon: "pubmed" }
  ];

  const makeItem = (item) => {
    const el = document.createElement("span");
    el.className = "logo-loop__item";
    el.innerHTML = `<span class="logo-loop__icon">${ICONS[item.icon] || ""}</span><span>${item.label}</span>`;
    return el;
  };

  const mount = (root) => {
    if (root.dataset.logoLoopMounted === "1") return;
    root.dataset.logoLoopMounted = "1";
    root.classList.add("logo-loop");
    root.setAttribute("aria-label", root.getAttribute("aria-label") || "ResearchComb hosts and sources");

    const track = document.createElement("div");
    track.className = "logo-loop__track";
    track.setAttribute("aria-hidden", "true");

    const fragment = document.createDocumentFragment();
    ITEMS.forEach((item) => fragment.appendChild(makeItem(item)));
    track.appendChild(fragment);

    const clone = track.cloneNode(true);
    clone.setAttribute("data-logo-loop-clone", "");
    Array.from(clone.children).forEach((child) => child.setAttribute("data-logo-loop-clone", ""));
    while (clone.firstChild) track.appendChild(clone.firstChild);

    root.replaceChildren(track);
  };

  const boot = () => {
    document.querySelectorAll("[data-logo-loop]").forEach(mount);
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();

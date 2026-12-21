/* Trace — collapsible latency/span waterfall. */
(() => {

  const loadCss = (file) => {
    const script = document.currentScript || [...document.scripts].find((node) => node.src && node.src.includes("trace.js"));
    if (!script?.src) return;
    const href = new URL("../css/trace.css?v=1", script.src).href;
    if (document.querySelector(`link[data-ui-css="trace.css"]`)) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.dataset.uiCss = "trace.css";
    document.head.appendChild(link);
  };
  loadCss("trace.css");
  const parseSpans = (raw) => {
    try {
      const data = JSON.parse(raw);
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  };

  const mount = (root) => {
    if (root.dataset.traceMounted === "1") return;
    root.dataset.traceMounted = "1";
    root.classList.add("trace");
    const spans = parseSpans(root.dataset.spans || "[]");
    if (!spans.length) return;
    const total = Math.max(...spans.map((span) => (Number(span.start) || 0) + (Number(span.duration) || 0)), 1);
    const title = root.dataset.title || "Request trace";

    const head = document.createElement("div");
    head.className = "trace__head";
    head.innerHTML = `<span></span><span></span>`;
    head.children[0].textContent = title;
    head.children[1].textContent = `${total.toFixed(1)} ms total`;

    const rows = document.createElement("div");
    rows.className = "trace__rows";

    spans.forEach((span) => {
      const start = Number(span.start) || 0;
      const duration = Math.max(Number(span.duration) || 0, 0.1);
      const row = document.createElement("div");
      row.className = "trace__row";
      row.innerHTML = `
        <span class="trace__label"></span>
        <div class="trace__track"><button type="button" class="trace__bar" aria-expanded="false"></button></div>
        <span class="trace__ms"></span>
        <p class="trace__detail"></p>`;
      row.querySelector(".trace__label").textContent = span.name || "span";
      row.querySelector(".trace__ms").textContent = `${duration.toFixed(1)}ms`;
      row.querySelector(".trace__detail").textContent = span.detail || `${span.name} · ${duration.toFixed(1)} ms`;
      const bar = row.querySelector(".trace__bar");
      bar.style.left = `${(start / total) * 100}%`;
      bar.style.width = `${Math.max((duration / total) * 100, 3)}%`;
      bar.setAttribute("aria-label", `${span.name} ${duration.toFixed(1)} milliseconds`);
      const toggle = () => {
        const open = !row.classList.contains("is-open");
        rows.querySelectorAll(".trace__row").forEach((other) => {
          other.classList.remove("is-open");
          other.querySelector(".trace__bar")?.setAttribute("aria-expanded", "false");
        });
        if (open) {
          row.classList.add("is-open");
          bar.setAttribute("aria-expanded", "true");
        }
      };
      bar.addEventListener("click", toggle);
      bar.addEventListener("pointerenter", (event) => {
        if (event.pointerType !== "mouse") return;
        if (!(window.matchMedia?.("(hover: hover) and (pointer: fine)").matches)) return;
        rows.querySelectorAll(".trace__row").forEach((other) => {
          other.classList.remove("is-open");
          other.querySelector(".trace__bar")?.setAttribute("aria-expanded", "false");
        });
        row.classList.add("is-open");
        bar.setAttribute("aria-expanded", "true");
      });
      rows.appendChild(row);
    });

    root.replaceChildren(head, rows);
  };

  const boot = () => {
    document.querySelectorAll("[data-trace]").forEach(mount);
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();

/* Code Morph — token-by-token morph between two snippets. */
(() => {

  const loadCss = (file) => {
    const script = document.currentScript || [...document.scripts].find((node) => node.src && node.src.includes("code-morph.js"));
    if (!script?.src) return;
    const href = new URL("../css/code-morph.css?v=1", script.src).href;
    if (document.querySelector(`link[data-ui-css="code-morph.css"]`)) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.dataset.uiCss = "code-morph.css";
    document.head.appendChild(link);
  };
  loadCss("code-morph.css");
  const reduce = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

  const tokenize = (source) => source.replace(/\r\n/g, "\n").split(/(\s+)/).filter((part) => part.length);

  const readSide = (root, name, fallbackAttr) => {
    const node = root.querySelector(`template[data-side="${name}"]`);
    if (node) return (node.content?.textContent || "").replace(/^\n/, "").replace(/\n$/, "");
    return root.getAttribute(fallbackAttr) || "";
  };

  const mount = (root) => {
    if (root.dataset.cmMounted === "1") return;
    root.dataset.cmMounted = "1";
    root.classList.add("code-morph");
    const a = readSide(root, "a", "data-a");
    const b = readSide(root, "b", "data-b");
    const labelA = root.dataset.labelA || "A";
    const labelB = root.dataset.labelB || "B";
    const file = root.dataset.file || "snippet.md";
    let side = "a";

    const bar = document.createElement("div");
    bar.className = "code-morph__bar";
    bar.innerHTML = `
      <span class="code-morph__file"></span>
      <div class="code-morph__toggle" role="group" aria-label="Code variant">
        <button type="button" data-cm-a aria-pressed="true"></button>
        <button type="button" data-cm-b aria-pressed="false"></button>
      </div>`;
    bar.querySelector(".code-morph__file").textContent = file;
    const btnA = bar.querySelector("[data-cm-a]");
    const btnB = bar.querySelector("[data-cm-b]");
    btnA.textContent = labelA;
    btnB.textContent = labelB;

    const body = document.createElement("pre");
    body.className = "code-morph__body";
    body.tabIndex = 0;

    [...root.querySelectorAll("template[data-side]")].forEach((node) => {
      node.remove();
    });
    root.append(bar, body);

    const paint = (source, previous) => {
      const tokens = tokenize(source);
      const prev = previous ? tokenize(previous) : [];
      body.replaceChildren();
      tokens.forEach((token, index) => {
        const span = document.createElement("span");
        span.className = "code-morph__token";
        span.textContent = token;
        if (previous && prev[index] !== token) span.classList.add("is-changing");
        body.appendChild(span);
      });
      if (previous && !reduce()) {
        root.classList.add("is-morphing");
        window.setTimeout(() => {
          root.classList.remove("is-morphing");
          body.querySelectorAll(".is-changing").forEach((node) => node.classList.remove("is-changing"));
        }, 280);
      }
    };

    const setSide = (next) => {
      if (next === side) return;
      const prevSource = side === "a" ? a : b;
      side = next;
      btnA.setAttribute("aria-pressed", side === "a" ? "true" : "false");
      btnB.setAttribute("aria-pressed", side === "b" ? "true" : "false");
      paint(side === "a" ? a : b, prevSource);
    };

    btnA.addEventListener("click", () => setSide("a"));
    btnB.addEventListener("click", () => setSide("b"));
    paint(a);
  };

  const boot = () => {
    document.querySelectorAll("[data-code-morph]").forEach(mount);
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();

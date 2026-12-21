/* Code Block — upgrade pre/code with header, lines, copy. */
(() => {

  const loadCss = (file) => {
    const script = document.currentScript || [...document.scripts].find((node) => node.src && node.src.includes("code-block.js"));
    if (!script?.src) return;
    const href = new URL("../css/code-block.css?v=1", script.src).href;
    if (document.querySelector(`link[data-ui-css="code-block.css"]`)) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.dataset.uiCss = "code-block.css";
    document.head.appendChild(link);
  };
  loadCss("code-block.css");
  const SKIP = ".code-morph__body, .terminal-replay__body, .code-morph, .terminal-replay";

  const guessMeta = (pre) => {
    const explicit = pre.dataset.filename || pre.getAttribute("data-file");
    const lang = pre.dataset.lang || pre.getAttribute("data-language") || pre.querySelector("code")?.className?.replace(/^language-/, "") || "";
    if (explicit) return { file: explicit, lang: lang || "text" };
    const text = (pre.textContent || "").trim();
    if (/^Install ResearchComb/i.test(text) || /^codex plugin/i.test(text) || /^Use comb-/i.test(text) || /^comb-/i.test(text)) {
      return { file: "shell", lang: "shell" };
    }
    if (/researchcomb|comb-check|comb-trace/i.test(text)) return { file: "workflow.md", lang: lang || "markdown" };
    if (/def |import /.test(text)) return { file: "snippet.py", lang: "python" };
    if (/^\s*[{[]/.test(text)) return { file: "data.json", lang: "json" };
    return { file: "snippet", lang: lang || "text" };
  };

  const toast = (message) => {
    if (window.ZKSonner?.toast) window.ZKSonner.toast(message);
    else document.dispatchEvent(new CustomEvent("zk:toast", { detail: { message } }));
  };

  const enhance = (pre) => {
    if (pre.closest(".code-block") || pre.matches(SKIP) || pre.closest(SKIP) || pre.dataset.codeBlock === "skip") return;
    if (pre.dataset.cbMounted === "1") return;
    pre.dataset.cbMounted = "1";

    const code = pre.querySelector("code") || pre;
    const source = code.textContent.replace(/\n$/, "");
    const lines = source.split("\n");
    const meta = guessMeta(pre);

    const wrap = document.createElement("div");
    wrap.className = "code-block";
    wrap.innerHTML = `
      <div class="code-block__bar">
        <div class="code-block__meta"><span class="code-block__file"></span><span class="code-block__lang"></span></div>
        <button type="button" class="code-block__copy">Copy</button>
      </div>
      <div class="code-block__pre" tabindex="0">
        <ol class="code-block__lines" aria-hidden="true"></ol>
        <pre class="code-block__code"><code></code></pre>
      </div>`;
    wrap.querySelector(".code-block__file").textContent = meta.file;
    wrap.querySelector(".code-block__lang").textContent = meta.lang;
    const ol = wrap.querySelector(".code-block__lines");
    lines.forEach((_, index) => {
      const li = document.createElement("li");
      li.textContent = String(index + 1);
      ol.appendChild(li);
    });
    wrap.querySelector("code").textContent = source;
    wrap.querySelector(".code-block__copy").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(source);
        toast("Code copied");
      } catch {
        toast("Copy failed");
      }
    });

    pre.replaceWith(wrap);
  };

  const boot = () => {
    const targets = [
      ...document.querySelectorAll("pre[data-code-block]"),
      ...document.querySelectorAll("pre.article-code")
    ].map((node) => (node.tagName === "CODE" ? node.parentElement : node));

    [...new Set(targets)].forEach((pre) => {
      if (pre && pre.tagName === "PRE") enhance(pre);
    });
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();

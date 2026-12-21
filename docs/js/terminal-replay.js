/* Terminal Replay — play/replay scripted CLI sessions with typing. */
(() => {

  const loadCss = (file) => {
    const script = document.currentScript || [...document.scripts].find((node) => node.src && node.src.includes("terminal-replay.js"));
    if (!script?.src) return;
    const href = new URL("../css/terminal-replay.css?v=1", script.src).href;
    if (document.querySelector(`link[data-ui-css="terminal-replay.css"]`)) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.dataset.uiCss = "terminal-replay.css";
    document.head.appendChild(link);
  };
  loadCss("terminal-replay.css");
  const reduce = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

  const parseScript = (raw) => {
    try {
      const data = JSON.parse(raw);
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  };

  const mount = (root) => {
    if (root.dataset.trMounted === "1") return;
    root.dataset.trMounted = "1";
    root.classList.add("terminal-replay");
    const title = root.dataset.title || "session";
    const lines = parseScript(root.dataset.script || "[]");
    root.innerHTML = `
      <div class="terminal-replay__bar">
        <span></span>
        <div class="terminal-replay__controls">
          <button type="button" data-tr-play>Play</button>
          <button type="button" data-tr-replay>Replay</button>
        </div>
      </div>
      <div class="terminal-replay__body" data-tr-body aria-live="polite"></div>`;
    root.querySelector(".terminal-replay__bar > span").textContent = title;
    const body = root.querySelector("[data-tr-body]");
    const playBtn = root.querySelector("[data-tr-play]");
    const replayBtn = root.querySelector("[data-tr-replay]");
    let timer = 0;
    let running = false;

    const clearTimers = () => {
      window.clearTimeout(timer);
      running = false;
    };

    const appendLine = (html) => {
      const p = document.createElement("p");
      p.className = "terminal-replay__line";
      p.innerHTML = html;
      body.appendChild(p);
      body.scrollTop = body.scrollHeight;
      return p;
    };

    const typeText = (target, text, speed, done) => {
      if (reduce()) {
        target.textContent = text;
        done();
        return;
      }
      let i = 0;
      const tick = () => {
        i += 1;
        target.textContent = text.slice(0, i);
        body.scrollTop = body.scrollHeight;
        if (i >= text.length) done();
        else timer = window.setTimeout(tick, speed);
      };
      tick();
    };

    const play = () => {
      clearTimers();
      body.replaceChildren();
      running = true;
      playBtn.disabled = true;
      let index = 0;

      const next = () => {
        if (!running || index >= lines.length) {
          running = false;
          playBtn.disabled = false;
          return;
        }
        const step = lines[index++];
        const kind = step.type || "out";
        if (kind === "cmd") {
          const p = appendLine(`<span class="terminal-replay__prompt"></span><span data-tr-typed></span><span class="terminal-replay__cursor" aria-hidden="true"></span>`);
          p.querySelector(".terminal-replay__prompt").textContent = step.prompt || "> ";
          const typed = p.querySelector("[data-tr-typed]");
          typeText(typed, step.text || "", step.speed || 28, () => {
            p.querySelector(".terminal-replay__cursor")?.remove();
            timer = window.setTimeout(next, step.pause || 320);
          });
          return;
        }
        appendLine(`<span class="terminal-replay__out"></span>`).querySelector("span").textContent = step.text || "";
        timer = window.setTimeout(next, reduce() ? 0 : (step.pause || 220));
      };
      next();
    };

    playBtn.addEventListener("click", play);
    replayBtn.addEventListener("click", play);

    if (root.dataset.autoplay === "true") {
      const io = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          io.disconnect();
          play();
        }
      }, { rootMargin: "80px 0px" });
      io.observe(root);
    }
  };

  const boot = () => {
    document.querySelectorAll("[data-terminal-replay]").forEach(mount);
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();

/* Sonner toasts — ivory/charcoal toast host for copy confirmations. */
(() => {

  const loadCss = (file) => {
    const script = document.currentScript || [...document.scripts].find((node) => node.src && node.src.includes("sonner.js"));
    if (!script?.src) return;
    const href = new URL("../css/sonner.css?v=1", script.src).href;
    if (document.querySelector(`link[data-ui-css="sonner.css"]`)) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.dataset.uiCss = "sonner.css";
    document.head.appendChild(link);
  };
  const idle = (fn) => {
    if (window.requestIdleCallback) window.requestIdleCallback(fn, { timeout: 900 });
    else window.setTimeout(fn, 1);
  };
  idle(() => loadCss("sonner.css"));
  const HOST_ID = "sonner-host";
  let host;

  const ensureHost = () => {
    if (host?.isConnected) return host;
    host = document.getElementById(HOST_ID);
    if (!host) {
      host = document.createElement("div");
      host.id = HOST_ID;
      host.className = "sonner-host";
      host.setAttribute("aria-live", "polite");
      host.setAttribute("aria-relevant", "additions");
      document.body.appendChild(host);
    }
    return host;
  };

  const toast = (message, ms = 2200) => {
    loadCss("sonner.css");
    const root = ensureHost();
    const el = document.createElement("div");
    el.className = "sonner-toast";
    el.setAttribute("role", "status");
    el.innerHTML = `<span class="sonner-toast__dot" aria-hidden="true"></span><p class="sonner-toast__msg"></p>`;
    el.querySelector(".sonner-toast__msg").textContent = message;
    root.appendChild(el);
    requestAnimationFrame(() => el.classList.add("is-in"));
    window.setTimeout(() => {
      el.classList.remove("is-in");
      window.setTimeout(() => el.remove(), 200);
    }, ms);
  };

  window.ZKSonner = { toast };
  document.addEventListener("zk:toast", (event) => {
    const msg = event?.detail?.message;
    if (typeof msg === "string" && msg.trim()) toast(msg.trim());
  });
})();

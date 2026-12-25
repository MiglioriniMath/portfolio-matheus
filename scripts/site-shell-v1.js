(() => {
  function isPostPage() {
    return window.location.pathname.includes("/posts/");
  }

  function isHomePage() {
    const path = window.location.pathname;
    return path === "/" || path.endsWith("/index.html");
  }

  function pathPrefix() {
    return isPostPage() ? "../" : "";
  }

  function isActive(section) {
    const path = window.location.pathname;
    if (section === "work") return path.endsWith("/work.html");

    return false;
  }

  function ensureShellStyles() {
    const prefix = pathPrefix();
    const href = `${prefix}styles/site-shell-v1.css`;
    const alreadyLoaded = [...document.querySelectorAll('link[rel="stylesheet"]')]
      .some((link) => (link.getAttribute("href") || "").endsWith("styles/site-shell-v1.css"));

    if (alreadyLoaded) return;

    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    document.head.appendChild(link);
  }

  function headerTemplate() {
    const prefix = pathPrefix();
    const current = (section) => isActive(section) ? ' aria-current="page"' : "";
    const homeClass = isHomePage() ? " mac-header" : "";

    return `<header class="site-header topbar-v3${homeClass}" data-shell-header><a class="tb-brand" href="/" aria-label="Matheus Migliorini, página inicial"><span class="tb-mark">ML</span><span class="tb-name">Matheus Migliorini</span></a><nav class="tb-seg" aria-label="Navegação principal"><a href="/"${isHomePage() ? ' aria-current="page"' : ""}>Início</a><a href="/work.html"${current("work")}>Vídeos</a><a href="/projetos.html">Projetos</a><a href="/clientes/">Estúdio</a></nav><div class="tb-actions"><a class="tb-icon" href="https://avely.me/math" target="_blank" rel="noreferrer" aria-label="Fotos"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="9" cy="10.5" r="1.8"/><path d="m21 15-4.6-4.6a1 1 0 0 0-1.4 0L7 18.5"/></svg></a><a class="tb-icon" href="https://www.instagram.com/migliorinimath/" target="_blank" rel="noreferrer" aria-label="Instagram"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.3" cy="6.7" r="1" fill="currentColor" stroke="none"/></svg></a><a class="tb-cta" href="https://wa.me/5515991878897?text=Oi%20Matheus!%20Quero%20pedir%20um%20or%C3%A7amento." target="_blank" rel="noreferrer">Pedir orçamento</a></div></header>`;
  }

  function cleanupOldClientButton(root = document) {
    root.querySelectorAll(".client-area-button").forEach((button) => button.remove());
  }

  function mountHeader() {
    ensureShellStyles();

    const template = document.createElement("template");
    template.innerHTML = headerTemplate().trim();
    const header = template.content.firstElementChild;
    const placeholder = document.querySelector("[data-site-header]");
    const existing = document.querySelector(".site-header");
    const main = document.querySelector("main.shell") || document.querySelector("main") || document.body;

    if (placeholder) {
      placeholder.replaceWith(header);
    } else if (existing) {
      existing.replaceWith(header);
    } else {
      main.prepend(header);
    }

    cleanupOldClientButton();
    document.documentElement.classList.add("site-shell-ready");
  }

  window.SiteShell = { mountHeader };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountHeader, { once: true });
  } else {
    mountHeader();
  }
})();
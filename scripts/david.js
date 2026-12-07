// David do Portfólio: inclina a cabeça na direção do mouse e "olha" para o vídeo
// sob o cursor, trocando a fala do balão. Só mexe em variáveis CSS (transform).
(() => {
  const david = document.querySelector(".david");
  if (!david) return;
  const bubble = david.querySelector("[data-david-say]");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fine = window.matchMedia("(pointer: fine)").matches;
  const idle = bubble ? bubble.textContent : "";
  let raf = 0;

  function lookAt(x, y, strength = 1) {
    const r = david.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height * 0.35;
    const dx = Math.max(-1, Math.min(1, (x - cx) / (window.innerWidth * 0.5)));
    const dy = Math.max(-1, Math.min(1, (y - cy) / (window.innerHeight * 0.6)));
    david.style.setProperty("--ry", `${(dx * 16 * strength).toFixed(2)}deg`);
    david.style.setProperty("--rx", `${(-dy * 10 * strength).toFixed(2)}deg`);
    david.style.setProperty("--tx", `${(dx * 8 * strength).toFixed(1)}px`);
    david.style.setProperty("--ty", `${(dy * 6 * strength).toFixed(1)}px`);
  }

  function say(text) {
    if (!bubble || bubble.textContent === text) return;
    bubble.classList.add("is-swap");
    setTimeout(() => { bubble.textContent = text; bubble.classList.remove("is-swap"); }, 180);
  }

  if (!reduced && fine) {
    window.addEventListener("pointermove", (e) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => lookAt(e.clientX, e.clientY));
    }, { passive: true });
  }

  // fala do balão conforme o vídeo apontado
  document.addEventListener("pointerover", (e) => {
    const card = e.target.closest(".portfolio-card");
    if (!card) return;
    const title = card.dataset.title || "";
    say(title ? `Esse aqui: ${title.replace(/\.$/, "")}` : idle);
  });
  document.addEventListener("pointerout", (e) => {
    const card = e.target.closest(".portfolio-card");
    if (card && !card.contains(e.relatedTarget)) say(idle);
  });

  // no celular: um aceno leve quando o topo aparece
  if (!fine && !reduced) {
    setTimeout(() => { lookAt(0, window.innerHeight, 0.6); setTimeout(() => lookAt(window.innerWidth, 0, 0.4), 700); setTimeout(() => lookAt(window.innerWidth / 2, window.innerHeight / 3, 0), 1400); }, 1800);
  }
})();

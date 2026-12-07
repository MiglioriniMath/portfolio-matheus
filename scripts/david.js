// David do Portfólio: a cabeça segue o mouse, a frase sobre ela flutua no sentido
// contrário e troca entre as frases do slide. Ao apontar um vídeo, ele "pensa" no vídeo.
(() => {
  const david = document.querySelector(".david");
  if (!david) return;
  const thought = david.querySelector("[data-david-say]");
  const key = thought?.querySelector(".dt-key");
  const rest = thought?.querySelector(".dt-rest");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fine = window.matchMedia("(pointer: fine)").matches;

  // frases do slide "storytelling"
  const lines = [
    ["Criatividade", "não é improviso. É <b>leitura do contexto.</b>"],
    ["Storytelling", "não é performance. É <b>estrutura.</b>"],
    ["Verdade", "o diferencial não é falar mais alto, é <b>falar com verdade.</b>"]
  ];
  let i = 0, hovering = false, timer = 0, raf = 0;

  function show(k, r) {
    if (!thought) return;
    thought.classList.add("is-swap");
    setTimeout(() => { key.textContent = k; rest.innerHTML = r; thought.classList.remove("is-swap"); }, 300);
  }
  function next() { if (hovering) return; i = (i + 1) % lines.length; show(...lines[i]); }
  function cycle() { clearInterval(timer); if (!reduced) timer = setInterval(next, 5200); }

  function lookAt(x, y, k = 1) {
    const r = david.getBoundingClientRect();
    const dx = Math.max(-1, Math.min(1, (x - (r.left + r.width / 2)) / (window.innerWidth * 0.5)));
    const dy = Math.max(-1, Math.min(1, (y - (r.top + r.height * 0.35)) / (window.innerHeight * 0.6)));
    david.style.setProperty("--ry", `${(dx * 16 * k).toFixed(2)}deg`);
    david.style.setProperty("--rx", `${(-dy * 10 * k).toFixed(2)}deg`);
    david.style.setProperty("--tx", `${(dx * 8 * k).toFixed(1)}px`);
    david.style.setProperty("--ty", `${(dy * 6 * k).toFixed(1)}px`);
  }

  if (!reduced && fine) {
    window.addEventListener("pointermove", (e) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => lookAt(e.clientX, e.clientY));
    }, { passive: true });
  }

  // tocar/clicar na frase passa para a próxima
  thought?.addEventListener("click", () => { next(); cycle(); });

  // apontar um vídeo: ele "pensa" no vídeo
  document.addEventListener("pointerover", (e) => {
    const card = e.target.closest(".portfolio-card");
    if (!card || hovering) return;
    hovering = true;
    const title = (card.dataset.title || "").replace(/\.$/, "");
    show("Esse aqui", title ? `<b>${title.replace(/[<>&]/g, "")}</b>` : "toque para assistir");
  });
  document.addEventListener("pointerout", (e) => {
    const card = e.target.closest(".portfolio-card");
    if (!card || card.contains(e.relatedTarget)) return;
    hovering = false;
    show(...lines[i]);
  });

  cycle();

  // fora da tela: para a estrela, a flutuação e a troca de frases
  new IntersectionObserver(([e]) => {
    david.classList.toggle("is-offscreen", !e.isIntersecting);
    e.isIntersecting ? cycle() : clearInterval(timer);
  }).observe(david);

  if (!fine && !reduced) {
    setTimeout(() => { lookAt(0, window.innerHeight, 0.6); setTimeout(() => lookAt(window.innerWidth, 0, 0.4), 700); setTimeout(() => lookAt(window.innerWidth / 2, window.innerHeight / 3, 0), 1400); }, 1800);
  }
})();

// Showreel da Home: a cada 3,2 s o trecho mais perto do centro vira destaque e toca.
// Só um vídeo decodifica por vez; nada roda com a aba escondida ou fora da tela.
(() => {
  const reel = document.querySelector(".showreel");
  if (!reel) return;
  const viewport = reel.querySelector(".reel-viewport");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // A segunda metade da faixa é uma cópia, só para o movimento contínuo não ter emenda.
  const track = reel.querySelector(".reel-track");
  if (!reduced) {
    for (const t of [...track.children]) {
      const copy = t.cloneNode(true);
      copy.setAttribute("aria-hidden", "true");
      copy.tabIndex = -1;
      track.append(copy);
    }
  }
  const tiles = [...reel.querySelectorAll(".reel-tile")];
  let live = null;
  let timer = 0;
  let visible = false;

  function stop(tile) {
    if (!tile) return;
    tile.classList.remove("is-live");
    const v = tile.querySelector("video");
    v.pause();
  }

  function play(tile) {
    if (live === tile) return;
    stop(live);
    live = tile;
    tile.classList.add("is-live");
    const v = tile.querySelector("video");
    if (!v.src) {
      v.src = v.dataset.src;
      v.addEventListener("playing", () => v.classList.add("is-ready"), { once: true });
    }
    v.currentTime = 0;
    v.play().catch(() => {});
  }

  function pickCenter() {
    const box = viewport.getBoundingClientRect();
    const mid = box.left + box.width / 2;
    let best = null, dist = Infinity;
    for (const t of tiles) {
      const r = t.getBoundingClientRect();
      if (r.right < box.left || r.left > box.right) continue;
      const d = Math.abs(r.left + r.width / 2 - mid);
      if (d < dist && t !== live) { dist = d; best = t; }
    }
    return best;
  }

  function tick() {
    if (!visible || document.hidden || reel.matches(":hover")) return;
    const t = pickCenter();
    if (t) play(t);
  }

  function start() { if (!timer) { tick(); timer = setInterval(tick, 3200); } }
  function pause() { clearInterval(timer); timer = 0; stop(live); live = null; }

  tiles.forEach((t) => {
    t.addEventListener("mouseenter", () => play(t));
    t.addEventListener("focus", () => play(t));
  });

  if (reduced) return; // sem vídeos automáticos para quem pediu menos movimento
  reel.classList.add("is-offscreen");

  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    reel.classList.toggle("is-offscreen", !visible);
    visible ? start() : pause();
  }, { threshold: 0.25 }).observe(reel);

  document.addEventListener("visibilitychange", () => (document.hidden ? pause() : visible && start()));
})();

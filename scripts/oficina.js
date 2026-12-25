// Oficina da Home: uma demonstração curta de vibe coding.
// O visitante escolhe um pedido, a tela é montada em etapas e depois aceita ajustes.
// As respostas são prontas (não há IA rodando aqui) e a página avisa isso.
(() => {
  const raiz = document.querySelector('[data-oficina]');
  if (!raiz) return;
  const conversa = raiz.querySelector('.conversa');
  const tela = raiz.querySelector('.tela');
  const endereco = raiz.querySelector('[data-endereco]');
  const pedidos = [...raiz.querySelectorAll('[data-pedido]')];
  const ajustes = raiz.querySelector('[data-ajustes]');
  const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let rodada = 0;

  const criar = (html) => {
    const t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content;
  };
  const espera = (ms) => new Promise((ok) => setTimeout(ok, calmo ? 0 : ms));

  function falar(quem, texto) {
    const li = document.createElement('li');
    li.className = quem;
    li.textContent = texto;
    conversa.append(li);
    while (conversa.children.length > 5) conversa.firstElementChild.remove();
  }

  // ---------- As três telas ----------
  const carro = (cor) => `<svg viewBox="0 0 120 62" aria-hidden="true"><path fill="${cor}" d="M8 40c0-8 5-11 14-13l13-12c4-4 8-5 14-5h22c6 0 10 1 14 5l11 11c10 1 16 5 16 13v6c0 2-1 3-3 3H11c-2 0-3-1-3-3z"/><path fill="#cfe6f5" d="M40 26l9-8c2-2 3-2 6-2h4v10zM64 16h7c4 0 6 1 8 3l7 7H64z"/><g fill="#1b1a1f"><circle cx="32" cy="48" r="10"/><circle cx="90" cy="48" r="10"/></g><g fill="#c9cad2"><circle cx="32" cy="48" r="4.5"/><circle cx="90" cy="48" r="4.5"/></g></svg>`;

  const telas = {
    loja: {
      fala: 'Quero um site para a minha loja de carros.',
      url: 'garagemlume.com.br',
      cor: '#e2442f',
      etapas: ['Montei a página com o nome da loja.', 'Coloquei os carros com preço.', 'Pronto. Arraste o valor para filtrar os carros.'],
      html: `<div class="linha" data-p="0"><span class="nome">Garagem Lume</span><button class="acao" type="button" data-zap>Chamar no WhatsApp</button></div>
        <h4 data-p="0" style="margin-top:26px">Seu próximo carro<br>está a uma conversa.</h4>
        <div data-p="2" style="margin-top:20px"><label class="linha" for="of-valor"><b>Até quanto você quer pagar?</b><output for="of-valor">R$ 100 mil</output></label><input id="of-valor" type="range" min="40" max="100" step="5" value="100"></div>
        <div class="carros" data-p="1">
          <div class="carro" data-valor="48">${carro('#e2442f')}<b>Hatch 2019</b><span>R$ 48 mil</span></div>
          <div class="carro" data-valor="69">${carro('#3d63d8')}<b>Sedã 2021</b><span>R$ 69 mil</span></div>
          <div class="carro" data-valor="96">${carro('#8a8f9c')}<b>SUV 2022</b><span>R$ 96 mil</span></div>
        </div>`,
      ligar() {
        const faixa = tela.querySelector('#of-valor');
        const saida = tela.querySelector('output');
        faixa.addEventListener('input', () => {
          saida.textContent = `R$ ${faixa.value} mil`;
          tela.querySelectorAll('.carro').forEach((c) => c.classList.toggle('fora', +c.dataset.valor > +faixa.value));
        });
        const zap = tela.querySelector('[data-zap]');
        zap.addEventListener('click', () => { zap.textContent = 'Aqui abriria a conversa'; });
      }
    },
    jogo: {
      fala: 'Crie um jogo de pênaltis para o meu time.',
      url: 'penaltis.app',
      cor: '#1f5af5',
      etapas: ['Desenhei o campo e o gol.', 'Coloquei o goleiro. Ele escolhe o canto na hora.', 'Pronto. Clique no gol para chutar.'],
      html: `<div class="linha" data-p="0"><span class="nome">Decisão nos pênaltis</span><span aria-live="polite" data-placar>Gols: 0 de 0</span></div>
        <div class="gol" data-p="0">
          <div class="trave" data-p="0">${['no alto, à esquerda', 'no alto, no meio', 'no alto, à direita', 'embaixo, à esquerda', 'embaixo, no meio', 'embaixo, à direita'].map((n, i) => `<button type="button" data-canto="${i}" aria-label="Chutar ${n}"></button>`).join('')}</div>
          <svg class="goleiro" data-p="1" viewBox="0 0 42 70" aria-hidden="true"><path d="M8 24 2 6M34 24l6-18" stroke="#f7b733" stroke-width="7" stroke-linecap="round"/><rect x="8" y="20" width="26" height="28" rx="7" fill="#f7b733"/><circle cx="21" cy="11" r="9" fill="#8a5a3c"/><path d="M15 46v20M27 46v20" stroke="#1b1a1f" stroke-width="8" stroke-linecap="round"/></svg>
          <span class="bola" data-p="1"></span>
        </div>`,
      ligar() {
        const goleiro = tela.querySelector('.goleiro');
        const bola = tela.querySelector('.bola');
        const placar = tela.querySelector('[data-placar]');
        const cantos = [...tela.querySelectorAll('[data-canto]')];
        let gols = 0, chutes = 0, livre = true;
        cantos.forEach((botao, i) => botao.addEventListener('click', async () => {
          if (!livre) return;
          livre = false;
          chutes += 1;
          const pulo = Math.floor(Math.random() * 6);
          const alvo = botao.getBoundingClientRect(), b = bola.getBoundingClientRect(), g = goleiro.getBoundingClientRect(), d = cantos[pulo].getBoundingClientRect();
          bola.style.transform = `translate(${alvo.x + alvo.width / 2 - b.x - b.width / 2}px, ${alvo.y + alvo.height / 2 - b.y - b.height / 2}px) scale(.7)`;
          goleiro.style.transform = `translate(${d.x + d.width / 2 - g.x - g.width / 2}px, ${pulo < 3 ? -22 : 14}px) rotate(${[-38, 0, 38][pulo % 3]}deg)`;
          const defendeu = pulo === i;
          if (!defendeu) gols += 1;
          await new Promise((ok) => setTimeout(ok, 420));
          placar.textContent = `${defendeu ? 'Defendeu!' : 'Gol!'} Gols: ${gols} de ${chutes}`;
          await new Promise((ok) => setTimeout(ok, 700));
          bola.style.transform = goleiro.style.transform = '';
          livre = true;
        }));
      }
    },
    agenda: {
      fala: 'Preciso de uma agenda para o meu salão.',
      url: 'salaodabia.com.br/agenda',
      cor: '#7a3fc4',
      etapas: ['Montei o dia de hoje.', 'Coloquei as clientes e o botão de confirmar.', 'Pronto. Confirme alguém ou marque um horário novo.'],
      html: `<div class="linha" data-p="0"><span class="nome">Salão da Bia</span><span aria-live="polite" data-conta></span></div>
        <h4 data-p="0" style="margin-top:22px">Hoje no salão</h4>
        <ul class="agenda" data-p="1"></ul>
        <form class="novo" data-p="2"><label class="sr-only" for="of-nome">Nome da cliente</label><input id="of-nome" maxlength="24" placeholder="Nome da cliente" autocomplete="off"><button class="acao" type="submit">Marcar</button></form>`,
      ligar() {
        const lista = tela.querySelector('.agenda');
        const conta = tela.querySelector('[data-conta]');
        let hora = 9;
        const contar = () => {
          const total = lista.children.length, ok = lista.querySelectorAll('[aria-pressed="true"]').length;
          conta.textContent = `${ok} de ${total} confirmadas`;
        };
        const marcar = (nome, ok) => {
          const li = document.createElement('li'), h = document.createElement('b'), n = document.createElement('span'), b = document.createElement('button');
          h.textContent = `${hora}h`; n.textContent = nome; b.type = 'button';
          const pinta = (v) => { b.setAttribute('aria-pressed', v); b.textContent = v ? 'Confirmada' : 'Confirmar'; b.setAttribute('aria-label', `${v ? 'Confirmada' : 'Confirmar'}: ${nome}`); };
          pinta(ok);
          b.addEventListener('click', () => { pinta(b.getAttribute('aria-pressed') !== 'true'); contar(); });
          li.append(h, n, b); lista.append(li); hora += 2; contar();
        };
        marcar('Camila, corte', true); marcar('Renata, escova', false); marcar('Lúcia, coloração', false);
        tela.querySelector('.novo').addEventListener('submit', (e) => {
          e.preventDefault();
          const campo = e.target.querySelector('input'), nome = campo.value.trim();
          if (!nome) { campo.focus(); return; }
          if (lista.children.length > 4) { lista.firstElementChild.remove(); }
          if (hora > 21) hora = 9;
          marcar(nome, false); campo.value = '';
        });
      }
    }
  };

  // ---------- Montagem em etapas ----------
  async function montar(chave) {
    const minha = ++rodada, t = telas[chave];
    pedidos.forEach((b) => b.setAttribute('aria-pressed', b.dataset.pedido === chave));
    ajustes.hidden = true;
    conversa.replaceChildren();
    tela.className = 'tela';
    tela.style.setProperty('--c', t.cor);
    endereco.textContent = t.url;
    tela.replaceChildren(criar(t.html));
    t.ligar();
    const partes = [...tela.querySelectorAll('[data-p]')];
    partes.forEach((p) => p.classList.add('falta'));
    falar('eu', t.fala);
    for (let i = 0; i < t.etapas.length; i += 1) {
      await espera(i ? 1000 : 700);
      if (minha !== rodada) return;
      partes.filter((p) => +p.dataset.p === i).forEach((p) => p.classList.remove('falta'));
      falar('ia', t.etapas[i]);
    }
    ajustes.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', 'false'));
    ajustes.hidden = false;
  }

  const cores = ['#0f8a5f', '#c2257a', '#1f5af5', '#d1540c'];
  let cor = 0;
  const mudar = {
    escuro: (b) => [tela.classList.toggle('escuro'), 'Deixe a tela escura.', 'Volte para a tela clara.', b],
    reto: (b) => [tela.classList.toggle('reto'), 'Quero os cantos retos.', 'Arredonde os cantos de novo.', b],
    cor: () => { tela.style.setProperty('--c', cores[cor++ % cores.length]); return [null, 'Troque a cor principal.']; }
  };
  ajustes.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ajuste]');
    if (!b) return;
    const [ligado, sim, nao] = mudar[b.dataset.ajuste](b);
    if (ligado !== null) b.setAttribute('aria-pressed', ligado);
    falar('eu', ligado === false ? nao : sim);
    setTimeout(() => falar('ia', 'Feito.'), calmo ? 0 : 350);
  });

  pedidos.forEach((b) => b.addEventListener('click', () => montar(b.dataset.pedido)));

  // Começa sozinha uma única vez, quando a oficina aparece na tela.
  const vigia = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    vigia.disconnect();
    if (!rodada) montar('loja');
  }, { threshold: 0.3 });
  vigia.observe(raiz);
})();

// Biblioteca de referências: filtros, salvos, link de cada referência e detalhes.
(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const PAGINA = 24;
  const ZAP = 'https://wa.me/5515991878897?text=';
  const grid = $('#lib-grid'), dlg = $('#lib-dialog'), busca = $('#lib-search'), objetivo = $('#lib-goal'), formato = $('#lib-type'), temas = $('#lib-themes'), mais = $('#lib-more');
  const params = new URLSearchParams(location.search);
  let all = [], lista = [], limite = PAGINA, tema = '', soSalvos = false, aberta = null, conta = null;

  const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const temaDe = (r) => (r.title.includes(' · ') ? r.title.split(' · ')[0] : 'Outros');
  const url = (s) => { try { const u = new URL(s); return u.protocol === 'https:' ? u.href : ''; } catch { return ''; } };
  const capa = (s) => (/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(s || '') || /^\/assets\/referencias\/[\w.-]+$/.test(s || '') ? s : url(s));
  function el(tag, cl, t) { const n = document.createElement(tag); if (cl) n.className = cl; if (t) n.textContent = t; return n; }

  // ---------- Salvos: na conta do cliente ou, sem conta, neste aparelho ----------
  const CHAVE = 'studio-salvos';
  const locais = () => { try { const v = JSON.parse(localStorage.getItem(CHAVE)); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch { return []; } };
  const guardar = (v) => { try { v.length ? localStorage.setItem(CHAVE, JSON.stringify(v)) : localStorage.removeItem(CHAVE); } catch { /* navegador sem armazenamento */ } };
  let salvos = new Set(locais());
  const enviar = async (corpo) => {
    const r = await fetch('/api/studio/saved', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
    if (!r.ok) throw Error((await r.json().catch(() => ({}))).error || 'Não foi possível salvar.');
  };
  let sumir = 0;
  function avisar(t) { const a = $('#lib-toast'); a.textContent = t; a.hidden = false; clearTimeout(sumir); sumir = setTimeout(() => { a.hidden = true; }, 3200); }

  async function alternar(ref) {
    const ligar = !salvos.has(ref.id);
    ligar ? salvos.add(ref.id) : salvos.delete(ref.id);
    pintarSalvos();
    try {
      if (conta) await enviar({ id: ref.id, on: ligar }); else guardar([...salvos]);
      avisar(ligar ? (conta ? 'Salvo na sua conta.' : 'Salvo neste aparelho. Entre na conta para ver em qualquer lugar.') : 'Tirado dos salvos.');
    } catch (e) {
      ligar ? salvos.delete(ref.id) : salvos.add(ref.id);
      pintarSalvos();
      avisar(e.message);
    }
  }
  function pintarSalvos() {
    for (const b of document.querySelectorAll('[data-salvar]')) {
      const on = salvos.has(b.dataset.salvar);
      b.setAttribute('aria-pressed', String(on));
      if (b.id === 'lib-save') b.textContent = on ? 'Salvo' : 'Salvar';
    }
    const n = all.filter((r) => salvos.has(r.id)).length;
    $('#lib-saved').textContent = n ? `Salvos (${n})` : 'Salvos';
  }

  // ---------- Capa e publicação ----------
  function rede(ref) {
    if (ref.platform) return ref.platform;
    try { const h = new URL(ref.link).hostname; return h.endsWith('instagram.com') ? 'Instagram' : h.endsWith('tiktok.com') ? 'TikTok' : h.endsWith('youtube.com') || h === 'youtu.be' ? 'YouTube' : ''; } catch { return ''; }
  }
  function embed(ref) {
    try {
      const u = new URL(ref.link), h = u.hostname;
      if (u.protocol !== 'https:') return '';
      if (['instagram.com', 'www.instagram.com'].includes(h)) { const m = u.pathname.match(/^\/(p|reel|tv)\/([\w-]+)\/?/); return m ? `https://www.instagram.com/${m[1]}/${m[2]}/embed/` : ''; }
      if (['www.tiktok.com', 'tiktok.com'].includes(h)) { const m = u.pathname.match(/\/video\/(\d+)/); return m ? 'https://www.tiktok.com/player/v1/' + m[1] : ''; }
      if (['www.youtube.com', 'youtube.com', 'm.youtube.com', 'youtu.be'].includes(h)) {
        const id = h === 'youtu.be' ? u.pathname.split('/')[1] : u.pathname.startsWith('/shorts/') ? u.pathname.split('/')[2] : u.searchParams.get('v');
        return /^[\w-]{11}$/.test(id || '') ? 'https://www.youtube-nocookie.com/embed/' + id : '';
      }
    } catch { /* link vazio */ }
    return '';
  }
  function visual(ref, detalhe = false) {
    const wrap = el('div', 'lib-image'), src = capa(ref.cover), net = rede(ref);
    const vazio = () => { wrap.classList.add('lib-no-image'); wrap.append(el('span', 'lib-placeholder', ref.type === 'Reel' ? '▶' : ref.type === 'Carrossel' ? '▤' : '◫'), el('small', '', net ? net + ' · ' + (embed(ref) ? 'Ver publicação' : 'Link original') : ref.kind === 'Modelo' ? 'Modelo de conteúdo' : 'Sem capa')); };
    if (detalhe && embed(ref)) {
      wrap.classList.add('lib-embedded');
      const f = el('iframe');
      f.src = embed(ref); f.title = 'Visualização da publicação: ' + ref.title;
      f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen';
      if (src) f.style.background = `#e9e7e3 url("${src}") center / cover`; // a capa aparece enquanto a publicação carrega
      f.allowFullscreen = true; f.referrerPolicy = 'strict-origin-when-cross-origin';
      const a = el('a', 'lib-preview-note', 'Não carregou? Abra a publicação original ↗');
      a.href = url(ref.link); a.target = '_blank'; a.rel = 'noopener noreferrer';
      wrap.append(f, a);
      return wrap;
    }
    if (src) { const i = el('img'); i.src = src; i.alt = ''; i.loading = detalhe ? 'eager' : 'lazy'; i.decoding = 'async'; i.onerror = () => { i.remove(); vazio(); }; wrap.append(i); } else vazio();
    return wrap;
  }

  // ---------- Cartões ----------
  function cartao(r, fila) {
    const item = el('div', 'lib-item'), b = el('button', 'lib-card'), image = visual(r), copy = el('div', 'lib-copy'), s = el('button', 'lib-save');
    b.type = s.type = 'button';
    image.append(el('span', 'lib-format', r.type));
    copy.append(el('span', 'lib-eyebrow', r.kind === 'Modelo' ? 'MODELO · ' + r.goal : r.status === 'pending' ? 'ANÁLISE PENDENTE' : r.goal || 'REFERÊNCIA'), el('h2', '', r.title), el('p', '', r.source || r.tags || 'Ver análise'));
    b.append(image, copy);
    b.onclick = () => abrir(r, fila());
    s.dataset.salvar = r.id;
    s.setAttribute('aria-label', 'Salvar: ' + r.title);
    s.setAttribute('aria-pressed', String(salvos.has(r.id)));
    s.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 4h11v16L12 15.8 6.5 20z"/></svg>';
    s.onclick = () => alternar(r);
    item.append(b, s);
    return item;
  }

  function filtrar() {
    const q = norm(busca.value.trim());
    lista = all.filter((r) => (!tema || temaDe(r) === tema) && (!formato.value || r.type === formato.value) && (!objetivo.value || r.goal === objetivo.value) && (!soSalvos || salvos.has(r.id)) && (!q || norm([r.title, r.type, r.goal, r.tags, r.source, r.analysis].join(' ')).includes(q)));
  }
  function render(focar = -1) {
    filtrar();
    const visiveis = lista.slice(0, limite);
    grid.replaceChildren(...visiveis.map((r) => cartao(r, () => lista)));
    $('#lib-count').textContent = `${lista.length} ${lista.length === 1 ? 'referência' : 'referências'}`;
    $('#lib-clear').hidden = !(tema || formato.value || objetivo.value || busca.value.trim() || soSalvos);
    mais.hidden = lista.length <= limite;
    mais.textContent = `Mostrar mais ${Math.min(PAGINA, lista.length - limite)}`;
    if (!lista.length) grid.append(el('p', 'lib-empty', soSalvos && !salvos.size ? 'Você ainda não salvou nada. Toque no marcador de uma referência para guardar aqui.' : 'Nada por aqui com esses filtros. Limpe os filtros e tente de novo.'));
    for (const b of temas.children) b.setAttribute('aria-pressed', String(b.dataset.tema === tema));
    $('#lib-saved').setAttribute('aria-pressed', String(soSalvos));
    if (focar >= 0) grid.children[focar]?.querySelector('.lib-card')?.focus();
    marcarAbas();
    gravarUrl();
  }
  function marcarAbas() {
    for (const a of document.querySelectorAll('[data-aba]')) a.dataset.aba === (soSalvos ? 'salvos' : 'biblioteca') ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  }
  // O endereço guarda os filtros: dá para voltar, atualizar ou mandar para alguém.
  function gravarUrl() {
    const p = new URLSearchParams();
    if (params.get('perfil')) p.set('perfil', params.get('perfil'));
    for (const [k, v] of [['tema', tema], ['formato', formato.value], ['objetivo', objetivo.value], ['busca', busca.value.trim()], ['salvos', soSalvos ? '1' : ''], ['ref', aberta?.id]]) if (v) p.set(k, v);
    history.replaceState(null, '', location.pathname + (p.size ? '?' + p : ''));
  }
  const mudou = () => { limite = PAGINA; render(); };

  // ---------- Detalhe ----------
  let fila = [];
  function abrir(ref, de) {
    aberta = ref; fila = de;
    $('#lib-visual').replaceChildren(visual(ref, true));
    $('#lib-meta').textContent = [ref.type, ref.goal, ref.kind === 'Modelo' ? 'Modelo' : ref.status === 'pending' ? 'Análise pendente' : ''].filter(Boolean).join(' · ');
    $('#lib-title').textContent = ref.title;
    $('#lib-source').textContent = ref.source || '';
    const nota = $('#lib-analysis-note');
    nota.hidden = !['template', 'metadata', 'ai-metadata'].includes(ref.analysisMode);
    nota.textContent = ref.analysisMode === 'ai-metadata' ? 'Análise automática baseada nos metadados públicos.' : ref.analysisMode === 'metadata' ? 'Dicas de formato com os metadados disponíveis.' : 'Sugestões de formato; a publicação ainda não foi analisada.';
    for (const k of ['analysis', 'use', 'techniques']) $('#lib-' + k).textContent = ref[k] || 'Ainda não preenchido.';
    const link = $('#lib-link');
    link.hidden = !url(ref.link);
    link.hidden ? link.removeAttribute('href') : (link.href = url(ref.link));
    $('#lib-want').href = ZAP + encodeURIComponent(`Oi Matheus! Vi esta referência no Estúdio Criativo e quero gravar algo assim: "${ref.title}"\n${endereco(ref)}`);
    $('#lib-save').dataset.salvar = ref.id;
    const i = fila.indexOf(ref);
    $('#lib-prev').disabled = i <= 0;
    $('#lib-next').disabled = i < 0 || i >= fila.length - 1;
    pintarSalvos();
    if (!dlg.open) dlg.showModal();
    dlg.scrollTop = 0;
    gravarUrl();
  }
  const endereco = (ref) => `${location.origin}${location.pathname}?ref=${encodeURIComponent(ref.id)}`;
  const andar = (n) => { const r = fila[fila.indexOf(aberta) + n]; if (r) abrir(r, fila); };
  $('#lib-prev').onclick = () => andar(-1);
  $('#lib-next').onclick = () => andar(1);
  $('#lib-save').onclick = () => aberta && alternar(aberta);
  $('#lib-copy').onclick = async () => {
    const b = $('#lib-copy');
    try { await navigator.clipboard.writeText(endereco(aberta)); b.textContent = 'Link copiado'; } catch { b.textContent = 'Não deu para copiar'; }
    setTimeout(() => { b.textContent = 'Copiar link'; }, 2000);
  };
  $('#lib-close').onclick = () => dlg.close();
  dlg.onclick = (e) => { if (e.target === dlg) dlg.close(); };
  dlg.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') andar(-1); if (e.key === 'ArrowRight') andar(1); });
  dlg.addEventListener('close', () => { $('#lib-visual').replaceChildren(); aberta = null; soSalvos ? render() : gravarUrl(); });

  // ---------- Sugestões ----------
  function sugerir(ids = []) {
    let l = ids.map((i) => all.find((r) => r.id === i)).filter(Boolean).slice(0, 8);
    if (!l.length) {
      const rank = all.map((r, i) => ({ r, n: (r.kind === 'Referência' ? 3 : 0) + (r.status === 'published' ? 2 : 0) + (r.cover ? 2 : 0) - i / 1000 })).sort((a, b) => b.n - a.n).map((x) => x.r);
      const vistos = new Set();
      for (const r of rank) if (l.length < 4 && !vistos.has(temaDe(r))) { l.push(r); vistos.add(temaDe(r)); }
      for (const r of rank) if (l.length < 4 && !l.includes(r)) l.push(r);
    }
    $('#lib-suggest-grid').replaceChildren(...l.map((r) => cartao(r, () => l)));
    $('#lib-suggest').hidden = !l.length || soSalvos;
  }

  function montarFiltros() {
    const conta = new Map();
    for (const r of all) conta.set(temaDe(r), (conta.get(temaDe(r)) || 0) + 1);
    const nomes = [...conta.keys()].sort((a, b) => (a === 'Outros') - (b === 'Outros') || conta.get(b) - conta.get(a));
    temas.replaceChildren(...['', ...nomes].map((t) => { const b = el('button', 'lib-filter', t || 'Todos os temas'); b.type = 'button'; b.dataset.tema = t; b.onclick = () => { tema = t; mudou(); }; return b; }));
    if (tema && !conta.has(tema)) tema = '';
    for (const [sel, chave] of [[formato, 'type'], [objetivo, 'goal']]) {
      const antes = sel.value || params.get(chave === 'type' ? 'formato' : 'objetivo') || '';
      while (sel.options.length > 1) sel.remove(1);
      for (const v of [...new Set(all.map((r) => r[chave]).filter(Boolean))].sort()) sel.add(new Option(v, v));
      sel.value = [...sel.options].some((o) => o.value === antes) ? antes : '';
    }
  }

  busca.oninput = mudou; objetivo.onchange = mudou; formato.onchange = mudou;
  $('#lib-saved').onclick = () => { soSalvos = !soSalvos; $('#lib-suggest').hidden = soSalvos; mudou(); };
  $('#lib-clear').onclick = () => { tema = ''; soSalvos = false; busca.value = formato.value = objetivo.value = ''; $('#lib-suggest').hidden = false; mudou(); busca.focus(); };
  mais.onclick = () => { const i = limite; limite += PAGINA; render(i); };

  tema = params.get('tema') || '';
  busca.value = params.get('busca') || '';
  soSalvos = params.get('salvos') === '1';
  const pedida = params.get('ref');

  (async () => {
    try {
      const r = await fetch('referencias.json', { cache: 'no-cache' });
      if (!r.ok) throw Error();
      all = (await r.json()).filter((x) => x.status !== 'draft');
    } catch { $('#lib-count').textContent = 'Não foi possível carregar o acervo. Atualize a página.'; return; }
    montarFiltros();
    render();
    const mostrar = () => { const r = pedida && !aberta && all.find((x) => x.id === pedida); if (r) abrir(r, lista.includes(r) ? lista : [r]); return !!r; };
    const achou = mostrar();

    conta = await window.studioAccount;
    let ids = [];
    if (conta) {
      const privadas = Array.isArray(conta.privateRefs) ? conta.privateRefs : [], pid = new Set(privadas.map((x) => x.id));
      all = [...privadas, ...all.filter((x) => !pid.has(x.id))];
      const daqui = locais().filter((x) => !(conta.saved || []).includes(x));
      salvos = new Set([...(conta.saved || []), ...daqui]);
      if (daqui.length) enviar({ ids: daqui }).then(() => guardar([])).catch(() => {});
      ids = conta.recommendations || [];
    } else if (params.get('perfil')) {
      try { const p = await (await fetch('recomendacoes.json', { cache: 'no-cache' })).json(); if (Object.hasOwn(p, params.get('perfil'))) ids = p[params.get('perfil')]; } catch { /* segue com a sugestão geral */ }
    }
    if (conta) { montarFiltros(); render(); if (pedida && !achou) mostrar(); }
    sugerir(ids);
    pintarSalvos();
  })();
})();

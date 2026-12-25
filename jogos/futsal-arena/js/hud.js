import * as THREE from 'three';
import { HL, HW, AREA_R, AREA_SEG } from './config.js';

const $ = id => document.getElementById(id);
const HINTS = {
  kb: {
    atk: [['J', 'Passe'], ['K', 'Chute (segure)'], ['L', 'Enfiado'], ['I', 'Cavadinha'], ['Espaço', 'Finta'], ['Shift', 'Corre']],
    def: [['J/Q', 'Trocar'], ['K', 'Desarme · segure: pressiona'], ['L', '2º marcador'], ['Espaço', 'Carrinho'], ['Shift', 'Corre']],
  },
  pad: {
    atk: [['A', 'Passe'], ['B', 'Chute'], ['Y', 'Enfiado'], ['X', 'Cavadinha'], ['RB', 'Finta'], ['RT', 'Corre']],
    def: [['A/LB', 'Trocar'], ['B', 'Desarme'], ['Y', '2º marcador'], ['RB', 'Carrinho'], ['RT', 'Corre']],
  },
};

export class Hud {
  constructor() {
    this.el = { sb: $('sb'), nA: $('nA'), nB: $('nB'), cA: $('cA'), cB: $('cB'), sA: $('sA'), sB: $('sB'), clk: $('clk'), fA: $('fA'), fB: $('fB'),
      banner: $('banner'), bBig: $('bBig'), bSmall: $('bSmall'), count: $('count'), plabel: $('plabel'), pName: $('pName'), pPow: $('pPow'), pSta: $('pSta'),
      radar: $('radar'), toasts: $('toasts'), fade: $('fade'), replay: $('replay'), hint: $('hint'), hud: $('hud'), inter: $('inter') };
    this.ctx = this.el.radar.getContext('2d');
    this.cache = {}; this.v = new THREE.Vector3(); this.bannerT = 0; this.frame = 0;
  }

  init3D(scene) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.64, 40), new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.95, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.015; ring.renderOrder = 2;
    const tri = new THREE.Mesh(new THREE.CircleGeometry(0.2, 3), ring.material);
    tri.rotation.x = -Math.PI / 2; tri.position.y = 0.016;
    this.ring = ring; this.tri = tri;
    scene.add(ring, tri);
    ring.visible = tri.visible = false;
  }

  set(k, el, v, prop = 'textContent') { if (this.cache[k] !== v) { this.cache[k] = v; el[prop] = v; } }

  show(on) { this.el.hud.classList.toggle('on', on); if (!on) { this.ring.visible = this.tri.visible = false; this.el.plabel.style.display = 'none'; } }

  setTeams(A, B) {
    this.el.nA.textContent = A.short; this.el.nB.textContent = B.short;
    this.el.cA.style.background = A.kit.shirt; this.el.cB.style.background = B.kit.shirt;
    this.el.cA.style.borderColor = A.kit.shorts; this.el.cB.style.borderColor = B.kit.shorts;
    this.cache = {};
  }

  banner(big, small = '', ms = 1900, color) {
    const e = this.el;
    e.bBig.textContent = big; e.bSmall.textContent = small;
    e.banner.style.setProperty('--bc', color || '#ff6b1a');
    e.banner.classList.remove('on'); void e.banner.offsetWidth; e.banner.classList.add('on');
    this.bannerT = ms / 1000;
  }

  toast(html, ms = 2600) {
    const d = document.createElement('div');
    d.className = 'toast'; d.innerHTML = html;
    this.el.toasts.appendChild(d);
    setTimeout(() => d.classList.add('out'), ms);
    setTimeout(() => d.remove(), ms + 400);
    while (this.el.toasts.children.length > 3) this.el.toasts.firstChild.remove();
  }

  setFade(v) { this.el.fade.style.opacity = v; }
  showReplay(on) { this.el.replay.classList.toggle('on', on); }

  update(m, cam, dt, device) {
    const e = this.el, [A, B] = m.teams;
    this.frame++;
    if (this.bannerT > 0) { this.bannerT -= dt; if (this.bannerT <= 0) e.banner.classList.remove('on'); }
    this.set('sA', e.sA, String(A.score)); this.set('sB', e.sB, String(B.score));
    const c = Math.ceil(m.clock), mm = String(Math.floor(c / 60)).padStart(2, '0'), ss = String(c % 60).padStart(2, '0');
    this.set('clk', e.clk, `${m.half}ºT ${mm}:${ss}`);
    const dots = t => Array.from({ length: 5 }, (_, i) => `<i class="${i < t.fouls ? 'on' : ''}"></i>`).join('') + (t.fouls > 5 ? `<b>+${t.fouls - 5}</b>` : '');
    this.set('fA', e.fA, dots(A), 'innerHTML'); this.set('fB', e.fB, dots(B), 'innerHTML');
    m.world.setScoreboard(A.short, B.short, A.score, B.score, `${m.half}ºT ${mm}:${ss}`);

    // contagem dos 4 segundos
    let left = null, who = null;
    if (m.phase === 'setpiece' && m.sp && m.sp.timed && m.sp.left != null) { left = m.sp.left; who = m.sp.team; }
    else if (m.phase === 'play' && m.ball.holder) { left = 4 - m.ball.holder.ai.holdT; who = m.ball.holder.team; }
    if (left != null && left < 4.05) {
      e.count.style.display = 'flex';
      this.set('cnt', e.count, `<b>${Math.max(0, Math.ceil(left))}</b><span>${who.short} · 4 segundos</span>`, 'innerHTML');
      e.count.classList.toggle('hot', left < 1.6);
    } else e.count.style.display = 'none';

    // jogador controlado
    const t = m.humanTeam, p = t && t.controlled;
    const live = p && p.active() && (m.phase === 'play' || m.phase === 'setpiece');
    this.ring.visible = this.tri.visible = !!live;
    if (live) {
      this.ring.position.x = p.pos.x; this.ring.position.z = p.pos.z;
      const f = p.facingVec();
      this.tri.position.x = p.pos.x + f.x * 0.82; this.tri.position.z = p.pos.z + f.z * 0.82;
      this.tri.rotation.z = -p.facing;
      const sc = 1 + Math.sin(performance.now() / 160) * 0.05;
      this.ring.scale.set(sc, sc, 1);
      this.v.set(p.pos.x, 2.25, p.pos.z).project(cam);
      const x = (this.v.x + 1) / 2 * innerWidth, y = (1 - this.v.y) / 2 * innerHeight;
      e.plabel.style.display = 'block';
      e.plabel.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
      this.set('pName', e.pName, `${p.ident.num} · ${p.ident.name}`);
      e.pPow.style.width = (m.charge * 100).toFixed(1) + '%';
      e.pPow.parentElement.style.opacity = m.charge > 0 ? 1 : 0;
      e.pPow.style.background = m.chargeKind === 'shoot' ? (m.charge > 0.82 ? '#ff3b30' : '#ffd23f') : '#39e5ff';
      e.pSta.style.width = (p.stamina * 100).toFixed(0) + '%';
      const hasBall = m.ball.owner === p || m.ball.holder === p || (m.phase === 'setpiece' && m.sp?.team === t);
      const mode = (device === 'pad' ? 'pad' : 'kb') + (hasBall ? 'atk' : 'def');
      if (this.cache.hint !== mode && device !== 'touch') {
        this.cache.hint = mode;
        const H = HINTS[device === 'pad' ? 'pad' : 'kb'][hasBall ? 'atk' : 'def'];
        e.hint.innerHTML = H.map(([k, v]) => `<span><kbd>${k}</kbd>${v}</span>`).join('');
      }
      document.body.classList.toggle('atk', hasBall);
    } else e.plabel.style.display = 'none';

    if (this.frame % 2 === 0) this.drawRadar(m);
  }

  drawRadar(m) {
    const c = this.el.radar, g = this.ctx, W = c.width, H = c.height, pad = 6;
    const sx = (W - pad * 2) / (HL * 2), sz = (H - pad * 2) / (HW * 2);
    const X = x => pad + (x + HL) * sx, Y = z => pad + (z + HW) * sz;
    g.clearRect(0, 0, W, H);
    g.fillStyle = 'rgba(8,14,28,0.72)'; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = 1;
    g.strokeRect(X(-HL), Y(-HW), HL * 2 * sx, HW * 2 * sz);
    g.beginPath(); g.moveTo(X(0), Y(-HW)); g.lineTo(X(0), Y(HW)); g.stroke();
    g.beginPath(); g.ellipse(X(0), Y(0), 3 * sx, 3 * sz, 0, 0, Math.PI * 2); g.stroke();
    for (const sg of [-1, 1]) { g.beginPath(); g.ellipse(X(sg * HL), Y(0), AREA_R * sx, (AREA_R + AREA_SEG) * sz, 0, sg > 0 ? Math.PI / 2 : -Math.PI / 2, sg > 0 ? Math.PI * 1.5 : Math.PI / 2); g.stroke(); }
    const ctrl = m.humanTeam?.controlled;
    for (const t of m.teams) for (const p of t.players) {
      if (!p.active()) continue;
      g.fillStyle = p.kit.shirt;
      g.beginPath(); g.arc(X(p.pos.x), Y(p.pos.z), p === ctrl ? 4.2 : 3.3, 0, Math.PI * 2); g.fill();
      g.strokeStyle = p === ctrl ? '#ffd23f' : 'rgba(0,0,0,0.6)'; g.lineWidth = p === ctrl ? 2 : 1; g.stroke();
    }
    const b = m.ball;
    g.fillStyle = '#fff'; g.beginPath(); g.arc(X(b.x), Y(b.z), 2.4, 0, Math.PI * 2); g.fill();
  }

  showInterval(m, title, final) {
    const [A, B] = m.teams, e = this.el.inter;
    const tp = A.stats.poss + B.stats.poss || 1;
    const rows = [
      ['Posse de bola', Math.round(A.stats.poss / tp * 100) + '%', Math.round(B.stats.poss / tp * 100) + '%', A.stats.poss, B.stats.poss],
      ['Finalizações', A.stats.shots, B.stats.shots],
      ['No alvo', A.stats.onTarget, B.stats.onTarget],
      ['Defesas do goleiro', A.stats.saves, B.stats.saves],
      ['Passes certos', `${A.stats.passOk}/${A.stats.passes}`, `${B.stats.passOk}/${B.stats.passes}`, A.stats.passOk, B.stats.passOk],
      ['Faltas', A.stats.fouls, B.stats.fouls],
      ['Escanteios', A.stats.corners, B.stats.corners],
    ];
    $('iTitle').textContent = title;
    let res = '';
    if (final) res = A.score > B.score ? `Vitória do ${A.name}!` : A.score < B.score ? `Vitória do ${B.name}` : 'Empate';
    $('iRes').textContent = res;
    $('iScore').innerHTML = `<span><i style="background:${A.kit.shirt}"></i>${A.name}</span><b>${A.score} – ${B.score}</b><span>${B.name}<i style="background:${B.kit.shirt}"></i></span>`;
    $('iStats').innerHTML = rows.map(([l, a, b, na = a, nb = b]) => {
      const s = (+na) + (+nb) || 1, pa = (+na) / s * 100;
      return `<div class="st"><b>${a}</b><div><span>${l}</span><div class="bar"><i style="width:${pa}%;background:${A.kit.shirt}"></i><i style="width:${100 - pa}%;background:${B.kit.shirt}"></i></div></div><b>${b}</b></div>`;
    }).join('');
    $('iNext').style.display = final ? 'none' : '';
    $('iAgain').style.display = final ? '' : 'none';
    e.classList.add('on');
  }
  hideInterval() { this.el.inter.classList.remove('on'); }
}

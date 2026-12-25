import { World } from './world.js';
import { Match } from './match.js';
import { Input } from './input.js';
import { Sfx } from './audio.js';
import { Hud } from './hud.js';
import { CameraRig } from './camera.js';
import { TEAMS, DIFFS } from './config.js';

const $ = id => document.getElementById(id);

async function boot() {
  try {
    await Promise.race([
      Promise.all(['800 64px "Saira Condensed"', '700 64px "Saira Condensed"', 'italic 800 64px "Saira Condensed"'].map(f => document.fonts.load(f))),
      new Promise(r => setTimeout(r, 2500)),
    ]);
  } catch { /* segue com fonte de fallback */ }

  const world = new World($('stage'));
  const input = new Input();
  const sfx = new Sfx();
  const hud = new Hud(); hud.init3D(world.scene);
  const cam = new CameraRig(world.camera);
  const state = { home: 0, away: 2, mins: 4, diff: 'pro' };
  try { Object.assign(state, JSON.parse(localStorage.getItem('futsal-arena-menu') || '{}')); } catch { /* sem storage */ }
  const save = () => { try { localStorage.setItem('futsal-arena-menu', JSON.stringify(state)); } catch { /* ok */ } };

  let match = null, demo = null, paused = false, mode = 'menu';

  const rating = t => Math.round((t.r.atk + t.r.pas + t.r.def + t.r.gk + t.r.pace) / 5);
  function renderTeam(el, i, label) {
    const t = TEAMS[i];
    el.querySelector('.crest').style.cssText = `--a:${t.home.shirt};--b:${t.home.shorts};--c:${t.home.num}`;
    el.querySelector('.crest').textContent = t.short;
    el.querySelector('.tn').textContent = t.name;
    el.querySelector('.ov').textContent = rating(t);
    el.querySelector('.rt').innerHTML = [['Ataque', t.r.atk], ['Passe', t.r.pas], ['Defesa', t.r.def], ['Goleiro', t.r.gk], ['Velocidade', t.r.pace]]
      .map(([l, v]) => `<div><span>${l}</span><i><b style="width:${(v - 60) / 35 * 100}%"></b></i><em>${v}</em></div>`).join('');
  }
  function renderMenu() {
    renderTeam($('tcA'), state.home); renderTeam($('tcB'), state.away);
    for (const b of document.querySelectorAll('#segMins button')) b.classList.toggle('on', +b.dataset.v === state.mins);
    for (const b of document.querySelectorAll('#segDiff button')) b.classList.toggle('on', b.dataset.v === state.diff);
  }
  function shiftTeam(which, d) {
    const other = which === 'home' ? state.away : state.home;
    let v = state[which];
    do v = (v + d + TEAMS.length) % TEAMS.length; while (v === other);
    state[which] = v; save(); renderMenu(); startDemo();
  }
  for (const b of document.querySelectorAll('[data-shift]')) b.addEventListener('click', () => shiftTeam(b.dataset.shift, +b.dataset.d));
  for (const b of document.querySelectorAll('#segMins button')) b.addEventListener('click', () => { state.mins = +b.dataset.v; save(); renderMenu(); });
  for (const b of document.querySelectorAll('#segDiff button')) b.addEventListener('click', () => { state.diff = b.dataset.v; save(); renderMenu(); });

  function startDemo() {
    demo?.dispose();
    demo = new Match({ world, input, sfx, hud, cam, home: TEAMS[state.home], away: TEAMS[state.away], demo: true, halfLen: 99999, diff: DIFFS.pro });
    cam.menu = true;
  }
  function startMatch() {
    sfx.init();
    demo?.dispose(); demo = null;
    match?.dispose();
    match = new Match({ world, input, sfx, hud, cam, home: TEAMS[state.home], away: TEAMS[state.away], halfLen: state.mins * 60, diff: DIFFS[state.diff] });
    hud.setTeams(match.teams[0], match.teams[1]);
    hud.hideInterval(); hud.show(true);
    cam.menu = false; mode = 'game';
    $('menu').classList.remove('on');
    setPause(false);
    document.body.classList.add('ingame');
  }
  function toMenu() {
    match?.dispose(); match = null;
    hud.show(false); hud.hideInterval(); setPause(false);
    $('menu').classList.add('on'); mode = 'menu';
    document.body.classList.remove('ingame');
    sfx.setExcitement(0, true);
    startDemo();
  }
  function setPause(on) {
    paused = on; $('pause').classList.toggle('on', on);
    if (on) sfx.setExcitement(0, true);
  }
  $('play').addEventListener('click', startMatch);
  $('pResume').addEventListener('click', () => setPause(false));
  $('pRestart').addEventListener('click', startMatch);
  $('pMenu').addEventListener('click', toMenu);
  $('pauseBtn').addEventListener('click', () => setPause(!paused));
  $('iNext').addEventListener('click', () => { hud.hideInterval(); match.startSecondHalf(); });
  $('iAgain').addEventListener('click', startMatch);
  $('iMenu').addEventListener('click', toMenu);
  $('pSound').addEventListener('click', () => { sfx.muted = !sfx.muted; $('pSound').textContent = sfx.muted ? 'Som: desligado' : 'Som: ligado'; });
  document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'game') setPause(true); });

  window.claude?.hot?.snapshot?.(() => ({ state }));
  const restore = d => { if (d?.state) Object.assign(state, d.state); renderMenu(); startDemo(); };
  if (window.claude?.hot?.ready) window.claude.hot.ready(restore); else restore(window.claude?.hot?.data ?? {});

  $('loading').remove();
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000) || 0.016;
    last = now;
    input.update(dt);
    if (mode === 'game' && match) {
      if (input.pressed('pause') && match.phase !== 'interval' && match.phase !== 'end') setPause(!paused);
      if (!paused) match.update(dt);
      hud.update(match, world.camera, dt, input.lastDevice);
      cam.update(dt, match.camFocus());
    } else if (demo) {
      demo.update(dt);
      cam.update(dt, demo.camFocus());
    }
    world.update(dt);
    world.render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  window.__futsal = { get match() { return match; }, get demo() { return demo; }, world, input };
}

boot().catch(err => {
  console.error(err);
  const l = $('loading');
  if (l) l.textContent = 'Não foi possível iniciar o 3D neste navegador (WebGL). ' + (err?.message || '');
});

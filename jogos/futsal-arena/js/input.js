// Teclado + Gamepad + Toque, unificados em botões lógicos
export const BTNS = ['pass', 'shoot', 'through', 'lob', 'skill', 'sprint', 'switch', 'pause', 'camera'];

const KEYMAP = {
  KeyJ: 'pass', KeyK: 'shoot', KeyL: 'through', KeyI: 'lob', KeyU: 'lob', Space: 'skill',
  ShiftLeft: 'sprint', ShiftRight: 'sprint', KeyQ: 'switch', Escape: 'pause', KeyP: 'pause', KeyC: 'camera',
};
const MOVE = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
// Gamepad padrão (Xbox): A passe, B chute, X cavadinha, Y enfiado, LB troca, RB finta, LT/RT corrida
const PADMAP = { 0: 'pass', 1: 'shoot', 2: 'lob', 3: 'through', 4: 'switch', 5: 'skill', 6: 'sprint', 7: 'sprint', 8: 'camera', 9: 'pause' };

export class Input {
  constructor() {
    this.keys = new Set();
    this.b = {};
    for (const k of BTNS) this.b[k] = { down: false, prev: false, t: 0, held: 0 };
    this.stick = { x: 0, y: 0 };
    this.touch = { x: 0, y: 0, btn: {} };
    this.anyPressed = false;
    this.lastDevice = 'kb';
    this.enabled = true;
    addEventListener('keydown', e => {
      if (KEYMAP[e.code] || MOVE[e.code]) { if (this.enabled) e.preventDefault(); }
      this.keys.add(e.code); this.lastDevice = 'kb';
    });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    this.initTouch();
  }

  initTouch() {
    const pad = document.getElementById('tpad');
    if (!pad) return;
    const base = document.getElementById('tstick'), knob = document.getElementById('tknob');
    let id = null, ox = 0, oy = 0;
    const R = 56;
    pad.addEventListener('pointerdown', e => {
      id = e.pointerId; ox = e.clientX; oy = e.clientY; pad.setPointerCapture(id);
      base.style.left = ox + 'px'; base.style.top = oy + 'px'; base.classList.add('on');
      knob.style.transform = 'translate(-50%,-50%)';
      this.lastDevice = 'touch'; document.body.classList.add('touch');
    });
    pad.addEventListener('pointermove', e => {
      if (e.pointerId !== id) return;
      let dx = e.clientX - ox, dy = e.clientY - oy;
      const l = Math.hypot(dx, dy);
      if (l > R) { dx *= R / l; dy *= R / l; }
      this.touch.x = dx / R; this.touch.y = dy / R;
      knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    });
    const end = e => {
      if (e.pointerId !== id) return;
      id = null; this.touch.x = this.touch.y = 0; base.classList.remove('on');
    };
    pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
    for (const el of document.querySelectorAll('[data-tb]')) {
      const name = el.dataset.tb;
      el.addEventListener('pointerdown', e => { e.preventDefault(); el.setPointerCapture(e.pointerId); this.touch.btn[name] = true; el.classList.add('on'); this.lastDevice = 'touch'; document.body.classList.add('touch'); });
      const up = () => { this.touch.btn[name] = false; el.classList.remove('on'); };
      el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    }
    addEventListener('touchstart', () => document.body.classList.add('touch'), { once: true, passive: true });
  }

  update(dt) {
    // Eixos
    let kx = 0, ky = 0;
    for (const [code, [x, y]] of Object.entries(MOVE)) if (this.keys.has(code)) { kx += x; ky += y; }
    kx = Math.max(-1, Math.min(1, kx)); ky = Math.max(-1, Math.min(1, ky));
    let gx = 0, gy = 0;
    const pdown = {};
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const gp of pads) {
      if (!gp || !gp.connected) continue;
      const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
      if (Math.hypot(ax, ay) > 0.18) { gx = ax; gy = ay; this.lastDevice = 'pad'; }
      // D-pad
      if (gp.buttons[12]?.pressed) gy = -1; if (gp.buttons[13]?.pressed) gy = 1;
      if (gp.buttons[14]?.pressed) gx = -1; if (gp.buttons[15]?.pressed) gx = 1;
      for (const [i, name] of Object.entries(PADMAP)) {
        const b = gp.buttons[i];
        if (b && (b.pressed || b.value > 0.4)) { pdown[name] = true; this.lastDevice = 'pad'; }
      }
      break;
    }
    let sx = 0, sy = 0;
    if (kx || ky) { sx = kx; sy = ky; }
    else if (gx || gy) { sx = gx; sy = gy; }
    else if (this.touch.x || this.touch.y) { sx = this.touch.x; sy = this.touch.y; }
    const l = Math.hypot(sx, sy);
    if (l > 1) { sx /= l; sy /= l; }
    this.stick.x = sx; this.stick.y = sy;

    this.anyPressed = false;
    for (const name of BTNS) {
      const s = this.b[name];
      let kd = false;
      for (const [code, n] of Object.entries(KEYMAP)) if (n === name && this.keys.has(code)) { kd = true; break; }
      const down = this.enabled && (kd || !!pdown[name] || !!this.touch.btn[name]);
      s.prev = s.down; s.down = down;
      if (down) s.t += dt;
      if (!down && s.prev) s.held = s.t;
      if (!down && !s.prev) s.t = 0;
      if (down && !s.prev) { s.t = 0; if (name !== 'sprint') this.anyPressed = true; }
    }
  }

  down(n) { return this.b[n].down; }
  pressed(n) { return this.b[n].down && !this.b[n].prev; }
  released(n) { return !this.b[n].down && this.b[n].prev; }
  heldTime(n) { const s = this.b[n]; return s.down ? s.t : s.held; }
  stickMag() { return Math.hypot(this.stick.x, this.stick.y); }
}

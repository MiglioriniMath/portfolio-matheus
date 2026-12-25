// Sons 100% sintetizados com WebAudio (sem arquivos externos)
export class Sfx {
  constructor() { this.ctx = null; this.muted = false; this.excite = 0.2; }

  init() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    try { this.ctx = new C(); } catch { return; }
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = 0.9; this.master.connect(c.destination);
    this.noise = this._noiseBuf(3);
    // Torcida ambiente
    const src = c.createBufferSource(); src.buffer = this._noiseBuf(5, true); src.loop = true;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.5;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
    this.crowd = c.createGain(); this.crowd.gain.value = 0.0;
    src.connect(bp).connect(lp).connect(this.crowd).connect(this.master); src.start();
    // "Ondas" da torcida
    const lfo = c.createOscillator(); lfo.frequency.value = 0.13;
    const lg = c.createGain(); lg.gain.value = 0.012; lfo.connect(lg).connect(this.crowd.gain); lfo.start();
  }

  _noiseBuf(sec, pink) {
    const c = this.ctx, n = Math.floor(c.sampleRate * sec);
    const b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (pink) { b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0527; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2; }
      else d[i] = w;
    }
    return b;
  }

  get ok() { return this.ctx && !this.muted && this.ctx.state === 'running'; }

  setExcitement(x, menu) {
    if (!this.ctx) return;
    const g = this.muted ? 0 : (menu ? 0.03 : 0.05 + x * 0.13);
    this.crowd.gain.setTargetAtTime(g, this.ctx.currentTime, 0.6);
  }

  _env(node, t0, a, peak, dec) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + dec);
    node.connect(g); g.connect(this.master);
    return g;
  }

  _noiseShot(t0, type, freq, q, peak, dec, a = 0.004) {
    const c = this.ctx, s = c.createBufferSource(); s.buffer = this.noise;
    s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    s.connect(f); this._env(f, t0, a, peak, dec);
    s.start(t0, Math.random() * 2); s.stop(t0 + a + dec + 0.05);
  }

  kick(power = 0.5) {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(170, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.09);
    this._env(o, t, 0.003, 0.25 + power * 0.55, 0.12); o.start(t); o.stop(t + 0.16);
    this._noiseShot(t, 'bandpass', 1800, 0.8, 0.12 + power * 0.25, 0.05);
  }

  bounce(v) {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(60, t + 0.06);
    this._env(o, t, 0.002, Math.min(0.35, v * 0.05), 0.08); o.start(t); o.stop(t + 0.12);
  }

  post() {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime;
    for (const [f, a] of [[880, 0.22], [1390, 0.14], [2210, 0.09], [3100, 0.05]]) {
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      this._env(o, t, 0.002, a, 0.7); o.start(t); o.stop(t + 0.8);
    }
    this.kick(0.6);
  }

  net() { if (this.ok) this._noiseShot(this.ctx.currentTime, 'lowpass', 1200, 0.7, 0.35, 0.4, 0.01); }
  catchBall() { if (!this.ok) return; this._noiseShot(this.ctx.currentTime, 'lowpass', 500, 1, 0.45, 0.12); }

  squeak() {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.type = 'triangle';
    const f0 = 2300 + Math.random() * 900;
    o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * 1.35, t + 0.07);
    this._env(o, t, 0.01, 0.035, 0.07); o.start(t); o.stop(t + 0.1);
  }

  whistle(kind = 'short') {
    if (!this.ok) return;
    const c = this.ctx;
    const blasts = kind === 'long' ? [[0, 0.9]] : kind === 'triple' ? [[0, 0.3], [0.4, 0.3], [0.8, 1.0]] : kind === 'double' ? [[0, 0.18], [0.26, 0.4]] : [[0, 0.32]];
    for (const [d, len] of blasts) {
      const t = c.currentTime + d;
      const o = c.createOscillator(); o.type = 'square'; o.frequency.value = 2650;
      const l = c.createOscillator(); l.frequency.value = 38;
      const lg = c.createGain(); lg.gain.value = 140; l.connect(lg).connect(o.frequency);
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2800; f.Q.value = 4;
      o.connect(f);
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
      g.gain.setValueAtTime(0.16, t + len - 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      f.connect(g).connect(this.master);
      o.start(t); l.start(t); o.stop(t + len + 0.05); l.stop(t + len + 0.05);
    }
  }

  roar(big = true) {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime;
    const s = c.createBufferSource(); s.buffer = this._noiseBuf(1, true); s.loop = true;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 800; f.Q.value = 0.4;
    const g = c.createGain(); const peak = big ? 0.9 : 0.35;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.35);
    g.gain.setTargetAtTime(peak * 0.6, t + 0.6, 0.8);
    g.gain.setTargetAtTime(0.0001, t + (big ? 3.2 : 1.2), 0.9);
    s.connect(f).connect(g).connect(this.master); s.start(t); s.stop(t + (big ? 7 : 3));
  }

  ooh() {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime;
    const s = c.createBufferSource(); s.buffer = this._noiseBuf(1, true); s.loop = true;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.6;
    f.frequency.setValueAtTime(450, t); f.frequency.linearRampToValueAtTime(330, t + 1.4);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + 0.25); g.gain.setTargetAtTime(0.0001, t + 0.9, 0.35);
    s.connect(f).connect(g).connect(this.master); s.start(t); s.stop(t + 2.4);
  }
}
